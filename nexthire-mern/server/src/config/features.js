import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { env } from './env.js';

const integer = (name, fallback, min, max) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(name + ' has an invalid value.');
  return value;
};
const billingMode = process.env.BILLING_MODE || (env.production ? 'off' : 'demo');
if (
  !['off', 'demo', 'sslcommerz_sandbox', 'sslcommerz_live'].includes(billingMode) ||
  (env.production && billingMode === 'demo')
)
  throw new Error(
    'Choose off, demo (development only), sslcommerz_sandbox or sslcommerz_live for BILLING_MODE.',
  );
const providerMode = billingMode.startsWith('sslcommerz');
const publicApiUrl = process.env.PUBLIC_API_URL || env.appUrl;
const callbackOrigin = new URL(publicApiUrl);
if (
  callbackOrigin.origin !== publicApiUrl ||
  (providerMode && callbackOrigin.protocol !== 'https:')
)
  throw new Error('PUBLIC_API_URL must be an exact origin, with HTTPS for SSLCOMMERZ callbacks.');
if (
  providerMode &&
  (!process.env.SSLCOMMERZ_STORE_ID ||
    !process.env.SSLCOMMERZ_STORE_PASSWORD ||
    !process.env.PROMOTION_PRICE_BDT ||
    !process.env.SUBSCRIPTION_PRICE_BDT)
)
  throw new Error(
    'SSLCOMMERZ mode requires merchant credentials and explicit promotion/subscription prices.',
  );
const backupKey = process.env.BACKUP_ENCRYPTION_KEY || '';
if (
  backupKey &&
  (!/^[A-Za-z0-9+/]{43}=$/.test(backupKey) || Buffer.from(backupKey, 'base64').length !== 32)
)
  throw new Error('BACKUP_ENCRYPTION_KEY must be a base64-encoded random 32-byte key.');
const ollamaUrl = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
if (
  !['http:', 'https:'].includes(ollamaUrl.protocol) ||
  ollamaUrl.username ||
  ollamaUrl.password ||
  ollamaUrl.search ||
  ollamaUrl.hash
)
  throw new Error(
    'OLLAMA_BASE_URL must be an HTTP(S) server URL without credentials or query parameters.',
  );
export const features = {
  billingMode,
  publicApiUrl,
  sslStoreId: process.env.SSLCOMMERZ_STORE_ID || '',
  sslStorePassword: process.env.SSLCOMMERZ_STORE_PASSWORD || '',
  promotionPrice: integer('PROMOTION_PRICE_BDT', 499, 10, 500000) * 100,
  subscriptionPrice: integer('SUBSCRIPTION_PRICE_BDT', 999, 10, 500000) * 100,
  promotionDays: 7,
  subscriptionDays: 30,
  subscriptionCredits: 3,
  backupKey,
  backupDir: resolve(
    fileURLToPath(new URL('../../', import.meta.url)),
    process.env.BACKUP_DIR || '.backups',
  ),
  backupMaxBytes: integer('BACKUP_MAX_BYTES', 1073741824, 1048576, 10737418240),
  ollamaEnabled: process.env.OLLAMA_ENABLED !== 'false',
  ollamaUrl: ollamaUrl.href.replace(/\/$/, ''),
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:1.5b',
  ollamaTimeout: integer('OLLAMA_TIMEOUT_MS', 45000, 1000, 120000),
};
