import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Company } from '../models/Company.js';
import { Job, activeJobFilter } from '../models/Job.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { companySchema, validate, validId, pagination, queryText } from '../lib/validation.js';
import { assert, escapeRegex } from '../lib/errors.js';
import { companySlug, membership, myCompanies, requireCompanyMember } from '../lib/companies.js';
import { tokenHash } from './passwords.js';
import { env } from '../config/env.js';
import { sendMail } from '../lib/mail.js';
import { audit } from '../lib/audit.js';

export const companiesRouter = Router();
const inviteLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const privateCompany = (company, user) => ({
  ...company.toObject(),
  myRole: membership(company, user)?.role || 'admin',
  invitations: undefined,
});
const publicFields =
  'name slug tagline description website logoUrl industry size location foundedYear benefits createdAt';
companiesRouter.get('/', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 9);
  const q = queryText(req.query.q);
  const filter = q
    ? {
        $or: ['name', 'industry', 'location'].map((field) => ({
          [field]: new RegExp(escapeRegex(q), 'i'),
        })),
      }
    : {};
  const [companies, total] = await Promise.all([
    Company.find(filter)
      .select(publicFields)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Company.countDocuments(filter),
  ]);
  const counts = await Job.aggregate([
    {
      $match: { ...activeJobFilter(), companyId: { $in: companies.map((company) => company._id) } },
    },
    { $group: { _id: '$companyId', count: { $sum: 1 } } },
  ]);
  res.json({
    companies: companies.map((company) => ({
      ...company,
      openJobs: counts.find((item) => item._id.equals(company._id))?.count || 0,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
companiesRouter.get('/mine', requireAuth, requireRole('recruiter'), async (req, res) => {
  const companies = await myCompanies(req.user);
  res.json({ companies: companies.map((company) => privateCompany(company, req.user)) });
});
companiesRouter.post('/invitations/preview', async (req, res) => {
  const { token } = validate(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }), req.body);
  const company = await Company.findOne({
    invitations: { $elemMatch: { tokenHash: tokenHash(token), expiresAt: { $gt: new Date() } } },
  }).select('+invitations');
  assert(company, 404, 'This invitation is invalid, expired or has been revoked.');
  const invitation = company.invitations.find((item) => item.tokenHash === tokenHash(token));
  res.json({
    company: { name: company.name, logoUrl: company.logoUrl },
    role: invitation.role,
    expiresAt: invitation.expiresAt,
  });
});
companiesRouter.post(
  '/invitations/accept',
  requireAuth,
  requireRole('recruiter'),
  async (req, res) => {
    const { token } = validate(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }), req.body);
    const hash = tokenHash(token);
    const company = await Company.findOne({
      invitations: {
        $elemMatch: { tokenHash: hash, email: req.user.email, expiresAt: { $gt: new Date() } },
      },
    }).select('+invitations');
    assert(
      company,
      400,
      'Use the invited email address. This invitation may also be expired or revoked.',
    );
    assert(!membership(company, req.user), 409, 'You are already a member of this company.');
    const invitation = company.invitations.find((item) => item.tokenHash === hash);
    const updated = await Company.findOneAndUpdate(
      {
        _id: company._id,
        'members.user': { $ne: req.user._id },
        'members.49': { $exists: false },
        invitations: {
          $elemMatch: { tokenHash: hash, email: req.user.email, expiresAt: { $gt: new Date() } },
        },
      },
      {
        $push: { members: { user: req.user._id, role: invitation.role, joinedAt: new Date() } },
        $pull: { invitations: { tokenHash: hash } },
      },
      { returnDocument: 'after' },
    );
    assert(updated, 409, 'The invitation changed or the team is full. Ask the owner for help.');
    await audit(req.user, 'team.joined', company._id, company.name);
    res.json({
      company: privateCompany(updated, req.user),
      message: 'Welcome to ' + company.name + '.',
    });
  },
);
companiesRouter.get('/:slug/public', async (req, res) => {
  const company = await Company.findOne({ slug: queryText(req.params.slug) })
    .select(publicFields)
    .lean();
  assert(company, 404, 'Company not found.');
  const { page, limit, skip } = pagination(req.query, 6);
  const filter = { ...activeJobFilter(), companyId: company._id };
  const [jobs, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);
  res.json({ company, jobs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
companiesRouter.post('/', requireAuth, requireRole('recruiter'), async (req, res) => {
  assert(
    (await Company.countDocuments({ owner: req.user._id })) < 10,
    400,
    'You can own up to ten companies.',
  );
  const data = validate(companySchema, req.body);
  const company = await Company.create({
    ...data,
    slug: companySlug(data.name),
    owner: req.user._id,
    members: [{ user: req.user._id, role: 'owner' }],
  });
  res.status(201).json({ company: privateCompany(company, req.user), message: 'Company created.' });
});
companiesRouter.put('/:id', requireAuth, requireRole('recruiter'), async (req, res) => {
  const id = validId(req.params.id);
  await requireCompanyMember(id, req.user, true);
  const data = validate(companySchema, req.body);
  const company = await Company.findByIdAndUpdate(
    id,
    { $set: data },
    { returnDocument: 'after', runValidators: true },
  );
  await Job.updateMany({ companyId: id }, { $set: { company: data.name } });
  res.json({ company: privateCompany(company, req.user), message: 'Company profile updated.' });
});
companiesRouter.get('/:id/team', requireAuth, requireRole('recruiter'), async (req, res) => {
  const company = await requireCompanyMember(validId(req.params.id), req.user);
  await company.populate('members.user', 'name email headline status recruiterVerification.status');
  const manages = ['owner', 'manager'].includes(membership(company, req.user)?.role);
  let invitations = [];
  if (manages) {
    const full = await Company.findById(company._id).select('+invitations');
    invitations = full.invitations
      .filter((item) => item.expiresAt > new Date())
      .map((item) => ({
        _id: item._id,
        email: item.email,
        role: item.role,
        expiresAt: item.expiresAt,
      }));
  }
  res.json({ company: privateCompany(company, req.user), members: company.members, invitations });
});
companiesRouter.post(
  '/:id/invitations',
  requireAuth,
  requireRole('recruiter'),
  inviteLimit,
  async (req, res) => {
    const company = await requireCompanyMember(validId(req.params.id), req.user, true);
    const { email, role } = validate(
      z.object({
        email: z.email().trim().toLowerCase().max(254),
        role: z.enum(['manager', 'recruiter']),
      }),
      req.body,
    );
    assert(
      membership(company, req.user).role === 'owner' || role === 'recruiter',
      403,
      'Only the owner can invite managers.',
    );
    const target = await User.findOne({ email }).select('role');
    assert(
      !target || target.role === 'recruiter',
      400,
      'This email belongs to a different account type. Invite a recruiter account.',
    );
    assert(
      !target || !company.members.some((member) => member.user.equals(target._id)),
      409,
      'This person is already on the team.',
    );
    assert(company.members.length < 50, 400, 'This team has reached its 50-member limit.');
    const token = randomBytes(32).toString('hex');
    const invitation = {
      _id: new Company()._id,
      email,
      role,
      tokenHash: tokenHash(token),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      invitedBy: req.user._id,
      createdAt: new Date(),
    };
    await Company.updateOne(
      { _id: company._id },
      { $pull: { invitations: { expiresAt: { $lte: new Date() } } } },
    );
    const updated = await Company.findOneAndUpdate(
      {
        _id: company._id,
        $or: [{ 'invitations.49': { $exists: false } }, { 'invitations.email': email }],
      },
      [
        {
          $set: {
            invitations: {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ['$invitations', []] },
                    as: 'invite',
                    cond: {
                      $and: [
                        { $ne: ['$$invite.email', email] },
                        { $gt: ['$$invite.expiresAt', new Date()] },
                      ],
                    },
                  },
                },
                [invitation],
              ],
            },
          },
        },
      ],
      { returnDocument: 'after', updatePipeline: true },
    );
    assert(updated, 409, 'Too many pending invitations. Revoke an old invitation first.');
    const inviteUrl = env.appUrl + '/team-invite#token=' + token;
    let delivery = 'failed';
    try {
      ({ delivery } = await sendMail({
        to: email,
        subject: "You're invited to " + company.name + ' on NextHire',
        text:
          req.user.name +
          ' invited you to join ' +
          company.name +
          ' as a ' +
          role +
          '.\n\n' +
          inviteUrl +
          '\n\nSign in or register as a recruiter using ' +
          email +
          '. This invitation expires in seven days.\n\nNextHire',
      }));
    } catch {
      /* The authorized inviter can still securely share the email-scoped link. */
    }
    await audit(req.user, 'team.invited', company._id, email + ' as ' + role);
    res
      .status(201)
      .json({
        inviteUrl,
        delivery,
        message:
          delivery === 'failed'
            ? 'Invitation created. Email delivery failed; copy the link to share it.'
            : 'Invitation created. You can also share the invitation link.',
      });
  },
);
companiesRouter.delete(
  '/:id/invitations/:invitationId',
  requireAuth,
  requireRole('recruiter'),
  async (req, res) => {
    const company = await requireCompanyMember(validId(req.params.id), req.user, true);
    await Company.updateOne(
      { _id: company._id },
      { $pull: { invitations: { _id: validId(req.params.invitationId) } } },
    );
    res.json({ message: 'Invitation revoked. Its link no longer works.' });
  },
);
companiesRouter.patch(
  '/:id/members/:userId',
  requireAuth,
  requireRole('recruiter'),
  async (req, res) => {
    const company = await requireCompanyMember(validId(req.params.id), req.user, true);
    assert(
      membership(company, req.user).role === 'owner',
      403,
      'Only the owner can change team roles.',
    );
    const id = validId(req.params.userId);
    assert(String(company.owner) !== id, 400, 'The owner role cannot be changed.');
    const { role } = validate(z.object({ role: z.enum(['manager', 'recruiter']) }), req.body);
    const result = await Company.updateOne(
      { _id: company._id, 'members.user': id },
      { $set: { 'members.$.role': role } },
    );
    assert(result.matchedCount, 404, 'Team member not found.');
    await audit(req.user, 'team.role_changed', company._id, id + ' to ' + role);
    res.json({ message: 'Team role updated.' });
  },
);
companiesRouter.delete(
  '/:id/members/:userId',
  requireAuth,
  requireRole('recruiter'),
  async (req, res) => {
    const company = await requireCompanyMember(validId(req.params.id), req.user);
    const id = validId(req.params.userId);
    const mine = membership(company, req.user);
    const target = company.members.find((member) => String(member.user) === id);
    assert(target, 404, 'Team member not found.');
    assert(String(company.owner) !== id, 400, 'The owner cannot leave or be removed.');
    assert(
      id === String(req.user._id) ||
        mine.role === 'owner' ||
        (mine.role === 'manager' && target.role === 'recruiter'),
      403,
      'You do not have permission to remove this member.',
    );
    await Company.updateOne({ _id: company._id }, { $pull: { members: { user: id } } });
    await audit(req.user, 'team.member_removed', company._id, id);
    res.json({ message: 'Team access removed. Existing jobs and applications are retained.' });
  },
);
