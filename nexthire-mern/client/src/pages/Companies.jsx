import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Building2,
  MapPin,
  Globe2,
  Users,
  Plus,
  Upload,
  Copy,
  ShieldCheck,
  Check,
  Mail,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../store/auth';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import { api } from '../lib/api';
import { dateLabel } from '../lib/format';
import { notify } from '../store/toast';
import {
  Input,
  Textarea,
  Select,
  Button,
  FormError,
  PageIntro,
  Pagination,
  EmptyState,
  Modal,
  ConfirmDialog,
  Avatar,
} from '../components/UI';
import {
  Badge,
  CompanyLogo,
  Resource,
  SearchBox,
  useAction,
  WorkspaceHero,
} from '../components/WorkspaceUI';
import JobCard from '../components/JobCard';

export default function Companies() {
  usePageTitle('Explore companies');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const resource = useResource('/companies?' + params.toString());
  useSafePage(resource.data?.pagination, setParams);
  return (
    <div className="container page-shell">
      <WorkspaceHero
        eyebrow="GET TO KNOW YOUR NEXT TEAM"
        title="Good companies. Better possibilities."
        description="Look beyond the job title. Find a team whose work, people and values feel right for you."
      />
      <div className="workspace-toolbar">
        <SearchBox
          placeholder="Company, industry or location"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          onSubmit={(event) => {
            event.preventDefault();
            setParams(q ? { q } : {});
          }}
        />
        <span className="muted">{resource.data?.pagination.total ?? '—'} companies to explore</span>
      </div>
      <Resource resource={resource}>
        {({ companies, pagination }) =>
          companies.length ? (
            <>
              <div className="company-grid">
                {companies.map((company) => (
                  <article className="panel company-card" key={company._id}>
                    <div className="company-card-heading">
                      <CompanyLogo company={company} />
                      <Badge status="neutral">{company.industry || 'Growing team'}</Badge>
                    </div>
                    <h2>
                      <Link to={'/companies/' + company.slug}>{company.name}</Link>
                    </h2>
                    <p>{company.tagline || 'Meet your next team.'}</p>
                    <div className="company-card-meta">
                      <span>
                        <MapPin size={15} />
                        {company.location || 'Location flexible'}
                      </span>
                      <span>
                        <Users size={15} />
                        {company.size || 'Team size not listed'}
                      </span>
                    </div>
                    <div className="company-card-bottom">
                      <strong>
                        {company.openJobs} open {company.openJobs === 1 ? 'role' : 'roles'}
                      </strong>
                      <Link className="btn btn-secondary btn-sm" to={'/companies/' + company.slug}>
                        Meet the company
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
              <Pagination
                pagination={pagination}
                onPage={(page) => setParams({ ...(q ? { q } : {}), page })}
              />
            </>
          ) : (
            <EmptyState
              title="No companies found"
              description="Try another company name, industry or city."
              action={
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setQ('');
                    setParams({});
                  }}
                >
                  Show all companies
                </button>
              }
            />
          )
        }
      </Resource>
    </div>
  );
}
export function CompanyDetails() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const resource = useResource('/companies/' + slug + '/public?' + params.toString());
  usePageTitle(resource.data?.company.name || 'Company');
  return (
    <div className="container page-shell">
      <Link className="breadcrumb" to="/companies">
        All companies
      </Link>
      <Resource resource={resource}>
        {({ company, jobs, pagination }) => (
          <>
            <section className="company-cover">
              <div className="company-cover-art" aria-hidden="true" />
              <CompanyLogo company={company} large />
              <div>
                <span className="eyebrow">{company.industry || 'MEET THE TEAM'}</span>
                <h1>{company.name}</h1>
                <p>{company.tagline || 'Your next chapter could start here.'}</p>
              </div>
              {company.website && (
                <a
                  className="btn btn-lime"
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Globe2 size={17} />
                  Visit website
                </a>
              )}
            </section>
            <div className="company-detail-grid">
              <article className="panel company-about">
                <span className="eyebrow">THE PEOPLE BEHIND THE WORK</span>
                <h2>About {company.name}</h2>
                <p className="preserve-lines">
                  {company.description ||
                    'This company is putting together its story. Explore its open roles below.'}
                </p>
                {company.benefits?.length > 0 && (
                  <>
                    <h3>Good things, included.</h3>
                    <div className="company-benefits">
                      {company.benefits.map((benefit) => (
                        <span key={benefit}>
                          <Check size={17} />
                          {benefit}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </article>
              <aside className="panel company-facts">
                <h3>A closer look</h3>
                <dl>
                  <dt>Industry</dt>
                  <dd>{company.industry || 'Not listed'}</dd>
                  <dt>Team size</dt>
                  <dd>{company.size || 'Not listed'}</dd>
                  <dt>Location</dt>
                  <dd>{company.location || 'Not listed'}</dd>
                  {company.foundedYear && (
                    <>
                      <dt>Founded</dt>
                      <dd>{company.foundedYear}</dd>
                    </>
                  )}
                </dl>
              </aside>
            </div>
            <div className="section-heading">
              <div>
                <span className="eyebrow">MAKE YOUR NEXT MOVE</span>
                <h2>Open opportunities</h2>
                <p>
                  {pagination.total} open {pagination.total === 1 ? 'role' : 'roles'} at{' '}
                  {company.name}
                </p>
              </div>
            </div>
            {jobs.length ? (
              <>
                <div className="job-grid">
                  {jobs.map((job) => (
                    <JobCard key={job._id} job={job} />
                  ))}
                </div>
                <Pagination pagination={pagination} onPage={(page) => setParams({ page })} />
              </>
            ) : (
              <EmptyState
                title="No open roles right now"
                description="Check back for new opportunities or explore other companies."
                action={
                  <Link className="btn btn-primary" to="/jobs">
                    Explore all jobs
                  </Link>
                }
              />
            )}
          </>
        )}
      </Resource>
    </div>
  );
}
export function CompanyWorkspace({ tab = 'profile' }) {
  usePageTitle(tab === 'team' ? 'Recruiter team' : 'Company workspace');
  const [params, setParams] = useSearchParams();
  const resource = useResource('/companies/mine');
  const [creating, setCreating] = useState(false);
  const company =
    resource.data?.companies.find((item) => item._id === params.get('company')) ||
    resource.data?.companies[0];
  return (
    <>
      <PageIntro
        eyebrow="BUILD SOMETHING TOGETHER"
        title={tab === 'team' ? 'Your hiring team.' : 'Your company, introduced.'}
        action={
          <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>
            <Plus size={17} />
            New company
          </button>
        }
      >
        {tab === 'team'
          ? 'Bring the right people into your hiring process.'
          : 'Give candidates a real sense of the people behind the opportunity.'}
      </PageIntro>
      <Resource resource={resource}>
        {() => (
          <>
            <div className="workspace-switcher panel">
              <CompanyLogo company={company} />
              <Select
                label="Company workspace"
                value={company._id}
                onChange={(event) => setParams({ company: event.target.value })}
                options={resource.data.companies.map((item) => ({
                  value: item._id,
                  label: item.name,
                }))}
              />
              <Badge status="neutral">{company.myRole}</Badge>
              <Link className="text-link" to={'/companies/' + company.slug}>
                View public page
              </Link>
            </div>
            <div className="workspace-tabs">
              <Link
                className={tab === 'profile' ? 'active' : ''}
                to={'/dashboard/company?company=' + company._id}
              >
                <Building2 size={17} />
                Company profile
              </Link>
              <Link
                className={tab === 'team' ? 'active' : ''}
                to={'/dashboard/team?company=' + company._id}
              >
                <Users size={17} />
                Team & invitations
              </Link>
            </div>
            {tab === 'team' ? (
              <TeamWorkspace key={company._id} company={company} onLeft={resource.refresh} />
            ) : (
              <CompanyForm
                key={company._id + company.updatedAt}
                company={company}
                onSaved={resource.refresh}
              />
            )}
          </>
        )}
      </Resource>
      {creating && (
        <Modal title="Start a company workspace" onClose={() => setCreating(false)}>
          <CompanyForm
            compact
            onSaved={() => {
              setCreating(false);
              resource.refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
const emptyCompany = {
  name: '',
  tagline: '',
  description: '',
  website: '',
  logoUrl: '',
  industry: '',
  size: '',
  location: '',
  foundedYear: '',
  benefits: [],
};
function CompanyForm({ company, onSaved, compact = false }) {
  const [form, setForm] = useState(company || emptyCompany);
  const [benefits, setBenefits] = useState((company?.benefits || []).join('\n'));
  const action = useAction();
  const editable = !company || ['owner', 'manager'].includes(company.myRole);
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const field = (name) => ({
    name,
    value: form[name] ?? '',
    onChange: change,
    disabled: !editable,
  });
  async function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 3 * 1024 * 1024
    ) {
      action.setError('Choose a PNG, JPEG or WebP image smaller than 3 MB.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const logoUrl = canvas.toDataURL('image/webp', 0.78);
      if (logoUrl.length > 80000)
        throw new Error('This image is still too large. Please use a simpler logo.');
      setForm((previous) => ({ ...previous, logoUrl }));
      action.setError('');
    } catch (error) {
      action.setError(error.message || 'Could not read this image. Try a different file.');
    }
  }
  async function submit(event) {
    event.preventDefault();
    await action.run(
      () =>
        api(company ? '/companies/' + company._id : '/companies', {
          method: company ? 'PUT' : 'POST',
          body: {
            ...form,
            foundedYear: form.foundedYear ? Number(form.foundedYear) : null,
            benefits: [
              ...new Set(
                benefits
                  .split('\n')
                  .map((line) => line.trim())
                  .filter(Boolean),
              ),
            ],
          },
        }),
      onSaved,
    );
  }
  return (
    <form className={'stack-form ' + (compact ? '' : 'panel settings-card')} onSubmit={submit}>
      {!editable && (
        <div className="notice">
          Only the company owner and managers can edit this profile. You can manage your own jobs.
        </div>
      )}
      <FormError message={action.error} />
      <div className="logo-editor">
        <CompanyLogo key={form.logoUrl} company={form} large />
        <div>
          <h3>A familiar face for your company.</h3>
          <p className="muted">Use your logo to help candidates recognise your team.</p>
          {editable && (
            <label className="btn btn-secondary btn-sm upload-button">
              <Upload size={16} />
              Upload logo
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} />
              <span className="sr-only">Choose company logo</span>
            </label>
          )}
        </div>
      </div>
      <div className="form-grid">
        <Input label="Company name" required minLength={2} maxLength={100} {...field('name')} />
        <Input
          label="Tagline"
          maxLength={160}
          placeholder="What makes your team different?"
          {...field('tagline')}
        />
        <Input
          label="Website"
          type="url"
          placeholder="https://yourcompany.com"
          maxLength={1000}
          {...field('website')}
        />
        <Input
          label="Industry"
          maxLength={80}
          placeholder="e.g. Technology & Design"
          {...field('industry')}
        />
        <Input
          label="Location"
          maxLength={120}
          placeholder="Dhaka, Bangladesh"
          {...field('location')}
        />
        <Select
          label="Team size"
          options={[
            { value: '', label: 'Select team size' },
            '1–10',
            '11–50',
            '51–200',
            '201–500',
            '501–1000',
            '1000+',
          ]}
          {...field('size')}
        />
        <Input
          label="Founded year"
          type="number"
          min={1800}
          max={new Date().getFullYear()}
          {...field('foundedYear')}
        />
        {!form.logoUrl?.startsWith('data:') && (
          <Input
            label="Or use a logo URL"
            type="url"
            maxLength={1000}
            placeholder="https://yourcompany.com/logo.png"
            {...field('logoUrl')}
          />
        )}
      </div>
      {form.logoUrl && editable && (
        <button
          className="text-link"
          type="button"
          onClick={() => setForm({ ...form, logoUrl: '' })}
        >
          Remove logo
        </button>
      )}
      <Textarea
        label="About the company"
        maxLength={4000}
        placeholder="Tell candidates about your work, culture and the difference your team makes."
        {...field('description')}
      />
      <Textarea
        label="Benefits & culture"
        value={benefits}
        maxLength={1500}
        disabled={!editable}
        onChange={(event) => setBenefits(event.target.value)}
        hint="One item per line. Up to 12 items, 120 characters each."
      />
      {editable && (
        <div className="form-footer">
          <Button className="btn-primary" type="submit" loading={action.busy}>
            {company ? 'Save company profile' : 'Create workspace'}
          </Button>
        </div>
      )}
    </form>
  );
}
function TeamWorkspace({ company, onLeft }) {
  const resource = useResource('/companies/' + company._id + '/team');
  const user = useAuth((state) => state.user);
  const [form, setForm] = useState({ email: '', role: 'recruiter' });
  const [inviteUrl, setInviteUrl] = useState('');
  const [remove, setRemove] = useState(null);
  const action = useAction();
  const canManage = ['owner', 'manager'].includes(company.myRole);
  async function invite(event) {
    event.preventDefault();
    await action.run(
      () => api('/companies/' + company._id + '/invitations', { method: 'POST', body: form }),
      (result) => {
        setInviteUrl(result.inviteUrl);
        setForm({ email: '', role: 'recruiter' });
        resource.refresh();
      },
    );
  }
  return (
    <div className="team-workspace">
      {canManage && (
        <section className="panel settings-card">
          <div className="settings-card-heading">
            <span className="feature-icon">
              <Mail size={23} />
            </span>
            <div>
              <h2>Good hiring is a team effort.</h2>
              <p>Invite a colleague. They’ll join using their own recruiter account.</p>
            </div>
          </div>
          <form className="invite-form" onSubmit={invite}>
            <Input
              label="Colleague’s email"
              type="email"
              required
              maxLength={254}
              placeholder="colleague@company.com"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <Select
              label="Team role"
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
              options={company.myRole === 'owner' ? ['recruiter', 'manager'] : ['recruiter']}
            />
            <Button className="btn-primary" loading={action.busy} type="submit">
              <Plus size={17} />
              Invite teammate
            </Button>
          </form>
          <p className="muted small-note">
            Managers manage the company profile and all company jobs. Recruiters manage their own
            posts. Only owners can change team roles.
          </p>
          {inviteUrl && (
            <div className="invite-link-box">
              <Input
                label="Share invitation link"
                value={inviteUrl}
                readOnly
                onFocus={(event) => event.target.select()}
              />
              <button
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(inviteUrl);
                    notify('Invitation link copied.');
                  } catch {
                    action.setError(
                      'Copy is unavailable. Select the invitation link and copy it manually.',
                    );
                  }
                }}
              >
                <Copy size={16} />
                Copy link
              </button>
              <small>Only the invited email can accept. Link expires in 7 days.</small>
            </div>
          )}
        </section>
      )}
      <FormError message={action.error} />
      <Resource resource={resource}>
        {({ members, invitations }) => (
          <>
            <div className="workspace-section-heading">
              <h2>People on your team</h2>
              <Badge status="neutral">{members.length} / 50 members</Badge>
            </div>
            <div className="team-list">
              {members.map((member) => (
                <article className="panel team-member" key={member.user?._id || 'missing'}>
                  <Avatar name={member.user?.name} />
                  <div className="team-person">
                    <h3>
                      {member.user?.name || 'Unavailable member'}
                      {member.user?._id === user._id && <small> You</small>}
                    </h3>
                    <p>{member.user?.email}</p>
                  </div>
                  <Badge status={member.user?.status === 'suspended' ? 'suspended' : 'neutral'}>
                    {member.user?.status === 'suspended' ? 'Suspended' : member.role}
                  </Badge>
                  {company.myRole === 'owner' && member.role !== 'owner' && (
                    <Select
                      label="Change role"
                      value={member.role}
                      disabled={action.busy}
                      options={['recruiter', 'manager']}
                      onChange={(event) =>
                        action.run(
                          () =>
                            api('/companies/' + company._id + '/members/' + member.user._id, {
                              method: 'PATCH',
                              body: { role: event.target.value },
                            }),
                          resource.refresh,
                        )
                      }
                    />
                  )}
                  {member.role !== 'owner' &&
                    (company.myRole === 'owner' ||
                      (company.myRole === 'manager' && member.role === 'recruiter') ||
                      member.user?._id === user._id) && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setRemove(member)}
                      >
                        {member.user?._id === user._id ? 'Leave team' : 'Remove'}
                      </button>
                    )}
                </article>
              ))}
            </div>
            {canManage && (
              <>
                <div className="workspace-section-heading">
                  <h2>Pending invitations</h2>
                  <span className="muted">Valid for 7 days</span>
                </div>
                {invitations.length ? (
                  <div className="team-list">
                    {invitations.map((invitation) => (
                      <div className="panel team-member" key={invitation._id}>
                        <span className="feature-icon">
                          <Mail size={20} />
                        </span>
                        <div className="team-person">
                          <h3>{invitation.email}</h3>
                          <p>
                            {invitation.role} · expires {dateLabel(invitation.expiresAt)}
                          </p>
                        </div>
                        <button
                          className="btn btn-secondary btn-sm"
                          disabled={action.busy}
                          onClick={() =>
                            action.run(
                              () =>
                                api(
                                  '/companies/' + company._id + '/invitations/' + invitation._id,
                                  { method: 'DELETE' },
                                ),
                              resource.refresh,
                            )
                          }
                        >
                          <Trash2 size={15} />
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="panel quiet-empty">
                    No pending invitations. Your next teammate is an email away.
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Resource>
      {remove && (
        <ConfirmDialog
          title={remove.user?._id === user._id ? 'Leave this team?' : 'Remove this teammate?'}
          description="Company access will be removed. Existing jobs and applications will be retained for the company owner and managers."
          label="Remove team access"
          danger
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            const result = await api('/companies/' + company._id + '/members/' + remove.user._id, {
              method: 'DELETE',
            });
            notify(result.message);
            resource.refresh();
            onLeft();
          }}
        />
      )}
    </div>
  );
}
export function RecruiterVerification() {
  usePageTitle('Recruiter verification');
  const resource = useResource('/verification');
  return (
    <>
      <PageIntro eyebrow="TRUST STARTS WITH TRANSPARENCY" title="Let your credibility show.">
        Help candidates feel confident about the people behind your opportunities.
      </PageIntro>
      <Resource resource={resource}>
        {({ verification }) => (
          <VerificationForm
            key={verification.status}
            verification={verification}
            refresh={resource.refresh}
          />
        )}
      </Resource>
    </>
  );
}
function VerificationForm({ verification, refresh }) {
  const [form, setForm] = useState({
    website: verification.website || '',
    evidence: verification.evidence || '',
  });
  const action = useAction();
  const refreshUser = useAuth((state) => state.refresh);
  return (
    <div className="settings-grid">
      <section className="panel settings-card stack-form">
        <div className="verification-status">
          <span className="feature-icon">
            <ShieldCheck size={28} />
          </span>
          <div>
            <h2>Recruiter verification</h2>
            <Badge status={verification.status} />
          </div>
        </div>
        <p>
          {verification.status === 'verified'
            ? 'Your recruiter account has been reviewed by an administrator. Your new job posts can publish without waiting for individual review.'
            : verification.status === 'pending'
              ? 'Your request is with our review team. You can update the information below while you wait.'
              : 'Share your company website and explain your relationship to the company. An administrator will review your request.'}
        </p>
        {verification.adminNote && (
          <div className="notice">
            <strong>Review note</strong>
            <p>{verification.adminNote}</p>
          </div>
        )}
        {verification.status !== 'verified' && (
          <form
            className="stack-form"
            onSubmit={async (event) => {
              event.preventDefault();
              await action.run(
                () => api('/verification', { method: 'POST', body: form }),
                async () => {
                  refresh();
                  await refreshUser();
                },
              );
            }}
          >
            <FormError message={action.error} />
            <Input
              label="Company website"
              type="url"
              required
              maxLength={1000}
              placeholder="https://yourcompany.com"
              value={form.website}
              onChange={(event) => setForm({ ...form, website: event.target.value })}
            />
            <Textarea
              label="Your role & supporting information"
              required
              minLength={30}
              maxLength={2000}
              value={form.evidence}
              onChange={(event) => setForm({ ...form, evidence: event.target.value })}
              placeholder="Explain your role, who you hire for, and where an administrator can confirm your connection to the company."
              hint="30–2,000 characters. Do not include passwords, identity documents or confidential information."
            />
            <Button className="btn-primary" loading={action.busy} type="submit">
              {verification.status === 'pending'
                ? 'Update verification request'
                : 'Submit for review'}
            </Button>
          </form>
        )}
      </section>
      <aside className="panel security-tips">
        <ShieldCheck size={36} />
        <h3>What verification means.</h3>
        <p>
          Our administrators review your company information. A verified badge identifies a reviewed
          recruiter account.
        </p>
        <ul>
          <li>
            <Check size={17} />A visible trust signal on your profile.
          </li>
          <li>
            <Check size={17} />
            Direct publishing for your new jobs.
          </li>
          <li>
            <Check size={17} />
            Clear feedback if more information is needed.
          </li>
        </ul>
        <p className="muted">
          A badge is not a guarantee of every job or employer claim. Candidates can still report any
          concern.
        </p>
      </aside>
    </div>
  );
}
export function TeamInvitation() {
  usePageTitle('Team invitation');
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || '',
  );
  const [invitation, setInvitation] = useState(null);
  const user = useAuth((state) => state.user);
  const logout = useAuth((state) => state.logout);
  const action = useAction();
  const navigate = useNavigate();
  const from = '/team-invite#token=' + token;
  useEffect(() => {
    window.history.replaceState(null, '', window.location.pathname);
    const controller = new AbortController();
    api('/companies/invitations/preview', {
      method: 'POST',
      body: { token },
      signal: controller.signal,
    })
      .then(setInvitation)
      .catch((error) => {
        if (error.name !== 'AbortError') action.setError(error.message);
      });
    return () => controller.abort();
  }, [token]);
  return (
    <div className="container invitation-page">
      <section className="panel recovery-card">
        <span className="feature-icon">
          <Users size={28} />
        </span>
        <span className="eyebrow">BETTER TOGETHER</span>
        <h1>{invitation ? 'Join ' + invitation.company.name : 'Your team invitation.'}</h1>
        <FormError message={action.error} />
        {invitation && (
          <>
            <p>
              You’re invited to join as a <strong>{invitation.role}</strong>. Sign in using the
              email address that received this invitation.
            </p>
            <Badge status="pending">Expires {dateLabel(invitation.expiresAt)}</Badge>
            {user?.role === 'recruiter' ? (
              <Button
                className="btn-primary btn-block"
                loading={action.busy}
                onClick={() =>
                  action.run(
                    () => api('/companies/invitations/accept', { method: 'POST', body: { token } }),
                    (result) => navigate('/dashboard/team?company=' + result.company._id),
                  )
                }
              >
                Accept invitation
              </Button>
            ) : user ? (
              <Button
                className="btn-primary"
                loading={action.busy}
                onClick={() => action.run(logout, () => navigate('/login', { state: { from } }))}
              >
                Sign in with a recruiter account
              </Button>
            ) : (
              <div className="stack-form">
                <Link className="btn btn-primary" to="/login" state={{ from }}>
                  Sign in to join
                </Link>
                <Link className="btn btn-secondary" to="/register?role=recruiter" state={{ from }}>
                  Create a recruiter account
                </Link>
              </div>
            )}
          </>
        )}
        <Link className="text-link" to="/">
          Back to NextHire
        </Link>
      </section>
    </div>
  );
}
