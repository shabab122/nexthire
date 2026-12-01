import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    requester: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    pairKey: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'accepted'], default: 'pending' },
  },
  { timestamps: true },
);
schema.index({ requester: 1, status: 1 });
schema.index({ recipient: 1, status: 1 });
export const Connection = mongoose.model('Connection', schema);
