import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    eventKey: { type: String, required: true },
    group: {
      type: String,
      enum: ['applications', 'connections', 'interviews', 'messages', 'jobs', 'billing'],
      required: true,
    },
    title: { type: String, required: true, maxlength: 180 },
    message: { type: String, required: true, maxlength: 1000 },
    actionUrl: { type: String, required: true, maxlength: 300 },
    context: {
      billingCompany: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
      interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview' },
      interviewRevision: Number,
      reminder: Boolean,
      conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation' },
      message: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
      messageAt: Date,
      savedSearch: { type: mongoose.Schema.Types.ObjectId, ref: 'SavedSearch' },
      savedSearchRevision: Number,
      job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    },
    readAt: { type: Date, default: null },
    email: {
      status: {
        type: String,
        enum: ['pending', 'sending', 'sent', 'failed', 'disabled'],
        default: 'pending',
      },
      attempts: { type: Number, default: 0 },
      nextAttemptAt: { type: Date, default: Date.now },
      leaseUntil: Date,
      sentAt: Date,
      delivery: String,
    },
  },
  { timestamps: true },
);
schema.index({ recipient: 1, eventKey: 1 }, { unique: true });
schema.index({ recipient: 1, readAt: 1, createdAt: -1 });
schema.index({ 'email.status': 1, 'email.nextAttemptAt': 1 });
export const Notification = mongoose.model('Notification', schema);
