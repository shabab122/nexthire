import mongoose from 'mongoose';
const cursor = {
  at: { type: Date, default: null },
  id: { type: mongoose.Schema.Types.ObjectId, default: null },
};
const schema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    blockedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    candidateRead: cursor,
    recruiterRead: cursor,
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
schema.index({ application: 1, recruiter: 1 }, { unique: true });
schema.index({ candidate: 1, lastMessageAt: -1 });
schema.index({ recruiter: 1, lastMessageAt: -1 });
export const Conversation = mongoose.model('Conversation', schema);
const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 4000 },
    clientId: { type: String, required: true, maxlength: 80 },
  },
  { timestamps: true },
);
messageSchema.index({ conversation: 1, sender: 1, clientId: 1 }, { unique: true });
messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });
export const Message = mongoose.model('Message', messageSchema);
const reportSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    message: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', required: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: {
      type: String,
      enum: ['harassment', 'scam', 'inappropriate', 'other'],
      required: true,
    },
    details: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open' },
    adminNote: { type: String, default: '', maxlength: 1500 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
  },
  { timestamps: true },
);
reportSchema.index({ message: 1, reporter: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });
export const MessageReport = mongoose.model('MessageReport', reportSchema);
