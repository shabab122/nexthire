import mongoose from 'mongoose';
import { categories, jobTypes, workModes, experienceLevels } from '../lib/validation.js';

const schema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    company: { type: String, required: true },
    location: { type: String, required: true },
    category: { type: String, enum: categories, required: true },
    type: { type: String, enum: jobTypes, required: true },
    workMode: { type: String, enum: workModes, required: true },
    experience: { type: String, enum: experienceLevels, required: true },
    salaryMin: { type: Number, required: true },
    salaryMax: { type: Number, required: true },
    currency: { type: String, enum: ['BDT', 'USD', 'EUR', 'GBP'], default: 'BDT' },
    salaryPeriod: { type: String, enum: ['month', 'year'], default: 'month' },
    description: { type: String, required: true },
    responsibilities: [String],
    requirements: [String],
    benefits: [String],
    skills: [String],
    deadline: { type: Date, required: true },
    featured: { type: Boolean, default: false },
    publishedAt: Date,
    promotedUntil: Date,
    status: { type: String, enum: ['open', 'closed', 'deleted'], default: 'open' },
    demoSeedKey: { type: String, unique: true, sparse: true, select: false },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', index: true },
    moderationStatus: {
      type: String,
      enum: ['approved', 'pending', 'rejected', 'hidden'],
      default: 'approved',
    },
    moderationNote: { type: String, default: '' },
  },
  { timestamps: true },
);
schema.index(
  { title: 'text', company: 'text', skills: 'text', description: 'text', requirements: 'text' },
  {
    name: 'job_search_text',
    default_language: 'none',
    weights: { title: 8, company: 4, skills: 8, description: 1, requirements: 2 },
  },
);
schema.index({ status: 1, currency: 1, salaryPeriod: 1, salaryMax: 1 });
schema.index({ status: 1, skills: 1, publishedAt: -1 });
schema.index({ status: 1, featured: -1, createdAt: -1 });
schema.index({ status: 1, category: 1, deadline: 1 });
schema.index({ status: 1, moderationStatus: 1, publishedAt: 1, _id: 1 });
schema.pre('save', async function () {
  if (this.moderationStatus === 'approved' && this.status === 'open' && !this.publishedAt)
    this.publishedAt = new Date();
});
export const Job = mongoose.model('Job', schema);
export function activeJobFilter() {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return {
    status: 'open',
    moderationStatus: { $nin: ['pending', 'rejected', 'hidden'] },
    deadline: { $gte: today },
  };
}
export function isJobOpen(job) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return (
    job.status === 'open' &&
    !['pending', 'rejected', 'hidden'].includes(job.moderationStatus) &&
    job.deadline >= today
  );
}
