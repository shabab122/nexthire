import mongoose from 'mongoose';
export const Contact = mongoose.model(
  'Contact',
  new mongoose.Schema(
    {
      name: { type: String, required: true },
      email: { type: String, required: true },
      subject: { type: String, required: true },
      message: { type: String, required: true },
      status: { type: String, enum: ['unread', 'read', 'replied', 'resolved'], default: 'unread' },
      reply: { type: String, default: '' },
      repliedAt: Date,
    },
    { timestamps: true },
  ),
);
