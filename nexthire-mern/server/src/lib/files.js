import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { Connection } from '../models/Connection.js';
import { User } from '../models/User.js';
import { canManageJob } from './companies.js';

export function fileBucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'privateUploads' });
}
export function fileCollection() {
  return mongoose.connection.db.collection('privateUploads.files');
}
export async function storeFile(bytes, name, mime, owner, kind) {
  const stream = fileBucket().openUploadStream(name, { metadata: { owner, kind, mime } });
  await pipeline(Readable.from(bytes), stream);
  return { fileId: stream.id, name, size: bytes.length, mime, uploadedAt: new Date() };
}
export async function hiringAccess(viewer, candidateId, resumeFileId = null) {
  if (!viewer || !['recruiter', 'admin'].includes(viewer.role)) return false;
  const filter = { candidate: candidateId };
  if (resumeFileId) filter['resumeFile.fileId'] = resumeFileId;
  const applications = await Application.find(filter).select('job').lean();
  for (const application of applications) {
    const job = await Job.findById(application.job);
    if (job && (await canManageJob(viewer, job))) return true;
  }
  return false;
}
export async function fileAccess(file, viewer) {
  const owner = await User.findById(file.metadata.owner).select('discoverable status avatarFile');
  if (!owner) return false;
  if (viewer && String(viewer._id) === String(owner._id)) return true;
  if (file.metadata.kind === 'resume') return hiringAccess(viewer, owner._id, file._id);
  const current = String(owner.avatarFile?.fileId || '') === String(file._id);
  if (!current || owner.status === 'suspended') return false;
  if (owner.discoverable) return true;
  if (await hiringAccess(viewer, owner._id)) return true;
  if (!viewer) return false;
  const pairKey = [String(viewer._id), String(owner._id)].sort().join(':');
  return Boolean(await Connection.exists({ pairKey, status: 'accepted' }));
}
