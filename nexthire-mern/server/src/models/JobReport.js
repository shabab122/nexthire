import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: {
      type: String,
      enum: ['scam', 'misleading', 'discrimination', 'other'],
      required: true,
    },
    details: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ['open', 'reviewing', 'resolved', 'dismissed'], default: 'open' },
    adminNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
  },
  { timestamps: true },
);
schema.index({ job: 1, reporter: 1 }, { unique: true });
schema.index({ status: 1, createdAt: -1 });
export const JobReport = mongoose.model('JobReport', schema);
