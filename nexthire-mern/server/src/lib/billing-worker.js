import { BillingOrder, BillingEntitlement } from '../models/Billing.js';
import { Company } from '../models/Company.js';
import { features } from '../config/features.js';
import { repairBillingActivations, checkProviderOrder } from './billing.js';
import { notifyUsers } from './notifications.js';
import { recordOperationalError } from './monitoring.js';
export async function processBillingActivity() {
  await repairBillingActivations();
  if (features.billingMode.startsWith('sslcommerz')) {
    const orders = await BillingOrder.find({
      providerMode: features.billingMode,
      status: 'pending',
      createdAt: { $gte: new Date(Date.now() - 7 * 86400000) },
      $or: [
        { lastCheckedAt: { $exists: false } },
        { lastCheckedAt: { $lte: new Date(Date.now() - 60000) } },
      ],
    })
      .sort({ lastCheckedAt: 1 })
      .limit(2);
    for (const order of orders)
      try {
        await BillingOrder.updateOne({ _id: order._id }, { $set: { lastCheckedAt: new Date() } });
        await checkProviderOrder(order);
      } catch {
        await recordOperationalError({ code: 'PAYMENT_QUERY_RETRY', source: 'billing' });
      }
  }
  await BillingOrder.updateMany(
    { providerMode: 'demo', status: 'pending', expiresAt: { $lt: new Date() } },
    { $set: { status: 'expired' } },
  );
  const expiring = await BillingEntitlement.find({
    kind: 'subscription',
    status: 'active',
    endsAt: { $gte: new Date(Date.now() - 86400000), $lte: new Date(Date.now() + 3 * 86400000) },
  }).limit(50);
  for (const grant of expiring) {
    const company = await Company.findById(grant.company);
    if (!company) continue;
    const expired = grant.endsAt <= new Date();
    await notifyUsers(
      company.members
        .filter((member) => ['owner', 'manager'].includes(member.role))
        .map((member) => member.user),
      {
        eventKey: 'subscription:' + grant._id + ':' + (expired ? 'expired' : 'renewal'),
        group: 'billing',
        title: expired ? 'Your Recruiter Pro pass has ended' : 'Your Recruiter Pro pass ends soon',
        message:
          'Review the pass dates and remaining promotion credits. There are no automatic charges; renewal requires a new checkout.',
        actionUrl: '/dashboard/billing?company=' + company._id,
        context: { billingCompany: company._id },
      },
    );
  }
}
