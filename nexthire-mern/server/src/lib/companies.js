import { randomBytes } from 'node:crypto';
import { Company } from '../models/Company.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import { Contact } from '../models/Contact.js';
import { assert } from './errors.js';

export function companySlug(name) {
  return (
    (name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 65) || 'company') +
    '-' +
    randomBytes(4).toString('hex')
  );
}
export function membership(company, user) {
  return company?.members.find(
    (member) => String(member.user?._id || member.user) === String(user._id),
  );
}
export function managesCompany(company, user) {
  return user.role === 'admin' || ['owner', 'manager'].includes(membership(company, user)?.role);
}
export async function defaultCompany(user) {
  const name = user.company || user.name + "'s team";
  return Company.findOneAndUpdate(
    { legacyOwner: user._id },
    {
      $setOnInsert: {
        legacyOwner: user._id,
        name,
        slug: companySlug(name),
        owner: user._id,
        members: [{ user: user._id, role: 'owner' }],
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
}
export async function myCompanies(user) {
  let companies = await Company.find({ 'members.user': user._id }).sort({ createdAt: 1 });
  if (!companies.length) companies = [await defaultCompany(user)];
  return companies;
}
export async function canManageJob(user, job) {
  if (user.role === 'admin') return true;
  if (user.role !== 'recruiter') return false;
  if (!job.companyId) return String(job.recruiter) === String(user._id);
  const company = await Company.findById(job.companyId);
  return (
    managesCompany(company, user) ||
    (String(job.recruiter) === String(user._id) && Boolean(membership(company, user)))
  );
}
export async function jobAccessFilter(user) {
  if (user.role === 'admin') return {};
  const companies = await Company.find({ 'members.user': user._id }).select('members');
  const mine = companies.map((company) => company._id);
  const managed = companies
    .filter((company) => managesCompany(company, user))
    .map((company) => company._id);
  return {
    $or: [
      { recruiter: user._id, companyId: { $in: mine } },
      { recruiter: user._id, companyId: { $exists: false } },
      { companyId: { $in: managed } },
    ],
  };
}
export async function requireCompanyMember(id, user, manage = false) {
  const company = await Company.findById(id);
  assert(company, 404, 'Company not found.');
  assert(
    user.role === 'admin' || membership(company, user),
    403,
    'You are not a member of this company.',
  );
  if (manage)
    assert(managesCompany(company, user), 403, 'Only company owners and managers can do this.');
  return company;
}
export async function migrateLegacyCompanies() {
  await Promise.all([
    User.updateMany({ status: { $exists: false } }, { $set: { status: 'active' } }),
    User.updateMany({ sessionVersion: { $exists: false } }, { $set: { sessionVersion: 0 } }),
    User.updateMany(
      { 'recruiterVerification.status': { $exists: false } },
      { $set: { 'recruiterVerification.status': 'unverified' } },
    ),
    Job.updateMany(
      { moderationStatus: { $exists: false } },
      { $set: { moderationStatus: 'approved' } },
    ),
    Contact.updateMany({ status: { $exists: false } }, { $set: { status: 'unread' } }),
  ]);
  const groups = await Job.aggregate([
    { $match: { companyId: { $exists: false } } },
    { $group: { _id: { recruiter: '$recruiter', company: '$company' } } },
  ]);
  for (const group of groups) {
    const { recruiter: id, company: name } = group._id;
    const user = await User.findById(id);
    if (!user || user.role !== 'recruiter') continue;
    let company = await Company.findOne({ owner: id, name });
    if (!company) {
      company = await Company.findOneAndUpdate(
        { legacyKey: String(id) + ':' + name },
        {
          $setOnInsert: {
            name,
            slug: companySlug(name),
            owner: id,
            members: [{ user: id, role: 'owner' }],
          },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      );
    }
    await Job.updateMany(
      { recruiter: id, company: name, companyId: { $exists: false } },
      { $set: { companyId: company._id } },
    );
  }
}
