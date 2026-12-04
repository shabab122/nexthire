import mongoose from 'mongoose';
const orderSchema = new mongoose.Schema(
  {
    payer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    clientId: { type: String, required: true },
    transactionId: { type: String, unique: true, required: true, maxlength: 30 },
    kind: { type: String, enum: ['promotion', 'subscription'], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'BDT' },
    providerMode: { type: String, required: true },
    providerStoreId: String,
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'cancelled', 'expired'],
      default: 'pending',
    },
    sessionKey: { type: String, select: false },
    checkoutUrl: String,
    validationId: { type: String, select: false },
    bankReference: String,
    riskLevel: Number,
    reviewRequired: { type: Boolean, default: false },
    reviewNote: String,
    reviewedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    holdReason: String,
    paidAt: Date,
    fulfilledAt: Date,
    lastCheckedAt: Date,
    durationDays: Number,
    credits: Number,
    expiresAt: Date,
  },
  { timestamps: true },
);
orderSchema.index({ payer: 1, clientId: 1 }, { unique: true });
orderSchema.index({ company: 1, createdAt: -1 });
orderSchema.index({ status: 1, fulfilledAt: 1 });
orderSchema.index({ validationId: 1 }, { unique: true, sparse: true });
export const BillingOrder = mongoose.model('BillingOrder', orderSchema);
const redemptionSchema = new mongoose.Schema({
  clientId: String,
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  startAt: Date,
  endAt: Date,
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});
const entitlementSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BillingOrder',
      unique: true,
      required: true,
    },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    kind: { type: String, enum: ['promotion', 'subscription'], required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    startsAt: Date,
    endsAt: Date,
    creditsTotal: { type: Number, default: 0 },
    redemptions: { type: [redemptionSchema], default: [] },
  },
  { timestamps: true },
);
entitlementSchema.index({ company: 1, kind: 1, status: 1, endsAt: -1 });
export const BillingEntitlement = mongoose.model('BillingEntitlement', entitlementSchema);
const lockSchema = new mongoose.Schema({ _id: String, token: String, leaseUntil: Date });
export const BillingLock = mongoose.model('BillingLock', lockSchema);
