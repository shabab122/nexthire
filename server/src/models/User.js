import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['candidate', 'recruiter'], required: true, immutable: true },
    company: { type: String, default: '' },
    headline: { type: String, default: '' },
    location: { type: String, default: '' },
    bio: { type: String, default: '' },
    website: { type: String, default: '' },
    resumeUrl: { type: String, default: '' },
    skills: { type: [String], default: [] },
    discoverable: { type: Boolean, default: false },
    savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Job' }],
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);
schema.index({ discoverable: 1, createdAt: -1 });
export const User = mongoose.model('User', schema);
export function publicPerson(user) {
  return {
    _id: user._id,
    name: user.name,
    role: user.role,
    headline: user.headline,
    company: user.company,
    location: user.location,
    bio: user.bio,
    skills: user.skills,
    website: user.website,
  };
}
