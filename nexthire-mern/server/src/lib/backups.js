import mongoose from 'mongoose';
import { randomBytes, createCipheriv, createDecipheriv, createHash } from 'node:crypto';
import { promises as fs, createReadStream, createWriteStream } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip, createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { features } from '../config/features.js';
import { BackupRecord } from '../models/Operations.js';
import { withMaintenance } from './operation-state.js';
import { assert } from './errors.js';
import { recordOperationalError } from './monitoring.js';

const MAGIC = Buffer.from('NEXTHIRE_BACKUP_V1\n');
const EJSON = mongoose.mongo.BSON.EJSON;
const excluded = new Set([
  'operationstates',
  'operationsettings',
  'backuprecords',
  'schedulelocks',
  'errorEvents',
  'errorevents',
  'billinglocks',
]);
export function backupCollections() {
  return [
    ...new Set([
      ...Object.values(mongoose.models).map((model) => model.collection.name),
      'privateUploads.files',
      'privateUploads.chunks',
    ]),
  ]
    .filter((name) => !excluded.has(name))
    .sort();
}
const keyFor = (config) => {
  assert(
    config.backupKey && Buffer.from(config.backupKey, 'base64').length === 32,
    503,
    'Configure a backup encryption key with npm run setup before creating backups.',
  );
  return Buffer.from(config.backupKey, 'base64');
};
export const backupKeyId = (config = features) =>
  config.backupKey
    ? createHash('sha256')
        .update(Buffer.from(config.backupKey, 'base64'))
        .digest('hex')
        .slice(0, 12)
    : null;
