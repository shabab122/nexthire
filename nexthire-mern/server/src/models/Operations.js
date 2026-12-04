import mongoose from 'mongoose';
const stateSchema = new mongoose.Schema({
  _id: String,
  mode: { type: String, enum: ['normal', 'backup'], default: 'normal' },
  maintenanceUntil: { type: Date, default: () => new Date(0) },
  ownerToken: String,
  writers: [{ _id: false, token: String, expiresAt: Date }],
});
export const OperationState = mongoose.model('OperationState', stateSchema);
const settingsSchema = new mongoose.Schema({
  _id: String,
  backupIntervalHours: { type: Number, default: 0 },
  retention: { type: Number, default: 7 },
  lastScheduledAt: Date,
});
export const OperationSettings = mongoose.model('OperationSettings', settingsSchema);
const backupSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    kind: { type: String, enum: ['manual', 'scheduled'], required: true },
    status: { type: String, enum: ['queued', 'creating', 'ready', 'failed'], default: 'queued' },
    filename: String,
    bytes: Number,
    sha256: String,
    keyId: String,
    counts: { type: mongoose.Schema.Types.Mixed },
    completedAt: Date,
    verifiedAt: Date,
    errorCode: String,
  },
  { timestamps: true },
);
backupSchema.index({ createdAt: -1 });
export const BackupRecord = mongoose.model('BackupRecord', backupSchema);
const errorSchema = new mongoose.Schema(
  {
    fingerprint: { type: String, unique: true, required: true },
    code: { type: String, maxlength: 80 },
    source: { type: String, maxlength: 120 },
    method: String,
    status: Number,
    count: { type: Number, default: 0 },
    firstSeen: Date,
    lastSeen: Date,
    lastRequestId: String,
    resolvedAt: { type: Date, default: null },
    reviewNote: { type: String, default: '', maxlength: 1000 },
    expiresAt: Date,
  },
  { timestamps: true },
);
errorSchema.index({ resolvedAt: 1, lastSeen: -1 });
errorSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const ErrorEvent = mongoose.model('ErrorEvent', errorSchema);
