import mongoose from 'mongoose';
const eventSchema = new mongoose.Schema({
  from: { type: String, default: null },
  to: { type: String, required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  at: { type: Date, default: Date.now },
  note: { type: String, default: '', maxlength: 1000 },
  source: { type: String, enum: ['event', 'legacy'], default: 'event' },
});
const schema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    coverLetter: { type: String, required: true },
    resumeUrl: { type: String, default: '' },
    resumeFile: {
      fileId: { type: mongoose.Schema.Types.ObjectId },
      name: String,
      size: Number,
      mime: String,
    },
    history: { type: [eventSchema], default: [] },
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
schema.index({ 'resumeFile.fileId': 1 });
export const Application = mongoose.model('Application', schema);
