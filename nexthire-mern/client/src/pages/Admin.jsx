import { useState } from 'react';
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  BadgeCheck,
  BriefcaseBusiness,
  Flag,
  Mail,
  ScrollText,
  ShieldCheck,
  Building2,
  FileText,
  LockKeyhole,
} from 'lucide-react';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { api, avatarUrl } from '../lib/api';
import { Bell, UserRound, BarChart3, Database, CreditCard, MailCheck } from 'lucide-react';
import { dateLabel } from '../lib/format';
import {
  Button,
  Input,
  Textarea,
  Select,
  FormError,
  PageIntro,
  Pagination,
  Modal,
  EmptyState,
  StatCard,
  Avatar,
} from '../components/UI';
import { Badge, Resource, SearchBox, WorkspaceHero, useAction } from '../components/WorkspaceUI';

export function AdminLayout() {
  const user = useAuth((state) => state.user);
  const entries = [
    ['/admin', 'Overview', LayoutDashboard],
    ['/admin/notifications', 'Notifications', Bell],
    ['/admin/users', 'People & accounts', Users],
    ['/admin/recruiters', 'Recruiter verification', BadgeCheck],
    ['/admin/jobs', 'Job moderation', BriefcaseBusiness],
    ['/admin/reports', 'Job reports', Flag],
    ['/admin/message-reports', 'Message reports', Flag],
    ['/admin/contacts', 'Support inbox', Mail],
    ['/admin/reports-analytics', 'Analytics & reports', BarChart3],
    ['/admin/operations', 'Operations & recovery', Database],
    ['/admin/billing', 'Payment review', CreditCard],
    ['/admin/email', 'Email verification', MailCheck],
    ['/admin/audit', 'Activity log', ScrollText],
    ['/admin/profile', 'My profile', UserRound],
    ['/admin/security', 'Account security', LockKeyhole],
  ];
  return (
    <div className="admin-background">
      <div className="container admin-shell">
        <aside className="admin-sidebar">
          <div className="admin-identity">
            <span className="feature-icon">
              <ShieldCheck size={24} />
            </span>
            <div>
              <strong>Control room</strong>
              <span>NextHire administration</span>
            </div>
          </div>
          <nav aria-label="Administration navigation">
            {entries.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/admin'}>
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="admin-sidebar-footer">
            <Avatar name={user.name} src={avatarUrl(user)} />
            <div>
              <strong>{user.name}</strong>
              <span>Administrator</span>
            </div>
          </div>
        </aside>
        <main className="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
export function AdminOverview() {
  usePageTitle('Admin overview');
  const resource = useResource('/admin/summary');
  return (
    <>
      <WorkspaceHero
        eyebrow="A CLEAR VIEW OF WHAT’S NEXT"
        title="Keep good opportunities growing."
        description="A little oversight makes a better place for everyone. Here’s what needs your attention."
        children={
          <span className="admin-hero-emblem" aria-hidden="true">
            <ShieldCheck size={74} strokeWidth={1.2} />
          </span>
        }
      />
      <Resource resource={resource}>
        {({ stats, recent }) => (
          <>
            <div className="stats-grid admin-stats">
              {[
                ['People', stats.users, Users],
                ['Job posts', stats.jobs, BriefcaseBusiness],
                ['Applications', stats.applications, FileText],
                ['Companies', stats.companies, Building2],
              ].map(([label, value, icon]) => (
                <StatCard key={label} label={label} value={value} icon={icon} />
              ))}
            </div>
            <div className="workspace-section-heading">
              <div>
                <span className="eyebrow">YOUR REVIEW QUEUE</span>
                <h2>A few things need you.</h2>
              </div>
              <Badge status="neutral">Admin workspace</Badge>
            </div>
            <div className="admin-queue">
              {[
                [
                  '/admin/recruiters?verification=pending',
                  'Recruiter requests',
                  stats.pendingVerification,
                  'Review the people behind the opportunities.',
                  BadgeCheck,
                ],
                [
                  '/admin/jobs?moderationStatus=pending',
                  'Jobs awaiting review',
                  stats.pendingJobs,
                  'Help new recruiters publish with confidence.',
                  BriefcaseBusiness,
                ],
                [
                  '/admin/reports?status=open',
                  'Open job reports',
                  stats.openReports,
                  'Look into concerns raised by the community.',
                  Flag,
                ],
                [
                  '/admin/contacts?status=unread',
                  'Unread messages',
                  stats.unreadContacts,
                  'A good answer makes all the difference.',
                  Mail,
                ],
              ].map(([to, title, count, description, Icon]) => (
                <Link to={to} className="panel queue-card" key={to}>
                  <span className="feature-icon">
                    <Icon size={22} />
                  </span>
                  <strong className="queue-number">{count}</strong>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span className="text-link">Open queue</span>
                </Link>
              ))}
            </div>
            <div className="workspace-section-heading">
              <h2>Recent activity</h2>
              <Link className="text-link" to="/admin/audit">
                View activity log
              </Link>
            </div>
            <div className="panel activity-list">
              {recent.length ? (
                recent.map((entry) => (
                  <div className="activity-entry" key={entry._id}>
                    <span className="activity-icon">
                      <CheckIcon />
                    </span>
                    <div>
                      <strong>{humanize(entry.action)}</strong>
                      <p>
                        {entry.actor?.name || 'System'}
                        {entry.detail ? ' · ' + entry.detail : ''}
                      </p>
                    </div>
                    <time>{dateLabel(entry.createdAt)}</time>
                  </div>
                ))
              ) : (
                <p className="quiet-empty">Your team’s administrative activity will appear here.</p>
              )}
            </div>
          </>
        )}
      </Resource>
    </>
  );
}
function CheckIcon() {
  return <ShieldCheck size={17} />;
}
function humanize(value = '') {
  return value.replaceAll('.', ' · ').replaceAll('_', ' ');
}
const configurations = {
  users: {
    title: 'People & accounts',
    description: 'Keep accounts healthy. Manage access with a clear record of every change.',
    filter: 'role',
    choices: ['candidate', 'recruiter', 'admin'],
    search: 'Search people by name, email or company',
  },
  recruiters: {
    title: 'Recruiter verification',
    description: 'Review company information and help candidates recognise trusted recruiters.',
    filter: 'verification',
    choices: ['pending', 'verified', 'unverified', 'rejected'],
    search: 'Search recruiters or companies',
  },
  jobs: {
    title: 'Job moderation',
    description: 'Review new opportunities, curate featured jobs and act on concerns.',
    filter: 'moderationStatus',
    choices: ['pending', 'approved', 'hidden', 'rejected'],
    search: 'Search job titles or companies',
  },
  reports: {
    title: 'Community reports',
    description: 'Read the concern, review the opportunity and record your decision.',
    filter: 'status',
    choices: ['open', 'reviewing', 'resolved', 'dismissed'],
  },
  contacts: {
    title: 'A better conversation.',
    description: 'Read messages, send thoughtful replies and keep support organised.',
    filter: 'status',
    choices: ['unread', 'read', 'replied', 'resolved'],
    search: 'Search support messages',
  },
  audit: {
    title: 'A clear record.',
    description: 'Account decisions, moderation and team changes, all in one place.',
    search: 'Search activity or notes',
  },
};
export function AdminList({ kind }) {
  const config = configurations[kind];
  usePageTitle(config.title);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [selected, setSelected] = useState(null);
  const resource = useResource('/admin/' + kind + '?' + params.toString());
  useSafePage(resource.data?.pagination, setParams);
  function filter(key, value) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    next.delete('page');
    setParams(next);
  }
  return (
    <>
      <PageIntro eyebrow="NEXTHIRE CONTROL ROOM" title={config.title}>
        {config.description}
      </PageIntro>
      <div className="workspace-toolbar admin-toolbar">
        {config.search && (
          <SearchBox
            placeholder={config.search}
            value={q}
            onChange={(event) => setQ(event.target.value)}
            onSubmit={(event) => {
              event.preventDefault();
              filter('q', q);
            }}
          />
        )}
        {config.filter && (
          <Select
            label="Filter"
            value={params.get(config.filter) || ''}
            onChange={(event) => filter(config.filter, event.target.value)}
            options={[
              { value: '', label: 'All ' + (kind === 'users' ? 'account types' : 'statuses') },
              ...config.choices,
            ]}
          />
        )}
        <span className="muted">{resource.data?.pagination.total ?? '—'} records</span>
      </div>
      <Resource resource={resource}>
        {({ items, pagination }) => (
          <>
            {items.length ? (
              <div className="admin-records">
                {items.map((item) => (
                  <AdminRecord
                    key={item._id}
                    kind={kind}
                    item={item}
                    review={() => setSelected(item)}
                  />
                ))}
              </div>
            ) : (
              <div className="panel">
                <EmptyState
                  title="All clear here."
                  description="No records match your current filters."
                  action={
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        setQ('');
                        setParams({});
                      }}
                    >
                      Clear filters
                    </button>
                  }
                />
              </div>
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
      {selected && (
        <Modal
          title={
            kind === 'contacts'
              ? 'Support conversation'
              : 'Review ' + (kind === 'recruiters' ? 'recruiter' : kind.slice(0, -1))
          }
          onClose={() => setSelected(null)}
        >
          <AdminReview
            key={selected._id}
            kind={kind}
            item={selected}
            done={() => {
              setSelected(null);
              resource.refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
function AdminRecord({ kind, item, review }) {
  if (kind === 'audit')
    return (
      <article className="panel activity-entry">
        <span className="feature-icon">
          <ScrollText size={20} />
        </span>
        <div>
          <h3>{humanize(item.action)}</h3>
          <p>
            {item.actor?.name || 'System'} · {item.actor?.email || ''}
          </p>
          {item.detail && <p>{item.detail}</p>}
          <small className="muted">Record {item.target}</small>
        </div>
        <time>{dateLabel(item.createdAt)}</time>
      </article>
    );
  const title =
    kind === 'jobs'
      ? item.title
      : kind === 'reports'
        ? item.job?.title || 'Removed job'
        : kind === 'contacts'
          ? item.subject
          : item.name;
  const subtitle =
    kind === 'jobs'
      ? item.company + ' · ' + (item.recruiter?.name || 'Recruiter')
      : kind === 'reports'
        ? (item.job?.company || '') + ' · ' + humanize(item.reason)
        : item.email;
  const status =
    kind === 'recruiters'
      ? item.recruiterVerification?.status || 'unverified'
      : kind === 'jobs'
        ? item.status === 'deleted'
          ? 'deleted'
          : item.moderationStatus
        : item.status || 'active';
  return (
    <article className="panel admin-record">
      <Avatar name={title} company={kind === 'jobs'} />
      <div className="admin-record-info">
        <h3>{title}</h3>
        <p>{subtitle}</p>
        {kind === 'users' && (
          <span className="muted">
            {item.role}
            {item.company ? ' · ' + item.company : ''}
          </span>
        )}
        {kind === 'recruiters' && (
          <span className="muted">{item.company || 'Company not listed'}</span>
        )}
        {(kind === 'reports' || kind === 'contacts') && (
          <p className="record-preview">{kind === 'reports' ? item.details : item.message}</p>
        )}
        <small className="muted">{dateLabel(item.createdAt)}</small>
      </div>
      <div className="admin-record-actions">
        <Badge status={status} />
        {item.featured && <Badge status="verified">Featured</Badge>}
        <button
          className="btn btn-secondary btn-sm"
          onClick={review}
          disabled={
            (kind === 'users' && item.role === 'admin') ||
            (kind === 'jobs' && item.status === 'deleted')
          }
        >
          {kind === 'contacts' ? 'Open message' : kind === 'users' ? 'Manage access' : 'Review'}
        </button>
      </div>
    </article>
  );
}
function AdminReview({ kind, item, done }) {
  const [status, setStatus] = useState(
    kind === 'users'
      ? item.status === 'suspended'
        ? 'active'
        : 'suspended'
      : kind === 'recruiters'
        ? item.recruiterVerification?.status === 'verified'
          ? 'pending'
          : 'verified'
        : kind === 'jobs'
          ? item.moderationStatus || 'approved'
          : kind === 'reports'
            ? 'reviewing'
            : item.status === 'unread'
              ? 'read'
              : item.status,
  );
  const [note, setNote] = useState(
    kind === 'recruiters'
      ? item.recruiterVerification?.adminNote || ''
      : kind === 'jobs'
        ? item.moderationNote || ''
        : item.adminNote || '',
  );
  const [reply, setReply] = useState(item.reply || '');
  const [featured, setFeatured] = useState(Boolean(item.featured));
  const [hideJob, setHideJob] = useState(false);
  const action = useAction();
  async function submit(event) {
    event.preventDefault();
    let path = '/admin/' + kind + '/' + item._id;
    let body;
    if (kind === 'users') {
      path += '/status';
      body = { status };
    } else if (kind === 'recruiters') {
      path += '/verification';
      body = { status, note };
    } else if (kind === 'jobs') body = { moderationStatus: status, moderationNote: note, featured };
    else if (kind === 'reports') body = { status, note, hideJob };
    else body = { status, reply };
    await action.run(() => api(path, { method: 'PATCH', body }), done);
  }
  return (
    <form className="stack-form admin-review-form" onSubmit={submit}>
      <FormError message={action.error} />
      {kind === 'users' && (
        <>
          <h3>{item.name}</h3>
          <p>
            {item.email} · {item.role}
          </p>
          <div className="notice">
            {status === 'suspended'
              ? 'Suspending this account revokes its sessions and hides its job posts. Existing applications and account data are preserved.'
              : 'Restoring access allows sign-in again. Previously hidden jobs require a separate review.'}
          </div>
          <Select
            label="Account access"
            options={['active', 'suspended']}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
        </>
      )}
      {kind === 'recruiters' && (
        <>
          <h3>
            {item.name} · {item.company}
          </h3>
          <p>{item.email}</p>
          {item.recruiterVerification?.website && (
            <a
              className="text-link"
              href={item.recruiterVerification.website}
              target="_blank"
              rel="noopener noreferrer"
            >
              Review company website
            </a>
          )}
          <div className="review-evidence">
            <strong>Supporting information</strong>
            <p className="preserve-lines">
              {item.recruiterVerification?.evidence || 'No supporting information submitted.'}
            </p>
          </div>
          <Select
            label="Verification decision"
            options={['verified', 'pending', 'rejected']}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
          <p className="muted">
            Verification approves this recruiter’s pending job posts. Review the company information
            before approving.
          </p>
        </>
      )}
      {kind === 'jobs' && (
        <>
          <h3>{item.title}</h3>
          <p>
            {item.company} · {item.location}
          </p>
          <div className="review-evidence">
            <p className="preserve-lines">{item.description}</p>
            <h4>Requirements</h4>
            <ul>
              {item.requirements?.map((requirement, index) => (
                <li key={index}>{requirement}</li>
              ))}
            </ul>
          </div>
          <Select
            label="Moderation decision"
            options={['approved', 'pending', 'hidden', 'rejected']}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={featured}
              onChange={(event) => setFeatured(event.target.checked)}
            />
            Feature this job on the homepage
          </label>
        </>
      )}
      {kind === 'reports' && (
        <>
          <h3>{item.job?.title || 'Removed job'}</h3>
          <Badge status="pending">{humanize(item.reason)}</Badge>
          <div className="review-evidence">
            <p className="preserve-lines">{item.details}</p>
          </div>
          <p className="muted">
            Reported by {item.reporter?.name} · {item.reporter?.email}
          </p>
          <Select
            label="Report decision"
            options={['reviewing', 'resolved', 'dismissed']}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={hideJob}
              onChange={(event) => setHideJob(event.target.checked)}
            />
            Hide the job from public listings
          </label>
        </>
      )}
      {['recruiters', 'jobs', 'reports'].includes(kind) && (
        <Textarea
          label="Decision note"
          required={kind === 'reports' || ['rejected', 'hidden'].includes(status)}
          minLength={kind === 'reports' || ['rejected', 'hidden'].includes(status) ? 10 : 0}
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          hint={
            kind === 'recruiters'
              ? 'This note is visible to the recruiter.'
              : kind === 'reports'
                ? 'This note is visible to the reporter.'
                : 'Visible to the job’s hiring team.'
          }
        />
      )}
      {kind === 'contacts' && (
        <>
          <h3>{item.subject}</h3>
          <p>
            {item.name} · {item.email}
          </p>
          <div className="review-evidence">
            <p className="preserve-lines">{item.message}</p>
          </div>
          {item.reply && (
            <div className="notice">
              <strong>Previous reply</strong>
              <p className="preserve-lines">{item.reply}</p>
            </div>
          )}
          <Select
            label="Message status"
            options={['read', 'replied', 'resolved']}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
          {status === 'replied' && (
            <Textarea
              label="Your reply"
              required
              minLength={10}
              maxLength={5000}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Write a helpful reply…"
            />
          )}
        </>
      )}
      <Button
        className={kind === 'users' && status === 'suspended' ? 'btn-danger' : 'btn-primary'}
        loading={action.busy}
        type="submit"
      >
        {kind === 'contacts' && status === 'replied' ? 'Send reply' : 'Save decision'}
      </Button>
    </form>
  );
}