function limitBytes(max) {
  let bytes = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > max ? new Error('Backup size limit exceeded.') : null, chunk);
    },
  });
}
export async function createEncryptedBackup({
  actor = null,
  kind = 'manual',
  recordId,
  config = features,
} = {}) {
  const key = keyFor(config);
  await fs.mkdir(config.backupDir, { recursive: true, mode: 0o700 });
  const record = recordId
    ? await BackupRecord.findById(recordId)
    : await BackupRecord.create({ actor, kind });
  assert(
    record && ['queued', 'creating'].includes(record.status),
    409,
    'This backup request is no longer pending.',
  );
  record.status = 'creating';
  await record.save();
  const filename = 'nexthire-' + record._id + '.nhbackup';
  const target = join(config.backupDir, filename),
    temporary = target + '.partial';
  try {
    const counts = {};
    await withMaintenance(async () => {
      const db = mongoose.connection.db;
      const known = new Set(
        (await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name),
      );
      const collections = backupCollections().filter((name) => known.has(name));
      const header = Buffer.from(
        JSON.stringify({
          version: 1,
          iv: randomBytes(12).toString('base64'),
          keyId: backupKeyId(config),
          createdAt: new Date().toISOString(),
        }),
      );
      const length = Buffer.alloc(4);
      length.writeUInt32BE(header.length);
      const prefix = Buffer.concat([MAGIC, length, header]);
      const metadata = JSON.parse(header.toString());
      const cipher = createCipheriv('aes-256-gcm', key, Buffer.from(metadata.iv, 'base64'));
      cipher.setAAD(prefix);
      await fs.writeFile(temporary, prefix, { mode: 0o600 });
      async function* records() {
        yield (
          EJSON.stringify(
            {
              type: 'manifest',
              version: 1,
              database: db.databaseName,
              collections,
              appVersion: '1.4.0',
            },
            { relaxed: false },
          ) + '\n'
        );
        for (const name of collections) {
          const collection = db.collection(name);
          const indexes = await collection.listIndexes().toArray();
          yield EJSON.stringify({ type: 'collection', name, indexes }, { relaxed: false }) + '\n';
          counts[name] = 0;
          for await (const document of collection.find({}).batchSize(100)) {
            yield (
              EJSON.stringify(
                { type: 'document', collection: name, data: document },
                { relaxed: false },
              ) + '\n'
            );
            counts[name]++;
          }
        }
        yield EJSON.stringify({ type: 'end', counts }, { relaxed: false }) + '\n';
      }
      await pipeline(
        Readable.from(records()),
        limitBytes(config.backupMaxBytes),
        createGzip(),
        cipher,
        createWriteStream(temporary, { flags: 'a', mode: 0o600 }),
      );
      await fs.appendFile(temporary, cipher.getAuthTag());
      await fs.rename(temporary, target);
    });
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(target)) hash.update(chunk);
    Object.assign(record, {
      status: 'ready',
      filename,
      bytes: (await fs.stat(target)).size,
      sha256: hash.digest('hex'),
      keyId: backupKeyId(config),
      counts,
      completedAt: new Date(),
    });
    await record.save();
    return record;
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    await fs.rm(target, { force: true }).catch(() => {});
    await BackupRecord.updateOne(
      { _id: record._id },
      { $set: { status: 'failed', errorCode: 'BACKUP_CREATE_FAILED' } },
    );
    await recordOperationalError({ code: 'BACKUP_CREATE_FAILED', source: 'backup' });
    throw error;
  }
}
export function backupPath(record, config = features) {
  assert(
    record.status === 'ready' && record.filename === basename(record.filename),
    404,
    'Backup is unavailable.',
  );
  const path = resolve(config.backupDir, record.filename);
  assert(path.startsWith(resolve(config.backupDir) + '/'), 400, 'Invalid backup path.');
  return path;
}
async function decryptedCopy(file, config) {
  const key = keyFor(config);
  const handle = await fs.open(file, 'r');
  let temporary;
  try {
    const stat = await handle.stat();
    assert(
      stat.size > MAGIC.length + 4 + 16 && stat.size <= config.backupMaxBytes + 1048576,
      400,
      'Backup size is invalid.',
    );
    const lead = Buffer.alloc(MAGIC.length + 4);
    await handle.read(lead, 0, lead.length, 0);
    assert(lead.subarray(0, MAGIC.length).equals(MAGIC), 400, 'Unsupported backup format.');
    const length = lead.readUInt32BE(MAGIC.length);
    assert(length > 0 && length <= 8192, 400, 'Backup header is invalid.');
    const header = Buffer.alloc(length);
    await handle.read(header, 0, length, lead.length);
    const meta = JSON.parse(header.toString());
    assert(
      meta.version === 1 && meta.keyId === backupKeyId(config),
      400,
      'The encryption key does not match this backup.',
    );
    const iv = Buffer.from(meta.iv, 'base64');
    assert(iv.length === 12, 400, 'Backup encryption metadata is invalid.');
    const tag = Buffer.alloc(16);
    await handle.read(tag, 0, 16, stat.size - 16);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    decipher.setAAD(Buffer.concat([lead, header]));
    temporary = join(config.backupDir, '.restore-' + randomBytes(16).toString('hex') + '.private');
    // Authenticate the entire file before a restore can write to any database.
    await pipeline(
      createReadStream(file, { start: lead.length + length, end: stat.size - 17 }),
      decipher,
      createGunzip(),
      limitBytes(config.backupMaxBytes),
      createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
    );
    return temporary;
  } catch (error) {
    if (temporary) await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  } finally {
    await handle.close();
  }
}
async function inspectRaw(file) {
  let manifest = null,
    end = null,
    current = null,
    total = 0;
  const counts = {},
    indexes = {};
  const allowed = new Set(backupCollections());
  const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  for await (const line of lines) {
    assert(line.length <= 24000000, 400, 'A backup record exceeds the supported document size.');
    const record = EJSON.parse(line, { relaxed: false });
    if (!manifest) {
      assert(
        record.type === 'manifest' &&
          Number(record.version) === 1 &&
          Array.isArray(record.collections) &&
          record.collections.length <= 200,
        400,
        'Backup manifest is invalid.',
      );
      assert(
        record.collections.every((name) => allowed.has(name)) &&
          new Set(record.collections).size === record.collections.length,
        400,
        'Backup contains unsupported collections.',
      );
      manifest = record;
      continue;
    }
    assert(!end, 400, 'Unexpected data after the backup end marker.');
    if (record.type === 'collection') {
      assert(
        manifest.collections.includes(record.name) &&
          !Object.hasOwn(counts, record.name) &&
          Array.isArray(record.indexes),
        400,
        'Collection metadata is invalid.',
      );
      current = record.name;
      counts[current] = 0;
      indexes[current] = record.indexes;
    } else if (record.type === 'document') {
      assert(
        record.collection === current &&
          record.data &&
          typeof record.data === 'object' &&
          !Array.isArray(record.data) &&
          record.data._id !== undefined,
        400,
        'Backup document is invalid.',
      );
      counts[current]++;
      total++;
      assert(total <= 10000000, 400, 'Backup document limit exceeded.');
    } else if (record.type === 'end') end = record;
    else assert(false, 400, 'Unknown backup record.');
  }
  assert(
    manifest && end && manifest.collections.every((name) => counts[name] !== undefined),
    400,
    'Backup is incomplete.',
  );
  assert(
    JSON.stringify(counts) === JSON.stringify(end.counts),
    400,
    'Backup document counts do not match.',
  );
  return { manifest, counts, indexes, total };
}
export async function verifyEncryptedBackup(file, { config = features } = {}) {
  await fs.mkdir(config.backupDir, { recursive: true, mode: 0o700 });
  const temporary = await decryptedCopy(file, config);
  try {
    const result = await inspectRaw(temporary);
    return {
      database: result.manifest.database,
      collections: result.manifest.collections,
      counts: result.counts,
      total: result.total,
      version: 1,
    };
  } finally {
    await fs.rm(temporary, { force: true });
  }
}
function indexOptions(index) {
  const options = {};
  for (const key of [
    'name',
    'unique',
    'sparse',
    'expireAfterSeconds',
    'partialFilterExpression',
    'collation',
    'weights',
    'default_language',
    'language_override',
    'wildcardProjection',
    'hidden',
  ])
    if (index[key] !== undefined) options[key] = index[key];
  return options;
}
export async function restoreEncryptedBackup(file, { targetDatabase, config = features } = {}) {
  assert(
    /^[A-Za-z][A-Za-z0-9_-]{2,63}$/.test(targetDatabase || ''),
    400,
    'Choose a new database name with letters, numbers, underscores or hyphens.',
  );
  assert(
    !['admin', 'local', 'config', mongoose.connection.db.databaseName].includes(targetDatabase),
    400,
    'Restore requires a different, empty database. The active database cannot be overwritten.',
  );
  await fs.mkdir(config.backupDir, { recursive: true, mode: 0o700 });
  const temporary = await decryptedCopy(file, config);
  try {
    const inspected = await inspectRaw(temporary);
    assert(
      targetDatabase !== inspected.manifest.database,
      400,
      'The source database name cannot be used as the restore target.',
    );
    const target = mongoose.connection.getClient().db(targetDatabase);
    assert(
      (await target.listCollections({}, { nameOnly: true }).toArray()).length === 0,
      409,
      'Restore target is not empty. No existing data was changed.',
    );
    const lines = createInterface({ input: createReadStream(temporary), crlfDelay: Infinity });
    let current = null,
      batch = [];
    const flush = async () => {
      if (current && batch.length) {
        await target.collection(current).insertMany(batch, { ordered: true });
        batch = [];
      }
    };
    for await (const line of lines) {
      const record = EJSON.parse(line, { relaxed: false });
      if (record.type === 'collection') {
        await flush();
        current = record.name;
        await target.createCollection(current);
      } else if (record.type === 'document') {
        batch.push(record.data);
        if (batch.length >= 100) await flush();
      }
    }
    await flush();
    for (const [name, indexes] of Object.entries(inspected.indexes)) {
      for (const index of indexes) {
        if (index.name === '_id_') continue;
        const key =
          index.key._fts === 'text'
            ? Object.fromEntries([
                ...Object.entries(index.key).filter(
                  ([field]) => !['_fts', '_ftsx'].includes(field),
                ),
                ...Object.keys(index.weights || {}).map((field) => [field, 'text']),
              ])
            : index.key;
        await target.collection(name).createIndex(key, indexOptions(index));
      }
    }
    return {
      database: targetDatabase,
      counts: inspected.counts,
      total: inspected.total,
      sourceUnchanged: true,
    };
  } finally {
    await fs.rm(temporary, { force: true });
  }
}
export async function applyBackupRetention(retain, { config = features } = {}) {
  const old = await BackupRecord.find({ status: 'ready' }).sort({ createdAt: -1 }).skip(retain);
  for (const record of old) {
    await fs.rm(backupPath(record, config), { force: true });
    await BackupRecord.deleteOne({ _id: record._id });
  }
}
