import mongoose from 'mongoose';

export const AuditLog = mongoose.model(
  'AuditLog',
  new mongoose.Schema(
    {
      actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      action: { type: String, required: true, maxlength: 100 },
      target: { type: String, default: '', maxlength: 200 },
      detail: { type: String, default: '', maxlength: 1000 },
    },
    { timestamps: true },
  ),
);
