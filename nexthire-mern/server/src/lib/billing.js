import { randomBytes, randomUUID } from 'node:crypto';
import { BillingOrder, BillingEntitlement, BillingLock } from '../models/Billing.js';
import { Company } from '../models/Company.js';
import { Job, isJobOpen } from '../models/Job.js';
import { User } from '../models/User.js';
import { requireCompanyMember, canManageJob, managesCompany } from './companies.js';
import { features } from '../config/features.js';
import { assert } from './errors.js';
import { validId } from './validation.js';
import { notifyUsers } from './notifications.js';
import { validateProviderPayment, queryProviderOrder } from './sslcommerz.js';
import { recordOperationalError } from './monitoring.js';

export function billingCatalog(config = features) {
  return {
    mode: config.billingMode,
    currency: 'BDT',
    automaticRenewal: false,
    promotion: { price: config.promotionPrice, days: config.promotionDays },
    subscription: {
      price: config.subscriptionPrice,
      days: config.subscriptionDays,
      credits: config.subscriptionCredits,
      promotionDays: config.promotionDays,
    },
  };
}
export async function billingCompany(id, user) {
  const company = await requireCompanyMember(validId(id), user);
  assert(
    managesCompany(company, user),
    403,
    'Only company owners and managers can manage billing.',
  );
  return company;
}
export async function eligiblePromotion(jobId, company, user = null) {
  const job = await Job.findById(validId(String(jobId)));
  assert(
    job && String(job.companyId) === String(company._id),
    404,
    'Choose a job from this company.',
  );
  assert(!user || (await canManageJob(user, job)), 403, 'You cannot promote this job.');
  assert(isJobOpen(job), 409, 'Promotions require an approved, open job.');
  const base = Math.max(Date.now(), new Date(job.promotedUntil || 0).getTime());
  assert(
    new Date(job.deadline).getTime() + 86400000 >= base + features.promotionDays * 86400000,
    409,
    'Extend the job deadline so the full promotion period fits before it closes.',
  );
  return job;
}
export async function withBillingLock(companyId, task) {
  const token = randomUUID(),
    id = String(companyId);
  try {
    await BillingLock.findOneAndUpdate(
      { _id: id, leaseUntil: { $lte: new Date() } },
      { $set: { token, leaseUntil: new Date(Date.now() + 120000) } },
      { upsert: true, returnDocument: 'after' },
    );
  } catch (error) {
    if (error.code === 11000)
      assert(false, 409, 'Another billing change is in progress. Please retry shortly.');
    throw error;
  }
  try {
    return await task();
  } finally {
    await BillingLock.updateOne({ _id: id, token }, { $set: { leaseUntil: new Date(0) } });
  }
}
export async function newBillingOrder(user, data, config = features) {
  assert(config.billingMode !== 'off', 503, 'Paid services are not enabled on this server.');
  const existing = await BillingOrder.findOne({ payer: user._id, clientId: data.clientId });
  if (existing) {
    await billingCompany(String(existing.company), user);
    assert(
      existing.kind === data.kind &&
        String(existing.company) === data.companyId &&
        String(existing.job || '') === String(data.jobId || ''),
      409,
      'This checkout reference was already used.',
    );
    return { order: existing, reused: true };
  }
  const company = await billingCompany(data.companyId, user);
  if (data.kind === 'promotion') await eligiblePromotion(data.jobId, company, user);
  if (config.billingMode.startsWith('sslcommerz'))
    assert(
      user.emailVerifiedAt,
      409,
      'Verify your account email before using SSLCOMMERZ checkout.',
    );
  const order = await BillingOrder.create({
    payer: user._id,
    company: company._id,
    job: data.kind === 'promotion' ? data.jobId : undefined,
    clientId: data.clientId,
    transactionId: 'nh' + randomBytes(13).toString('hex'),
    kind: data.kind,
    amount: data.kind === 'promotion' ? config.promotionPrice : config.subscriptionPrice,
    currency: 'BDT',
    providerMode: config.billingMode,
    ...(config.billingMode.startsWith('sslcommerz') ? { providerStoreId: config.sslStoreId } : {}),
    durationDays: data.kind === 'promotion' ? config.promotionDays : config.subscriptionDays,
    credits: data.kind === 'subscription' ? config.subscriptionCredits : 0,
    expiresAt: new Date(Date.now() + 24 * 3600000),
  });
  return { order, company, reused: false };
}
export async function fulfilOrder(orderId) {
  let order = await BillingOrder.findById(orderId);
  assert(order && order.status === 'paid', 409, 'Only a verified paid order can be activated.');
  if (order.fulfilledAt) return order;
  if (order.reviewRequired) return order;
  return withBillingLock(order.company, async () => {
    order = await BillingOrder.findById(orderId);
    if (order.fulfilledAt || order.reviewRequired) return order;
    const company = await Company.findById(order.company);
    assert(company, 409, 'The billing company is unavailable.');
    let grant = await BillingEntitlement.findOne({ order: order._id });
    if (!grant) {
      const now = new Date();
      let startsAt = now,
        endsAt;
      if (order.kind === 'promotion') {
        let job;
        try {
          job = await eligiblePromotion(order.job, company);
        } catch {
          await BillingOrder.updateOne(
            { _id: order._id },
            { $set: { holdReason: 'job_unavailable' } },
          );
          return BillingOrder.findById(order._id);
        }
        endsAt = new Date(
          Math.max(now.getTime(), new Date(job.promotedUntil || 0).getTime()) +
            order.durationDays * 86400000,
        );
      } else {
        const latest = await BillingEntitlement.findOne({
          company: company._id,
          kind: 'subscription',
          status: 'active',
          endsAt: { $gt: now },
        }).sort({ endsAt: -1 });
        startsAt = latest ? latest.endsAt : now;
        endsAt = new Date(startsAt.getTime() + order.durationDays * 86400000);
      }
      grant = await BillingEntitlement.findOneAndUpdate(
        { order: order._id },
        {
          $setOnInsert: {
            order: order._id,
            company: company._id,
            kind: order.kind,
            job: order.job,
            startsAt,
            endsAt,
            creditsTotal: order.credits,
          },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      );
    }
    if (order.kind === 'promotion')
      await Job.updateOne(
        { _id: order.job, companyId: order.company },
        { $max: { promotedUntil: grant.endsAt } },
      );
    await BillingOrder.updateOne(
      { _id: order._id, status: 'paid', fulfilledAt: { $exists: false } },
      { $set: { fulfilledAt: new Date() }, $unset: { holdReason: 1 } },
    );
    const current = await BillingOrder.findById(order._id);
    await notifyUsers(
      company.members
        .filter((member) => ['owner', 'manager'].includes(member.role))
        .map((member) => member.user),
      {
        eventKey: 'billing:' + order._id + ':activated',
        group: 'billing',
        title:
          'Your ' +
          (order.kind === 'promotion' ? 'job promotion' : 'Recruiter Pro pass') +
          ' is active',
        message:
          'Payment ' +
          order.transactionId +
          ' was confirmed. Review the activation dates in company billing.',
        actionUrl: '/dashboard/billing?company=' + company._id + '&order=' + order._id,
        context: { billingCompany: company._id },
      },
    );
    return current;
  });
}
export async function confirmProviderOrder(order, validationId, options = {}) {
  if (order.status === 'paid') {
    await fulfilOrder(order._id);
    return BillingOrder.findById(order._id);
  }
  const proof = await validateProviderPayment(order, validationId, options);
  await BillingOrder.updateOne(
    { _id: order._id, status: { $ne: 'paid' } },
    {
      $set: {
        status: 'paid',
        ...proof,
        paidAt: new Date(),
        reviewRequired: proof.riskLevel !== 0,
        ...(proof.riskLevel !== 0 ? { holdReason: 'provider_risk_review' } : {}),
      },
    },
  );
  return fulfilOrder(order._id);
}
export async function checkProviderOrder(order, options = {}) {
  if (order.status === 'paid') return fulfilOrder(order._id);
  const result = await queryProviderOrder(order, options);
  if (result.status === 'success') return confirmProviderOrder(order, result.validationId, options);
  if (['failed', 'cancelled'].includes(result.status))
    await BillingOrder.updateOne(
      { _id: order._id, status: { $ne: 'paid' } },
      { $set: { status: result.status, lastCheckedAt: new Date() } },
    );
  else await BillingOrder.updateOne({ _id: order._id }, { $set: { lastCheckedAt: new Date() } });
  return BillingOrder.findById(order._id);
}
export async function redeemPromotion(user, { companyId, jobId, grantId, clientId }) {
  const company = await billingCompany(companyId, user);
  return withBillingLock(company._id, async () => {
    const grant = await BillingEntitlement.findOne({
      _id: validId(grantId),
      company: company._id,
      kind: 'subscription',
      status: 'active',
    });
    assert(grant, 404, 'Subscription pass not found.');
    const previous = grant.redemptions.find((item) => item.clientId === clientId);
    if (previous) {
      assert(String(previous.job) === jobId, 409, 'This activation reference was already used.');
      return previous;
    }
    assert(
      grant.startsAt <= new Date() && grant.endsAt > new Date(),
      409,
      'Promotion credits can be used during this pass period.',
    );
    assert(
      grant.redemptions.length < grant.creditsTotal,
      409,
      'This pass has no promotion credits left.',
    );
    const job = await eligiblePromotion(jobId, company, user),
      now = new Date();
    const endAt = new Date(
      Math.max(now.getTime(), new Date(job.promotedUntil || 0).getTime()) +
        features.promotionDays * 86400000,
    );
    const redemption = { clientId, job: job._id, startAt: now, endAt, actor: user._id };
    grant.redemptions.push(redemption);
    await grant.save();
    await Job.updateOne(
      { _id: job._id, companyId: company._id },
      { $max: { promotedUntil: endAt } },
    );
    return redemption;
  });
}
export async function repairBillingActivations() {
  const pending = await BillingOrder.find({
    status: 'paid',
    fulfilledAt: { $exists: false },
    reviewRequired: false,
  }).limit(30);
  for (const order of pending)
    try {
      await fulfilOrder(order._id);
    } catch {
      await recordOperationalError({ code: 'BILLING_ACTIVATION_RETRY', source: 'billing' });
    }
  // A crash between saving a credit redemption and updating its job must not lose the paid benefit.
  const grants = await BillingEntitlement.find({
    status: 'active',
    'redemptions.endAt': { $gt: new Date() },
  }).limit(100);
  for (const grant of grants)
    for (const redemption of grant.redemptions)
      if (redemption.endAt > new Date())
        await Job.updateOne(
          { _id: redemption.job, companyId: grant.company },
          { $max: { promotedUntil: redemption.endAt } },
        );
}
export function orderView(order) {
  const item = order.toObject ? order.toObject() : order;
  const { sessionKey, validationId, providerStoreId, __v, ...view } = item;
  return view;
}
