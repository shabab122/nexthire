import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, maxlength: 80 },
    nameKey: { type: String, required: true },
    slot: { type: Number, required: true, min: 0, max: 19 },
    criteria: { type: mongoose.Schema.Types.Mixed, required: true },
    enabled: { type: Boolean, default: true },
    revision: { type: Number, default: 0 },
    cursorAt: { type: Date, required: true },
    cursorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    lastCheckedAt: { type: Date, default: null },
    leaseUntil: { type: Date, default: () => new Date(0) },
    leaseToken: String,
  },
  { timestamps: true },
);
schema.index({ owner: 1, nameKey: 1 }, { unique: true });
schema.index({ owner: 1, slot: 1 }, { unique: true });
schema.index({ enabled: 1, lastCheckedAt: 1, leaseUntil: 1 });
export const SavedSearch = mongoose.model('SavedSearch', schema);
