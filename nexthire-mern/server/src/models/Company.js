import mongoose from 'mongoose';

const memberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['owner', 'manager', 'recruiter'], required: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);
const invitationSchema = new mongoose.Schema({
  email: { type: String, required: true },
  role: { type: String, enum: ['manager', 'recruiter'], required: true },
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
});
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    demoSeedKey: { type: String, unique: true, sparse: true, select: false },
    slug: { type: String, required: true, unique: true },
    tagline: { type: String, default: '' },
    description: { type: String, default: '' },
    website: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    industry: { type: String, default: '' },
    size: { type: String, default: '' },
    location: { type: String, default: '' },
    foundedYear: { type: Number, default: null },
    benefits: { type: [String], default: [] },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    legacyOwner: { type: mongoose.Schema.Types.ObjectId, unique: true, sparse: true },
    legacyKey: { type: String, unique: true, sparse: true },
    members: { type: [memberSchema], default: [] },
    invitations: { type: [invitationSchema], default: [], select: false },
  },
  { timestamps: true },
);
schema.index({ 'members.user': 1 });
export const Company = mongoose.model('Company', schema);
