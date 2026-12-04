import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);
export const CvDraft = mongoose.model('CvDraft', schema);
const reviewSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    draftRevision: Number,
    mode: { type: String, enum: ['basic', 'ollama'], required: true },
    model: String,
    fallbackReason: String,
    language: String,
    report: { type: mongoose.Schema.Types.Mixed, required: true },
    expiresAt: Date,
  },
  { timestamps: true },
);
reviewSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const CvReview = mongoose.model('CvReview', reviewSchema);
