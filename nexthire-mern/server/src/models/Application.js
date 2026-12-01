import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    coverLetter: { type: String, required: true },
    resumeUrl: { type: String, required: true },
    status: {
      type: String,
      enum: ['submitted', 'reviewing', 'shortlisted', 'rejected', 'hired', 'withdrawn'],
      default: 'submitted',
    },
  },
  { timestamps: true },
);
schema.index({ job: 1, candidate: 1 }, { unique: true });
schema.index({ candidate: 1, createdAt: -1 });
export const Application = mongoose.model('Application', schema);
