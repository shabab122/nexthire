import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { BillingOrder, BillingEntitlement } from '../models/Billing.js';
import { Job } from '../models/Job.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validId, pagination } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import {
  billingCatalog,
  billingCompany,
  newBillingOrder,
  orderView,
  fulfilOrder,
  confirmProviderOrder,
  checkProviderOrder,
  redeemPromotion,
} from '../lib/billing.js';
import { initiateProviderPayment, verifyProviderSignature } from '../lib/sslcommerz.js';
import { features } from '../config/features.js';
import { env } from '../config/env.js';
import { withWriteLease } from '../lib/operation-state.js';
import { audit } from '../lib/audit.js';
import { recordOperationalError } from '../lib/monitoring.js';

const contactSchema = z
  .object({
    name: z.string().trim().min(2).max(50),
    email: z.email().max(50),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{8,20}$/),
    address: z.string().trim().min(5).max(50),
    city: z.string().trim().min(2).max(50),
    postcode: z.string().trim().min(2).max(30),
    country: z.string().trim().min(2).max(50),
  })
  .strict();
export const billingRouter = Router();
billingRouter.use(requireAuth);
billingRouter.get('/catalog', requireRole('recruiter'), (_req, res) => res.json(billingCatalog()));
billingRouter.get('/admin/orders', requireRole('admin'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12),
    filter = {};
  if (req.query.status)
    filter.status = validate(
      z.enum(['pending', 'paid', 'failed', 'cancelled', 'expired']),
      req.query.status,
    );
  if (req.query.review === 'true') filter.reviewRequired = true;
  const [orders, total] = await Promise.all([
    BillingOrder.find(filter)
      .populate('company', 'name')
      .populate('payer', 'name email')
      .populate('job', 'title')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    BillingOrder.countDocuments(filter),
  ]);
  res.json({
    orders: orders.map(orderView),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
billingRouter.patch('/admin/orders/:id/review', requireRole('admin'), async (req, res) => {
  const { note } = validate(
    z.object({ note: z.string().trim().min(10).max(1000) }).strict(),
    req.body,
  );
  const order = await BillingOrder.findOne({
    _id: validId(req.params.id),
    status: 'paid',
    reviewRequired: true,
  });
  assert(order, 409, 'This order is not waiting for risk review.');
  await BillingOrder.updateOne(
    { _id: order._id, reviewRequired: true },
    {
      $set: {
        reviewRequired: false,
        reviewNote: note,
        reviewedAt: new Date(),
        reviewedBy: req.user._id,
      },
      $unset: { holdReason: 1 },
    },
  );
  await audit(req.user, 'billing.risk_approved', order._id, note);
  const current = await fulfilOrder(order._id);
  res.json({
    order: orderView(current),
    message: 'Payment review saved. Activation will complete when the job is eligible.',
  });
});
billingRouter.use(requireRole('recruiter'));
billingRouter.get('/company/:id', async (req, res) => {
  const company = await billingCompany(req.params.id, req.user);
  const [orders, grants, jobs] = await Promise.all([
    BillingOrder.find({ company: company._id }).sort({ createdAt: -1 }).limit(30),
    BillingEntitlement.find({ company: company._id, status: 'active', endsAt: { $gt: new Date() } })
      .populate('job', 'title')
      .sort({ startsAt: 1 })
      .lean(),
    Job.find({ companyId: company._id, status: { $ne: 'deleted' } })
      .select('title status moderationStatus deadline promotedUntil')
      .lean(),
  ]);
  res.json({
    company: { _id: company._id, name: company.name },
    orders: orders.map(orderView),
    grants,
    jobs,
    catalog: billingCatalog(),
  });
});
const checkoutLimit = rateLimit({
  windowMs: 3600000,
  limit: 20,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
billingRouter.post('/checkout', checkoutLimit, async (req, res) => {
  const data = validate(
    z
      .object({
        companyId: z.string(),
        kind: z.enum(['promotion', 'subscription']),
        jobId: z.string().optional(),
        clientId: z.uuid(),
        contact: contactSchema.optional(),
      })
      .strict()
      .refine((value) => value.kind !== 'promotion' || Boolean(value.jobId), {
        message: 'Choose a job to promote.',
      }),
    req.body,
  );
  validId(data.companyId);
  if (data.jobId) validId(data.jobId);
  if (features.billingMode.startsWith('sslcommerz')) {
    assert(data.contact, 400, 'Complete the billing contact fields.');
    assert(
      data.contact.email.toLowerCase() === req.user.email,
      400,
      'Use your verified account email for billing.',
    );
  }
  const { order, reused } = await newBillingOrder(req.user, data);
  if (!reused && order.providerMode.startsWith('sslcommerz')) {
    try {
      const checkout = await initiateProviderPayment(order, data.contact);
      await BillingOrder.updateOne({ _id: order._id, status: 'pending' }, { $set: checkout });
      order.checkoutUrl = checkout.checkoutUrl;
    } catch (error) {
      await BillingOrder.updateOne(
        { _id: order._id, status: 'pending' },
        { $set: { status: 'failed' } },
      );
      await recordOperationalError({ code: 'PAYMENT_INIT_FAILED', source: 'billing' });
      assert(
        false,
        502,
        'Checkout could not be started. No access was activated. Retry with a new checkout.',
      );
    }
  }
  res
    .status(reused ? 200 : 201)
    .json({
      order: orderView(order),
      checkoutUrl: order.checkoutUrl || null,
      demo: order.providerMode === 'demo',
    });
});
billingRouter.get('/orders/:id', async (req, res) => {
  const order = await BillingOrder.findById(validId(req.params.id));
  assert(order, 404, 'Order not found.');
  await billingCompany(String(order.company), req.user);
  res.json({ order: orderView(order) });
});
billingRouter.post('/orders/:id/check', async (req, res) => {
  const order = await BillingOrder.findById(validId(req.params.id));
  assert(order, 404, 'Order not found.');
  await billingCompany(String(order.company), req.user);
  if (order.providerMode.startsWith('sslcommerz')) {
    assert(
      !order.lastCheckedAt || Date.now() - order.lastCheckedAt.getTime() >= 10000,
      429,
      'Wait a few seconds before checking again.',
    );
    res.json({
      order: orderView(await checkProviderOrder(order)),
      message: 'Payment status checked.',
    });
  } else res.json({ order: orderView(order), message: 'This is a local demo order.' });
});
billingRouter.post('/orders/:id/demo', async (req, res) => {
  assert(!env.production && features.billingMode === 'demo', 404, 'Demo payments are unavailable.');
  const { outcome } = validate(
    z.object({ outcome: z.enum(['success', 'failed', 'cancelled']) }).strict(),
    req.body,
  );
  const order = await BillingOrder.findById(validId(req.params.id));
  assert(order && order.providerMode === 'demo', 404, 'Demo order not found.');
  await billingCompany(String(order.company), req.user);
  if (outcome === 'success') {
    await BillingOrder.updateOne(
      { _id: order._id, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          riskLevel: 0,
          validationId: 'demo-' + order._id,
        },
      },
    );
    res.json({
      order: orderView(await fulfilOrder(order._id)),
      message: 'Demo payment confirmed. No money was charged.',
    });
  } else {
    await BillingOrder.updateOne(
      { _id: order._id, status: { $ne: 'paid' } },
      { $set: { status: outcome } },
    );
    res.json({
      order: orderView(await BillingOrder.findById(order._id)),
      message: 'Demo checkout ' + outcome + '.',
    });
  }
});
billingRouter.post('/redeem', async (req, res) => {
  const data = validate(
    z
      .object({ companyId: z.string(), jobId: z.string(), grantId: z.string(), clientId: z.uuid() })
      .strict(),
    req.body,
  );
  const redemption = await redeemPromotion(req.user, data);
  res.json({ redemption, message: 'One promotion credit was applied to this job.' });
});

export const billingProviderRouter = Router();
async function receive(req, res) {
  const source = req.params.outcome;
  const body = validate(z.record(z.string(), z.string().max(500)), req.body);
  assert(['ipn', 'success', 'fail', 'cancel'].includes(source), 404, 'Unsupported callback.');
  const order = await BillingOrder.findOne({ transactionId: body.tran_id });
  assert(order && order.providerMode.startsWith('sslcommerz'), 404, 'Payment order not found.');
  assert(
    verifyProviderSignature(body, features.sslStorePassword),
    400,
    'Payment notification signature is invalid.',
  );
  await withWriteLease(async () => {
    if (body.val_id && ['VALID', 'VALIDATED'].includes(body.status))
      await confirmProviderOrder(order, body.val_id);
    else await checkProviderOrder(order);
  });
  if (source === 'ipn') return res.status(200).json({ received: true });
  return res.redirect(
    303,
    env.appUrl + '/dashboard/billing?company=' + order.company + '&order=' + order._id,
  );
}
billingProviderRouter.post('/:outcome', receive);
billingProviderRouter.get('/:outcome', async (req, res) => {
  const transaction = validate(z.string().max(30), req.query.tran_id);
  const order = await BillingOrder.findOne({ transactionId: transaction });
  assert(order, 404, 'Payment order not found.');
  res.redirect(
    303,
    env.appUrl + '/dashboard/billing?company=' + order.company + '&order=' + order._id,
  );
});
