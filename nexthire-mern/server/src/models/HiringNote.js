import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
      index: true,
    },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 3000 },
  },
  { timestamps: true },
);
schema.index({ application: 1, author: 1, createdAt: -1 });
export const HiringNote = mongoose.model('HiringNote', schema);
