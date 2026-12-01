import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, ExternalLink, Mail, MapPin, FileText } from 'lucide-react';
import { useResource, usePageTitle } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import { notify } from '../store/toast';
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
  const resource = useResource(`/jobs/${id}/applicants?page=${params.get('page') || 1}`);
  return (
    <>
      <Link className="breadcrumb" to="/dashboard/jobs">
        My job posts
      </Link>
      <PageIntro
        eyebrow="MEET THE POSSIBILITIES"
        title={resource.data?.job.title || 'Job applicants'}
      >
        {resource.data
          ? `${resource.data.pagination.total} ${resource.data.pagination.total === 1 ? 'application' : 'applications'} · ${resource.data.job.company}`
          : 'Applications for your opportunity.'}
      </PageIntro>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.refresh} />
      ) : resource.data?.applications.length ? (
        <>
          <div className="applicants-list">
            {resource.data.applications.map((application) => (
              <ApplicantCard
                key={application._id}
                application={application}
                onUpdated={resource.refresh}
              />
            ))}
          </div>
          <Pagination
            pagination={resource.data.pagination}
            onPage={(page) => setParams({ page })}
          />
        </>
      ) : (
        <EmptyState
          title="The right person is out there"
          description="Your job is ready for candidates. Applications will appear here as they arrive."
          icon={FileText}
          action={
            <Link className="btn btn-secondary" to={`/jobs/${id}`}>
              View job post
            </Link>
          }
        />
      )}
    </>
  );
}
function ApplicantCard({ application, onUpdated }) {
  const person = application.candidate;
  const [status, setStatus] = useState(
    ['submitted', 'withdrawn'].includes(application.status) ? 'reviewing' : application.status,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function update(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api(`/applications/${application._id}/status`, {
        method: 'PATCH',
        body: { status },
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
        <Avatar name={person?.name} />
        <div>
          <h2>{person?.name || 'Candidate'}</h2>
          <p>{person?.headline || 'Candidate on NextHire'}</p>
          <span>Applied {dateLabel(application.createdAt)}</span>
        </div>
        <StatusBadge status={application.status} />
      </div>
      <div className="applicant-contact">
        {person?.email && (
          <a href={`mailto:${person.email}`}>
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
        <a href={application.resumeUrl} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={15} />
          View resume
        </a>
      </div>
      {person?.skills.length > 0 && (
        <div className="skill-tags">
          {person.skills.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </div>
      )}
      <details className="cover-letter">
        <summary>Read introduction</summary>
        <p className="preserve-lines">{application.coverLetter}</p>
      </details>
      <FormError message={error} />
      {application.status !== 'withdrawn' ? (
        <form className="status-update" onSubmit={update}>
          <Select
            label="Application status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            options={[
              { value: 'reviewing', label: 'In review' },
              { value: 'shortlisted', label: 'Shortlisted' },
              { value: 'rejected', label: 'Not selected' },
              { value: 'hired', label: 'Hired' },
            ]}
          />
          <Button
            loading={busy}
            disabled={status === application.status}
            className="btn-primary btn-sm"
          >
            Update status
          </Button>
        </form>
      ) : (
        <div className="notice">The candidate has withdrawn. Status changes are disabled.</div>
      )}
    </article>
  );
}
