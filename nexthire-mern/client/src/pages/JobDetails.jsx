import { useState } from 'react';
import JobReport from '../components/JobReport';
import { Badge, CompanyLogo } from '../components/WorkspaceUI';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  MapPin,
  BriefcaseBusiness,
  Clock3,
  CalendarDays,
  Bookmark,
  GraduationCap,
  CircleCheck,
  Globe2,
  Banknote,
} from 'lucide-react';
import { useResource, usePageTitle } from '../lib/hooks';
import { api } from '../lib/api';
import { salary, dateLabel, timeAgo } from '../lib/format';
import { useAuth } from '../store/auth';
import { notify } from '../store/toast';
import {
  Avatar,
  Loading,
  ErrorState,
  Modal,
  Input,
  Textarea,
  FormError,
  Button,
  StatusBadge,
} from '../components/UI';

export default function JobDetails() {
  const { id } = useParams();
  const { data, loading, error, refresh } = useResource(`/jobs/${id}`);
  const user = useAuth((state) => state.user);
  const refreshUser = useAuth((state) => state.refresh);
  const my = useResource(user?.role === 'candidate' ? `/applications/job/${id}` : null);
  const [apply, setApply] = useState(false);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  usePageTitle(data?.job.title || 'Job details');
  if (loading)
    return (
      <div className="container page-shell">
        <Loading label="Finding your opportunity…" />
      </div>
    );
  if (error)
    return (
      <div className="container page-shell">
        <Link to="/jobs" className="breadcrumb">
          All jobs
        </Link>
        <ErrorState message={error} retry={refresh} />
      </div>
    );
  const job = data.job;
  const saved = user?.savedJobs?.includes(id);
  function startApply() {
    if (!user) navigate('/login', { state: { from: location.pathname } });
    else setApply(true);
  }
  async function toggleSave() {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setSaving(true);
    try {
      await api(`/jobs/${id}/save`, { method: saved ? 'DELETE' : 'POST' });
      await refreshUser();
      notify(saved ? 'Job unsaved.' : 'Job saved.');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="detail-page page-shell">
      <div className="container">
        <div className="breadcrumbs">
          <Link to="/jobs">All jobs</Link>
          <span>/</span>
          <span>{job.category}</span>
        </div>
        <div className="detail-heading">
          <CompanyLogo company={job.companyProfile || { name: job.company }} large />
          <div>
            <div className="detail-company">
              {job.companyProfile ? (
                <Link className="company-name-link" to={'/companies/' + job.companyProfile.slug}>
                  {job.company}
                </Link>
              ) : (
                job.company
              )}
              {job.recruiterVerified && <Badge status="verified">Verified recruiter</Badge>}
              {job.featured && <span className="pill">Featured opportunity</span>}
            </div>
            <h1>{job.title}</h1>
            <div className="detail-meta">
              <span>
                <MapPin size={17} />
                {job.location}
              </span>
              <span>
                <BriefcaseBusiness size={17} />
                {job.type}
              </span>
              <span>
                <Globe2 size={17} />
                {job.workMode}
              </span>
              <span>
                <Clock3 size={17} />
                {timeAgo(job.createdAt)}
              </span>
            </div>
          </div>
        </div>
        <div className="detail-layout">
          <div className="detail-content">
            <article className="panel job-description">
              <h2>About this opportunity</h2>
              <p className="preserve-lines">{job.description}</p>
              <h2>What you’ll do</h2>
              <ul className="detail-list">
                {job.responsibilities.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
              <h2>What you’ll bring</h2>
              <ul className="detail-list">
                {job.requirements.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
              {job.benefits.length > 0 && (
                <>
                  <h2>A few good things</h2>
                  <div className="benefit-grid">
                    {job.benefits.map((item, index) => (
                      <div key={index}>
                        <CircleCheck size={18} />
                        {item}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {job.skills.length > 0 && (
                <>
                  <h2>Skills that matter</h2>
                  <div className="skill-tags">
                    {job.skills.map((skill, index) => (
                      <span key={index}>{skill}</span>
                    ))}
                  </div>
                </>
              )}
            </article>
            <div className="job-note">
              <ShieldIcon />
              <p>
                Protect your next chapter. A legitimate employer should never ask you to pay to
                apply for a role.
              </p>
            </div>
            <JobReport job={job} />
          </div>
          <aside className="detail-aside">
            <div className="panel apply-panel">
              <span className="eyebrow">YOUR NEXT MOVE</span>
              <strong className="detail-salary">{salary(job)}</strong>
              <span className="muted">Salary range · {job.currency}</span>
              <hr />
              <div className="job-fact">
                <GraduationCap size={20} />
                <div>
                  <span>Experience</span>
                  <strong>{job.experience}</strong>
                </div>
              </div>
              <div className="job-fact">
                <BriefcaseBusiness size={20} />
                <div>
                  <span>Employment</span>
                  <strong>
                    {job.type} · {job.workMode}
                  </strong>
                </div>
              </div>
              <div className="job-fact">
                <CalendarDays size={20} />
                <div>
                  <span>Apply by</span>
                  <strong>{dateLabel(job.deadline)}</strong>
                </div>
              </div>
              {!job.isOpen ? (
                <div className="notice">Applications for this role are closed.</div>
              ) : ['recruiter', 'admin'].includes(user?.role) ? (
                <div className="notice">
                  Applications are available to candidate accounts.
                  {user._id === job.recruiter && (
                    <Link to={`/dashboard/jobs/${id}/edit`} className="text-link">
                      Edit your job post
                    </Link>
                  )}
                </div>
              ) : my.error ? (
                <div className="notice">
                  <p>{my.error}</p>
                  <button className="text-link" onClick={my.refresh}>
                    Retry application check
                  </button>
                </div>
              ) : my.data?.application ? (
                <div className="application-notice">
                  <CircleCheck size={22} />
                  <strong>You’ve applied to this role</strong>
                  <StatusBadge status={my.data.application.status} />
                  <Link to="/dashboard/applications" className="text-link">
                    Track your application
                  </Link>
                </div>
              ) : (
                <Button className="btn-primary btn-block" loading={my.loading} onClick={startApply}>
                  {user ? 'Apply for this role' : 'Log in to apply'}
                </Button>
              )}
              {(!user || user.role === 'candidate') && (
                <Button
                  className={`btn-secondary btn-block ${saved ? 'saved-detail' : ''}`}
                  loading={saving}
                  onClick={toggleSave}
                  disabled={!saved && !job.isOpen}
                >
                  <Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />
                  {saved ? 'Saved to your jobs' : 'Save for later'}
                </Button>
              )}
              <span className="application-privacy">
                Your application is shared only with this recruiter.
              </span>
            </div>
            <div className="aside-community">
              <UsersIcon />
              <h3>More than a job board.</h3>
              <p>Meet people who share your interests and your ambition.</p>
              <Link to="/people" className="text-link">
                Explore the community
              </Link>
            </div>
          </aside>
        </div>
      </div>
      {apply && (
        <ApplyModal
          job={job}
          user={user}
          onClose={() => setApply(false)}
          onSuccess={() => {
            setApply(false);
            my.refresh();
          }}
        />
      )}
    </div>
  );
}
function ShieldIcon() {
  return <CircleCheck size={21} />;
}
function UsersIcon() {
  return (
    <span className="aside-asterisk" aria-hidden="true">
      ✳
    </span>
  );
}
function ApplyModal({ job, user, onClose, onSuccess }) {
  const [resumeUrl, setResumeUrl] = useState(user.resumeUrl || '');
  const [source, setSource] = useState(user.resumeFile?.fileId ? 'file' : 'link');
  const [coverLetter, setCoverLetter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/applications/' + job._id, {
        method: 'POST',
        body: {
          coverLetter,
          ...(source === 'file' ? { resumeFileId: user.resumeFile.fileId } : { resumeUrl }),
        },
      });
      notify(result.message);
      onSuccess();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Make your introduction" onClose={onClose} busy={busy}>
      <p className="muted">
        Applying for <strong>{job.title}</strong> at {job.company} as {user.name}.
      </p>
      <form className="stack-form" onSubmit={submit}>
        <FormError message={error} />
        {user.resumeFile?.fileId && (
          <fieldset className="resume-source-choice">
            <legend>Choose your CV</legend>
            <label>
              <input
                type="radio"
                name="resumeSource"
                checked={source === 'file'}
                onChange={() => setSource('file')}
              />
              <span>
                <strong>Use uploaded CV</strong>
                <small>{user.resumeFile.name} · Private PDF</small>
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="resumeSource"
                checked={source === 'link'}
                onChange={() => setSource('link')}
              />
              <span>Use a different HTTPS resume link</span>
            </label>
          </fieldset>
        )}
        {source === 'link' && (
          <Input
            label="Resume link"
            type="url"
            required
            maxLength={1000}
            value={resumeUrl}
            onChange={(event) => setResumeUrl(event.target.value)}
            placeholder="https://your-public-resume-link"
            hint="Use an accessible HTTPS link. You can also upload a private PDF from My profile."
          />
        )}
        {source === 'file' && (
          <div className="notice">
            This application keeps the CV you submit now, even if you replace your profile CV later.
          </div>
        )}
        <Textarea
          label="A note to the hiring team"
          required
          minLength={80}
          maxLength={5000}
          value={coverLetter}
          onChange={(event) => setCoverLetter(event.target.value)}
          placeholder="Tell them what interests you about this role and what you would bring to the team."
          hint={coverLetter.length + '/5000 characters · at least 80 characters'}
        />
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <Button className="btn-primary" type="submit" loading={busy}>
            Submit application
          </Button>
        </div>
      </form>
    </Modal>
  );
}
