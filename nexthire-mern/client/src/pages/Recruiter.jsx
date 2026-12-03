import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, ExternalLink, Mail, MapPin, FileText } from 'lucide-react';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { api, avatarUrl } from '../lib/api';
import { Search, SlidersHorizontal } from 'lucide-react';
import { ApplicantProfile } from './PersonProfile';
import ApplicationTimeline, { ResumeLink } from '../components/ApplicationTimeline';
import { notify } from '../store/toast';
import HiringTools from '../components/HiringTools';
import { ConversationButton } from './Messages';
import { dateLabel } from '../lib/format';
import {
  PageIntro,
  Input,
  Select,
  Textarea,
  FormError,
  Button,
  Loading,
  ErrorState,
  EmptyState,
  Pagination,
  Avatar,
  StatusBadge,
} from '../components/UI';

const blankJob = {
  title: '',
  company: '',
  location: '',
  category: 'Engineering',
  type: 'Full-time',
  workMode: 'On-site',
  experience: 'Entry level',
  salaryMin: '',
  salaryMax: '',
  currency: 'BDT',
  salaryPeriod: 'month',
  description: '',
  responsibilities: '',
  requirements: '',
  benefits: '',
  skills: '',
  deadline: '',
  status: 'open',
};
export function JobEditor() {
  const { id } = useParams();
  const edit = Boolean(id);
  usePageTitle(edit ? 'Edit job post' : 'Post a new job');
  const resource = useResource(edit ? `/jobs/${id}` : null);
  const user = useAuth((state) => state.user);
  if (edit && resource.loading) return <Loading />;
  if (resource.error) return <ErrorState message={resource.error} retry={resource.refresh} />;
  if (edit && !resource.data?.job.canManage)
    return (
      <EmptyState
        title="This job belongs to another recruiter"
        description="You can manage your own job posts from your dashboard."
        action={
          <Link className="btn btn-primary" to="/dashboard/jobs">
            Go to my posts
          </Link>
        }
      />
    );
  return <EditorForm key={id || 'new'} job={resource.data?.job} user={user} />;
}
function EditorForm({ job, user }) {
  const navigate = useNavigate();
  const companies = useResource('/companies/mine');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(
    job
      ? {
          ...job,
          responsibilities: job.responsibilities.join('\n'),
          requirements: job.requirements.join('\n'),
          benefits: job.benefits.join('\n'),
          skills: job.skills.join(', '),
          deadline: job.deadline.slice(0, 10),
        }
      : { ...blankJob, company: user.company },
  );
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const shared = (name) => ({ name, value: form[name], onChange: change });
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const lines = (value) =>
      value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
    const body = {
      ...form,
      companyId: form.companyId || companies.data?.companies[0]?._id,
      company:
        companies.data?.companies.find(
          (company) => company._id === (form.companyId || companies.data?.companies[0]?._id),
        )?.name || form.company,
      salaryMin: Number(form.salaryMin),
      salaryMax: Number(form.salaryMax),
      responsibilities: lines(form.responsibilities),
      requirements: lines(form.requirements),
      benefits: lines(form.benefits),
      skills: [
        ...new Set(
          form.skills
            .split(',')
            .map((skill) => skill.trim())
            .filter(Boolean),
        ),
      ],
    };
    try {
      const result = await api(job ? `/jobs/${job._id}` : '/jobs', {
        method: job ? 'PUT' : 'POST',
        body,
      });
      notify(result.message);
      navigate('/dashboard/jobs');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="breadcrumb" to="/dashboard/jobs">
        My job posts
      </Link>
      <PageIntro
        eyebrow="OPEN A NEW DOOR"
        title={job ? 'Make it even better.' : 'Your next great hire starts here.'}
      >
        A clear, thoughtful job post helps the right people find you.
      </PageIntro>
      <form className="panel editor-form stack-form" onSubmit={submit}>
        <FormError message={error} />
        <div className="form-section-title">
          <h2>Start with the essentials</h2>
          <p>Make the opportunity easy to understand.</p>
        </div>
        {companies.data && (
          <Select
            label="Company workspace"
            disabled={Boolean(job)}
            value={form.companyId || companies.data.companies[0]?._id || ''}
            options={companies.data.companies.map((company) => ({
              value: company._id,
              label: company.name,
            }))}
            onChange={(event) => {
              const company = companies.data.companies.find(
                (item) => item._id === event.target.value,
              );
              setForm({ ...form, companyId: company._id, company: company.name });
            }}
          />
        )}
        {!job && user.recruiterVerification?.status !== 'verified' && (
          <div className="notice">
            Your job will be reviewed before it appears publicly.{' '}
            <Link className="text-link" to="/dashboard/verification">
              Get your recruiter account verified
            </Link>{' '}
            to publish future posts directly.
          </div>
        )}
        <div className="form-grid">
          <Input
            label="Job title"
            required
            minLength={4}
            maxLength={120}
            placeholder="e.g. Frontend Developer"
            {...shared('title')}
          />
          <Input
            label="Company name"
            readOnly
            required
            minLength={2}
            maxLength={100}
            {...shared('company')}
          />
          <Input
            label="Location"
            required
            minLength={2}
            maxLength={100}
            placeholder="Dhaka, Bangladesh / Remote"
            {...shared('location')}
          />
          <Select
            label="Category"
            options={[
              'Engineering',
              'Design',
              'Marketing',
              'Business',
              'Data & Analytics',
              'Customer Success',
            ]}
            {...shared('category')}
          />
          <Select
            label="Employment type"
            options={['Full-time', 'Part-time', 'Contract', 'Internship']}
            {...shared('type')}
          />
          <Select
            label="Work arrangement"
            options={['On-site', 'Hybrid', 'Remote']}
            {...shared('workMode')}
          />
          <Select
            label="Experience level"
            options={['Entry level', 'Mid level', 'Senior level']}
            {...shared('experience')}
          />
          <Input
            label="Application deadline (UTC date)"
            type="date"
            min={new Date().toISOString().slice(0, 10)}
            required
            {...shared('deadline')}
          />
        </div>
        <div className="form-section-title">
          <h2>Be clear about compensation</h2>
          <p>A transparent range helps everyone make better decisions.</p>
        </div>
        <div className="form-grid">
          <Input
            label="Minimum salary"
            type="number"
            min={0}
            max={100000000}
            step={1}
            required
            {...shared('salaryMin')}
          />
          <Input
            label="Maximum salary"
            type="number"
            min={Number(form.salaryMin) || 0}
            max={100000000}
            step={1}
            required
            {...shared('salaryMax')}
          />
          <Select label="Currency" options={['BDT', 'USD', 'EUR', 'GBP']} {...shared('currency')} />
          <Select
            label="Salary period"
            options={[
              { value: 'month', label: 'Per month' },
              { value: 'year', label: 'Per year' },
            ]}
            {...shared('salaryPeriod')}
          />
        </div>
        <div className="form-section-title">
          <h2>Tell the story</h2>
          <p>What makes this role and your team worth joining?</p>
        </div>
        <Textarea
          label="About the opportunity"
          required
          minLength={80}
          maxLength={12000}
          placeholder="Introduce the role, the team, and the difference this person will make…"
          {...shared('description')}
          hint="80–12,000 characters. Plain text is supported."
        />
        <Textarea
          label="Responsibilities"
          required
          maxLength={10000}
          placeholder="One responsibility per line"
          {...shared('responsibilities')}
          hint="One item per line. 1–20 items, 5–500 characters each."
        />
        <Textarea
          label="Requirements"
          required
          maxLength={10000}
          placeholder="One requirement per line"
          {...shared('requirements')}
          hint="One item per line. 1–20 items, 5–500 characters each."
        />
        <Textarea
          label="Benefits (optional)"
          maxLength={3000}
          placeholder="One benefit per line"
          {...shared('benefits')}
          hint="Up to 15 items, 2–200 characters each."
        />
        <Input
          label="Skills"
          maxLength={600}
          placeholder="React, JavaScript, Problem solving"
          {...shared('skills')}
          hint="Comma-separated. Up to 15 skills, 40 characters each."
        />
        {job && (
          <Select
            label="Job status"
            options={[
              { value: 'open', label: 'Open for applications' },
              { value: 'closed', label: 'Closed for applications' },
            ]}
            {...shared('status')}
          />
        )}
        <div className="form-footer">
          <Link
            className={`btn btn-secondary ${busy ? 'is-disabled' : ''}`}
            to="/dashboard/jobs"
            onClick={(event) => busy && event.preventDefault()}
          >
            Cancel
          </Link>
          <Button className="btn-primary" loading={busy} type="submit">
            {job ? 'Save changes' : 'Publish job'}
          </Button>
        </div>
      </form>
    </>
  );
}
export function Applicants() {
  usePageTitle('Job applicants');
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [skills, setSkills] = useState(params.get('skills') || '');
  const [profileId, setProfileId] = useState(null);
  const resource = useResource('/jobs/' + id + '/applicants?' + params.toString());
  useSafePage(resource.data?.pagination, setParams);
  useEffect(() => {
    setQ(params.get('q') || '');
    setSkills(params.get('skills') || '');
  }, [params]);
  function filter(key, value) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    next.delete('page');
    setParams(next);
  }
  function search(event) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    q.trim() ? next.set('q', q.trim()) : next.delete('q');
    skills.trim() ? next.set('skills', skills.trim()) : next.delete('skills');
    next.delete('page');
    setParams(next);
  }
  function reset() {
    setQ('');
    setSkills('');
    setParams({});
  }
  const labels = {
    submitted: 'Submitted',
    reviewing: 'In review',
    shortlisted: 'Shortlisted',
    rejected: 'Not selected',
    hired: 'Hired',
    withdrawn: 'Withdrawn',
  };
  return (
    <>
      <Link className="breadcrumb" to="/dashboard/jobs">
        My job posts
      </Link>
      <PageIntro
        eyebrow="MEET THE POSSIBILITIES"
        title={resource.data?.job.title || 'Job applicants'}
        action={
          <Link className="btn btn-secondary btn-sm" to={'/dashboard/jobs/' + id + '/board'}>
            Open hiring board
          </Link>
        }
      >
        {resource.data
          ? resource.data.pagination.total +
            ' matching of ' +
            resource.data.allTotal +
            ' applications · ' +
            resource.data.job.company
          : 'Applications for your opportunity.'}
      </PageIntro>
      {resource.data && (
        <div className="applicant-stage-counts" aria-label="Application stage counts">
          {['submitted', 'reviewing', 'shortlisted', 'hired'].map((stage) => (
            <button
              className={params.get('status') === stage ? 'active' : ''}
              key={stage}
              onClick={() => filter('status', params.get('status') === stage ? '' : stage)}
            >
              <span>{labels[stage]}</span>
              <strong>{resource.data.statusCounts?.[stage] || 0}</strong>
            </button>
          ))}
        </div>
      )}
      <form className="panel applicant-search-panel" onSubmit={search}>
        <div className="applicant-search-heading">
          <SlidersHorizontal size={18} />
          <strong>Find the right people.</strong>
          <button type="button" className="text-link" onClick={reset}>
            Clear filters
          </button>
        </div>
        <div className="applicant-filter-grid">
          <Input
            label="Search applicants"
            maxLength={100}
            placeholder="Name, headline or email"
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
          <Input
            label="Skills"
            maxLength={220}
            placeholder="React, JavaScript"
            value={skills}
            onChange={(event) => setSkills(event.target.value)}
            hint="Comma-separated. All skills must match; up to five."
          />
          <Select
            label="Application status"
            value={params.get('status') || ''}
            onChange={(event) => filter('status', event.target.value)}
            options={[
              { value: '', label: 'Every stage' },
              ...Object.entries(labels).map(([value, label]) => ({ value, label })),
            ]}
          />
          <Select
            label="Sort applications"
            value={params.get('sort') || 'newest'}
            onChange={(event) => filter('sort', event.target.value)}
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'oldest', label: 'Oldest first' },
            ]}
          />
        </div>
        <Button className="btn-primary btn-sm" type="submit">
          <Search size={16} />
          Search applicants
        </Button>
      </form>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.refresh} />
      ) : resource.data?.applications.length ? (
        <>
          <div className="applicants-list">
            {resource.data.applications.map((application) => (
              <ApplicantCard
                key={application._id + application.status}
                application={application}
                onUpdated={resource.refresh}
                onProfile={() => setProfileId(application._id)}
              />
            ))}
          </div>
          <Pagination
            pagination={resource.data.pagination}
            onPage={(page) => {
              const next = new URLSearchParams(params);
              next.set('page', page);
              setParams(next);
            }}
          />
        </>
      ) : (
        <EmptyState
          title={
            resource.data?.allTotal
              ? 'No applicants match these filters.'
              : 'Your next teammate is out there.'
          }
          description={
            resource.data?.allTotal
              ? 'Broaden the search or clear a filter to see more people.'
              : 'Applications will appear here as candidates apply.'
          }
          icon={FileText}
          action={
            resource.data?.allTotal ? (
              <button className="btn btn-secondary" onClick={reset}>
                Clear filters
              </button>
            ) : (
              <Link className="btn btn-secondary" to={'/jobs/' + id}>
                View job post
              </Link>
            )
          }
        />
      )}
      {profileId && (
        <ApplicantProfile applicationId={profileId} onClose={() => setProfileId(null)} />
      )}
    </>
  );
}
function ApplicantCard({ application, onUpdated, onProfile }) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const person = application.candidate;
  const allowed = application.allowedStatuses || [];
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const labels = {
    reviewing: 'Move to review',
    shortlisted: 'Shortlist candidate',
    rejected: 'Not selected',
    hired: 'Mark as hired',
  };
  async function update(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/applications/' + application._id + '/status', {
        method: 'PATCH',
        body: { status, note },
      });
      notify(result.message);
      onUpdated();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="panel applicant-card">
      <div className="applicant-top">
        <Avatar name={person?.name} src={avatarUrl(person)} />
        <div>
          <h2>{person?.name || 'Candidate'}</h2>
          <p>{person?.headline || 'Candidate on NextHire'}</p>
          <span>Applied {dateLabel(application.createdAt)}</span>
        </div>
        <StatusBadge status={application.status} />
      </div>
      <div className="applicant-contact">
        {person?.email && (
          <a href={'mailto:' + person.email}>
            <Mail size={15} />
            {person.email}
          </a>
        )}
        {person?.location && (
          <span>
            <MapPin size={15} />
            {person.location}
          </span>
        )}
        <ResumeLink application={application} className="text-link" />
      </div>
      {person?.skills?.length > 0 && (
        <div className="skill-tags">
          {person.skills.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </div>
      )}
      <div className="applicant-review-links">
        <button className="btn btn-secondary btn-sm" onClick={onProfile}>
          View full candidate profile
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => setToolsOpen(true)}>
          Private notes & interview
        </button>
        <ConversationButton applicationId={application._id} />
        {toolsOpen && <HiringTools application={application} onClose={() => setToolsOpen(false)} />}
      </div>
      <details className="cover-letter">
        <summary>Read introduction</summary>
        <p className="preserve-lines">{application.coverLetter}</p>
      </details>
      <details className="application-history-details">
        <summary>View status timeline</summary>
        <ApplicationTimeline application={application} />
      </details>
      <FormError message={error} />
      {allowed.length ? (
        <form className="applicant-status-form" onSubmit={update}>
          <div className="status-update">
            <Select
              label="Next application stage"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              options={[
                { value: '', label: 'Choose the next stage' },
                ...allowed.map((value) => ({ value, label: labels[value] || value })),
              ]}
            />
            <Button loading={busy} disabled={!status} className="btn-primary btn-sm" type="submit">
              Update stage
            </Button>
          </div>
          <Textarea
            label="Message to candidate (optional)"
            value={note}
            maxLength={1000}
            onChange={(event) => setNote(event.target.value)}
            hint="This message appears in the candidate’s application timeline."
          />
        </form>
      ) : (
        <div className="notice">
          This application is complete. Further status changes are disabled.
        </div>
      )}
    </article>
  );
}
