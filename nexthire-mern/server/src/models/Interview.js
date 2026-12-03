import mongoose from 'mongoose';
const eventSchema = new mongoose.Schema({
  action: String,
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  at: { type: Date, default: Date.now },
  note: { type: String, maxlength: 1500 },
  startAt: Date,
  endAt: Date,
});
const schema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
      index: true,
    },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, maxlength: 120 },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    timezone: { type: String, required: true, maxlength: 80 },
    mode: { type: String, enum: ['video', 'phone', 'in_person'], required: true },
    location: { type: String, default: '', maxlength: 500 },
    meetingUrl: { type: String, default: '', maxlength: 1000 },
    instructions: { type: String, default: '', maxlength: 1500 },
    status: {
      type: String,
      enum: ['invited', 'accepted', 'reschedule_requested', 'declined', 'cancelled', 'completed'],
      default: 'invited',
    },
    proposal: { startAt: Date, timezone: String, note: String },
    revision: { type: Number, default: 0 },
    history: { type: [eventSchema], default: [] },
    reminderAt: Date,
    reminderRevision: { type: Number, default: -1 },
  },
  { timestamps: true },
);
schema.index({ candidate: 1, startAt: 1 });
schema.index({ organizer: 1, startAt: 1 });
schema.index({ status: 1, reminderAt: 1 });
export const Interview = mongoose.model('Interview', schema);
const lockSchema = new mongoose.Schema({ _id: String, token: String, leaseUntil: Date });
export const ScheduleLock = mongoose.model('ScheduleLock', lockSchema);
