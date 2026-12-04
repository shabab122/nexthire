import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, Megaphone, Sparkles, ShieldCheck } from 'lucide-react';
import { useAuth } from '../store/auth';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import { useLiveResource } from '../lib/activity-hooks';
import { api } from '../lib/api';
import { Resource, Badge, useAction } from '../components/WorkspaceUI';
import {
  PageIntro,
  Button,
  Input,
  Select,
  Textarea,
  Modal,
  FormError,
  EmptyState,
  Pagination,
} from '../components/UI';
const price = (amount) =>
  'BDT ' +
  (amount / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function Billing() {
  usePageTitle('Company billing');
  const companies = useResource('/companies/mine');
  return (
    <>
      <PageIntro eyebrow="GIVE GOOD OPPORTUNITIES A LITTLE MORE REACH" title="Company billing.">
        Promotions and Recruiter Pro passes are optional. Existing account, job and application
        tools stay available.
      </PageIntro>
      <Resource resource={companies}>
        {({ companies: items }) => {
          const eligible = items.filter((item) => ['owner', 'manager'].includes(item.myRole));
          return eligible.length ? (
            <CompanyBilling companies={eligible} />
          ) : (
            <EmptyState
              icon={CreditCard}
              title="Billing belongs to company owners and managers."
              description="Ask your company owner or manager to manage paid services."
            />
          );
        }}
      </Resource>
    </>
  );
}
function CompanyBilling({ companies }) {
  const [params, setParams] = useSearchParams(),
    company = params.get('company') || companies[0]._id;
  const resource = useLiveResource('/billing/company/' + company, 15000);
  const [checkout, setCheckout] = useState(null);
  const orderId = params.get('order'),
    selected = useLiveResource(orderId ? '/billing/orders/' + orderId : null, 10000);
  const refresh = () => {
    resource.refresh();
    selected.refresh();
  };
  return (
    <>
      <div className="panel billing-company-picker">
        <Select
          label="Billing company"
          value={company}
          options={companies.map((item) => ({ value: item._id, label: item.name }))}
          onChange={(event) => setParams({ company: event.target.value })}
        />
      </div>
      <Resource resource={resource}>
        {(data) => (
          <>
            {data.catalog.mode === 'demo' && (
              <div className="notice billing-demo">
                <ShieldCheck size={20} />
                <div>
                  <strong>Local payment demo</strong>
                  <p>
                    Checkout is simulated. No money is charged and no payment data is sent to a
                    provider.
                  </p>
                </div>
              </div>
            )}
            {data.catalog.mode === 'off' && (
              <div className="notice">Paid services are currently disabled on this server.</div>
            )}
            {data.catalog.mode === 'sslcommerz_sandbox' && (
              <div className="notice">
                SSLCOMMERZ sandbox checkout uses test payments. Use the provider’s test payment
                details.
              </div>
            )}
            <div className="billing-plan-grid">
              <article className="panel billing-plan">
                <span className="feature-icon">
                  <Megaphone size={25} />
                </span>
                <h2>Job promotion</h2>
                <p>
                  Give an approved, open job a labelled Sponsored placement in newest-first search
                  results.
                </p>
                <strong className="plan-price">{price(data.catalog.promotion.price)}</strong>
                <span>{data.catalog.promotion.days} days per purchase</span>
                <Button
                  className="btn-primary"
                  disabled={data.catalog.mode === 'off'}
                  onClick={() => setCheckout('promotion')}
                >
                  Promote a job
                </Button>
              </article>
              <article className="panel billing-plan pro-plan">
                <span className="feature-icon">
                  <Sparkles size={25} />
                </span>
                <h2>Recruiter Pro</h2>
                <p>
                  {data.catalog.subscription.credits} promotion credits to use during a{' '}
                  {data.catalog.subscription.days}-day pass. Each credit adds{' '}
                  {data.catalog.subscription.promotionDays} promotion days.
                </p>
                <strong className="plan-price">{price(data.catalog.subscription.price)}</strong>
                <span>Manual renewal · No automatic charges</span>
                <Button
                  className="btn-primary"
                  disabled={data.catalog.mode === 'off'}
                  onClick={() => setCheckout('subscription')}
                >
                  Get a 30-day pass
                </Button>
              </article>
            </div>
            {orderId && (
              <Resource resource={selected}>
                {({ order }) => <OrderPanel order={order} onChanged={refresh} />}
              </Resource>
            )}
            <section className="panel billing-entitlements">
              <h2>Your active and upcoming benefits</h2>
              {data.grants.length ? (
                data.grants.map((grant) => (
                  <Grant
                    key={grant._id}
                    grant={grant}
                    company={company}
                    jobs={data.jobs}
                    onChanged={refresh}
                  />
                ))
              ) : (
                <p className="muted">Paid benefits will appear here after a payment is verified.</p>
              )}
            </section>
            <section className="panel billing-orders">
              <h2>Payment history</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Service</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Environment</th>
                      <th>Created</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((order) => (
                      <tr key={order._id}>
                        <td>{order.transactionId}</td>
                        <td>{order.kind}</td>
                        <td>{price(order.amount)}</td>
                        <td>
                          {order.status}
                          {order.reviewRequired
                            ? ' · review required'
                            : order.holdReason
                              ? ' · activation pending'
                              : ''}
                        </td>
                        <td>{order.providerMode}</td>
                        <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                        <td>
                          <button
                            className="text-link"
                            onClick={() => setParams({ company, order: order._id })}
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.orders.length && <p className="muted">No payments yet.</p>}
            </section>
            {checkout && (
              <Modal
                title={checkout === 'promotion' ? 'Promote a job' : 'Recruiter Pro checkout'}
                onClose={() => setCheckout(null)}
              >
                <Checkout
                  kind={checkout}
                  data={data}
                  onCreated={(order) => {
                    setCheckout(null);
                    setParams({ company, order: order._id });
                    resource.refresh();
                  }}
                />
              </Modal>
            )}
          </>
        )}
      </Resource>
    </>
  );
}
function Checkout({ kind, data, onCreated }) {
  const user = useAuth((state) => state.user),
    [clientId] = useState(() => crypto.randomUUID()),
    action = useAction();
  const [jobId, setJobId] = useState(''),
    [contact, setContact] = useState({
      name: user.name,
      email: user.email,
      phone: '',
      address: '',
      city: '',
      postcode: '',
      country: 'Bangladesh',
    });
  const provider = data.catalog.mode.startsWith('sslcommerz'),
    amount = kind === 'promotion' ? data.catalog.promotion.price : data.catalog.subscription.price;
  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        action.run(
          () =>
            api('/billing/checkout', {
              method: 'POST',
              body: {
                kind,
                companyId: data.company._id,
                clientId,
                ...(kind === 'promotion' ? { jobId } : {}),
                ...(provider ? { contact } : {}),
              },
            }),
          (result) => {
            if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
            else onCreated(result.order);
          },
        );
      }}
    >
      <p className="checkout-total">
        {price(amount)}{' '}
        <small>
          {kind === 'promotion' ? '7-day job promotion' : '30-day pass with 3 promotion credits'}
        </small>
      </p>
      <p className="muted">
        {provider
          ? 'Billing contact details are sent to SSLCOMMERZ to create your secure checkout. This application does not collect card numbers.'
          : 'This is a local simulation. You will choose a demo payment outcome on the next screen.'}
      </p>
      <FormError message={action.error} />
      {kind === 'promotion' && (
        <Select
          label="Job to promote"
          required
          value={jobId}
          onChange={(event) => setJobId(event.target.value)}
          options={[
            { value: '', label: 'Choose an approved, open job' },
            ...data.jobs
              .filter((job) => job.status === 'open' && job.moderationStatus === 'approved')
              .map((job) => ({ value: job._id, label: job.title })),
          ]}
          hint="The full promotion period must fit before the job deadline."
        />
      )}
      {provider && (
        <>
          {!user.emailVerifiedAt && (
            <div className="notice">
              <span>
                Verify your account email before checkout.{' '}
                <Link className="text-link" to="/dashboard/email">
                  Email verification
                </Link>
              </span>
            </div>
          )}
          <div className="form-grid">
            {[
              ['name', 'Billing name', 50],
              ['email', 'Verified email', 50],
              ['phone', 'Billing phone', 20],
              ['address', 'Billing address', 50],
              ['city', 'City', 50],
              ['postcode', 'Postcode', 30],
              ['country', 'Country', 50],
            ].map(([key, label, max]) => (
              <Input
                key={key}
                label={label}
                required
                readOnly={key === 'email'}
                type={key === 'email' ? 'email' : 'text'}
                maxLength={max}
                value={contact[key]}
                onChange={(event) => setContact({ ...contact, [key]: event.target.value })}
              />
            ))}
          </div>
        </>
      )}
      <Button
        type="submit"
        className="btn-primary"
        loading={action.busy}
        disabled={provider && !user.emailVerifiedAt}
      >
        {provider ? 'Continue to SSLCOMMERZ' : 'Continue to demo checkout'}
      </Button>
    </form>
  );
}
function OrderPanel({ order, onChanged }) {
  const action = useAction();
  return (
    <section className="panel order-detail">
      <div className="activity-card-heading">
        <div>
          <h2>Payment {order.transactionId}</h2>
          <p>
            {order.kind} · {price(order.amount)}
          </p>
        </div>
        <Badge status={order.status === 'paid' ? 'verified' : 'neutral'}>{order.status}</Badge>
      </div>
      <FormError message={action.error} />
      {order.status === 'paid' ? (
        <div className="notice">
          {order.reviewRequired
            ? 'Payment was received and is awaiting a provider-risk review. Service is not activated yet.'
            : order.fulfilledAt
              ? 'Payment is confirmed and its benefit is recorded. Review the benefit dates below.'
              : 'Payment is confirmed. Activation is pending until the job meets its publication and deadline requirements.'}
        </div>
      ) : (
        <p className="muted">
          Access is activated after server-side payment confirmation. A return from checkout alone
          does not activate it.
        </p>
      )}
      {order.providerMode === 'demo' && order.status === 'pending' && (
        <div className="demo-payment-actions">
          <p>Choose a simulated outcome. No money will be charged.</p>
          <div className="activity-actions">
            {[
              ['success', 'Simulate successful payment'],
              ['failed', 'Simulate failure'],
              ['cancelled', 'Cancel demo checkout'],
            ].map(([outcome, label]) => (
              <Button
                key={outcome}
                className={outcome === 'success' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                loading={action.busy}
                onClick={() =>
                  action.run(
                    () =>
                      api('/billing/orders/' + order._id + '/demo', {
                        method: 'POST',
                        body: { outcome },
                      }),
                    onChanged,
                  )
                }
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {order.providerMode.startsWith('sslcommerz') && (
        <div className="activity-actions">
          {order.checkoutUrl && order.status === 'pending' && (
            <a className="btn btn-primary btn-sm" href={order.checkoutUrl}>
              Open secure checkout
            </a>
          )}
          <Button
            className="btn-secondary btn-sm"
            loading={action.busy}
            onClick={() =>
              action.run(
                () => api('/billing/orders/' + order._id + '/check', { method: 'POST' }),
                onChanged,
              )
            }
          >
            Check payment status
          </Button>
        </div>
      )}
      {order.bankReference && (
        <p className="field-hint">Provider payment reference: {order.bankReference}</p>
      )}
    </section>
  );
}
function Grant({ grant, company, jobs, onChanged }) {
  const [jobId, setJobId] = useState(''),
    attempt = useRef(null),
    action = useAction(),
    active = new Date(grant.startsAt) <= new Date();
  const credits = grant.creditsTotal - grant.redemptions.length;
  return (
    <article className="billing-grant">
      <div>
        <h3>
          {grant.kind === 'subscription'
            ? 'Recruiter Pro pass'
            : grant.job?.title || 'Job promotion'}
        </h3>
        <p>
          {new Date(grant.startsAt).toLocaleString()} — {new Date(grant.endsAt).toLocaleString()}
        </p>
        <Badge status={active ? 'verified' : 'neutral'}>{active ? 'Active' : 'Upcoming'}</Badge>
      </div>
      {grant.kind === 'subscription' && (
        <div className="stack-form">
          <strong>{credits} promotion credits remaining</strong>
          <p className="field-hint">
            Use credits during the pass period. A redeemed promotion runs for its full 7 days.
            Credits are not automatically renewed or carried over.
          </p>
          <Select
            label="Apply credit to job"
            value={jobId}
            onChange={(event) => {
              setJobId(event.target.value);
              attempt.current = null;
            }}
            options={[
              { value: '', label: 'Choose a job' },
              ...jobs
                .filter((job) => job.status === 'open' && job.moderationStatus === 'approved')
                .map((job) => ({ value: job._id, label: job.title })),
            ]}
          />
          <FormError message={action.error} />
          <Button
            className="btn-secondary btn-sm"
            disabled={!active || credits <= 0 || !jobId}
            loading={action.busy}
            onClick={() => {
              if (!attempt.current) attempt.current = crypto.randomUUID();
              action.run(
                () =>
                  api('/billing/redeem', {
                    method: 'POST',
                    body: {
                      companyId: company,
                      grantId: grant._id,
                      jobId,
                      clientId: attempt.current,
                    },
                  }),
                () => {
                  attempt.current = null;
                  onChanged();
                },
              );
            }}
          >
            Use one promotion credit
          </Button>
        </div>
      )}
    </article>
  );
}
export function AdminBilling() {
  usePageTitle('Payment review');
  const [params, setParams] = useSearchParams(),
    resource = useResource('/billing/admin/orders?' + params.toString()),
    [reviewing, setReviewing] = useState(null);
  useSafePage(resource.data?.pagination, setParams);
  return (
    <>
      <PageIntro eyebrow="PAYMENTS WITH A CLEAR RECORD" title="Payment review.">
        Inspect provider-confirmed payments, pending activations and risk holds. Risk-held funds may
        require merchant review/refund handling before a decision.
      </PageIntro>
      <div className="panel activity-toolbar">
        <Select
          label="Payment status"
          value={params.get('status') || ''}
          onChange={(event) => setParams(event.target.value ? { status: event.target.value } : {})}
          options={[
            { value: '', label: 'All payments' },
            'pending',
            'paid',
            'failed',
            'cancelled',
            'expired',
          ]}
        />
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={params.get('review') === 'true'}
            onChange={(event) => setParams(event.target.checked ? { review: 'true' } : {})}
          />
          Risk reviews only
        </label>
      </div>
      <Resource resource={resource}>
        {({ orders, pagination }) => (
          <>
            {orders.length ? (
              <div className="activity-card-list">
                {orders.map((order) => (
                  <article className="panel admin-payment-card" key={order._id}>
                    <div className="activity-card-heading">
                      <div>
                        <h2>
                          {order.company?.name} · {order.kind}
                        </h2>
                        <p>
                          {order.transactionId} · {price(order.amount)} · {order.providerMode}
                        </p>
                      </div>
                      <Badge status={order.status === 'paid' ? 'verified' : 'neutral'}>
                        {order.status}
                      </Badge>
                    </div>
                    <p className="muted">
                      Payer: {order.payer?.name} · {order.payer?.email}
                    </p>
                    {order.job && <p>{order.job.title}</p>}
                    <p className="field-hint">
                      {order.fulfilledAt
                        ? 'Activated ' + new Date(order.fulfilledAt).toLocaleString()
                        : order.holdReason || 'Activation not complete'}
                      {order.bankReference ? ' · Provider reference ' + order.bankReference : ''}
                    </p>
                    {order.reviewRequired && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setReviewing(order)}
                      >
                        Review risk hold
                      </button>
                    )}
                    {order.reviewNote && <p>{order.reviewNote}</p>}
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState icon={CreditCard} title="No payments in this view." />
            )}
            <Pagination
              pagination={pagination}
              onPage={(page) => {
                const next = new URLSearchParams(params);
                next.set('page', page);
                setParams(next);
              }}
            />
          </>
        )}
      </Resource>
      {reviewing && (
        <Modal title="Review provider risk hold" onClose={() => setReviewing(null)}>
          <RiskReview
            order={reviewing}
            onDone={() => {
              setReviewing(null);
              resource.refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
function RiskReview({ order, onDone }) {
  const [note, setNote] = useState(''),
    action = useAction();
  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        action.run(
          () =>
            api('/billing/admin/orders/' + order._id + '/review', {
              method: 'PATCH',
              body: { note },
            }),
          onDone,
        );
      }}
    >
      <p>
        The provider flagged this confirmed payment for review. Approving records your decision and
        activates the service when eligible. Handle a required refund through your merchant account
        before closing its support case.
      </p>
      <FormError message={action.error} />
      <Textarea
        label="Payment review note"
        required
        minLength={10}
        maxLength={1000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <Button type="submit" className="btn-primary" loading={action.busy}>
        Approve service activation
      </Button>
    </form>
  );
}
