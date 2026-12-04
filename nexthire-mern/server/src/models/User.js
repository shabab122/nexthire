import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: String,
    size: Number,
    mime: String,
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);
const educationSchema = new mongoose.Schema({
  institution: String,
  degree: String,
  fieldOfStudy: String,
  startDate: String,
  endDate: String,
  current: Boolean,
  description: String,
});
const experienceSchema = new mongoose.Schema({
  company: String,
  title: String,
  location: String,
  startDate: String,
  endDate: String,
  current: Boolean,
  description: String,
});
const projectSchema = new mongoose.Schema({
  title: String,
  description: String,
  url: String,
  technologies: [String],
});
const certificationSchema = new mongoose.Schema({
  name: String,
  issuer: String,
  issueDate: String,
  expiryDate: String,
  credentialId: String,
  credentialUrl: String,
});
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    emailVerifiedAt: { type: Date, default: null },
    emailVerificationVersion: { type: Number, default: 0 },
    emailVerificationHash: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, select: false },
    emailVerificationRequestedAt: { type: Date, select: false },
    role: {
      type: String,
      enum: ['candidate', 'recruiter', 'admin'],
      required: true,
      immutable: true,
    },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    sessionVersion: { type: Number, default: 0 },
    passwordResetHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    passwordResetRequestedAt: { type: Date, select: false },
    recruiterVerification: {
      status: {
        type: String,
        enum: ['unverified', 'pending', 'verified', 'rejected'],
        default: 'unverified',
      },
      website: { type: String, default: '' },
      evidence: { type: String, default: '' },
      adminNote: { type: String, default: '' },
      requestedAt: Date,
      reviewedAt: Date,
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    company: { type: String, default: '' },
    headline: { type: String, default: '' },
    location: { type: String, default: '' },
    bio: { type: String, default: '' },
    website: { type: String, default: '' },
    resumeUrl: { type: String, default: '' },
    resumeFile: { type: fileSchema, default: undefined },
    avatarFile: { type: fileSchema, default: undefined },
    candidateProfile: {
      education: { type: [educationSchema], default: [] },
      experience: { type: [experienceSchema], default: [] },
      projects: { type: [projectSchema], default: [] },
      certifications: { type: [certificationSchema], default: [] },
    },
    notificationPreferences: {
      applicationEmails: { type: Boolean, default: true },
      connectionEmails: { type: Boolean, default: true },
      interviewEmails: { type: Boolean, default: true },
      messageEmails: { type: Boolean, default: true },
      jobAlertEmails: { type: Boolean, default: true },
      billingEmails: { type: Boolean, default: true },
    },
    skills: { type: [String], default: [] },
    discoverable: { type: Boolean, default: false },
    savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Job' }],
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.emailVerificationHash;
        delete ret.emailVerificationExpiresAt;
        delete ret.emailVerificationRequestedAt;
        delete ret.sessionVersion;
        delete ret.passwordResetHash;
        delete ret.passwordResetExpiresAt;
        delete ret.passwordResetRequestedAt;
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
    verified: user.recruiterVerification?.status === 'verified',
    avatarFile: user.avatarFile,
    candidateProfile: user.role === 'candidate' ? user.candidateProfile : undefined,
  };
}
