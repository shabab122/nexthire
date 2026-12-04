import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Building2, ShieldCheck, LockKeyhole } from 'lucide-react';
import { Badge } from '../components/WorkspaceUI';
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  UserRound,
  BriefcaseBusiness,
  FileText,
  Bookmark,
  Users,
  Plus,
  CheckCheck,
  Clock3,
  Pencil,
  Trash2,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../store/auth';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import { api, avatarUrl } from '../lib/api';
import ApplicationTimeline, { ResumeLink } from '../components/ApplicationTimeline';
import { Bell, GraduationCap, CalendarDays, MessageCircle, BellRing, Compass } from 'lucide-react';
import { ConversationButton } from './Messages';
import { BarChart3, CreditCard, FileBadge, MailCheck } from 'lucide-react';
import { dateLabel, jobIsOpen } from '../lib/format';
import { notify } from '../store/toast';
import {
  Avatar,
  Loading,
  ErrorState,
  EmptyState,
  PageIntro,
  StatCard,
  StatusBadge,
  Pagination,
  ConfirmDialog,
  Modal,
} from '../components/UI';
import JobCard from '../components/JobCard';

export function DashboardLayout() {
  const user = useAuth((state) => state.user);
  const candidate = user.role === 'candidate';
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  return (
    <div className="dashboard-background">
      <div className="container dashboard-shell">
        <aside className="dashboard-sidebar">
          <div className="sidebar-profile">
            <Avatar name={user.name} src={avatarUrl(user)} large />
            <h2>{user.name}</h2>
            <span className="role-pill">{candidate ? 'Candidate' : 'Recruiter'}</span>
          </div>
          <nav aria-label="Dashboard navigation">
            <NavLink to="/dashboard" end>
              <LayoutDashboard size={19} />
              Overview
            </NavLink>
            {candidate ? (
              <>
                <NavLink to="/dashboard/applications">
                  <FileText size={19} />
                  My applications
                </NavLink>
                <NavLink to="/dashboard/saved">
                  <Bookmark size={19} />
                  Saved jobs
                </NavLink>
              </>
            ) : (
              <NavLink to="/dashboard/jobs" end>
                <BriefcaseBusiness size={19} />
                My job posts
              </NavLink>
            )}
            {candidate && (
              <NavLink to="/dashboard/career">
                <GraduationCap size={19} />
                Career details
              </NavLink>
            )}
            {candidate && (
              <>
                <NavLink to="/dashboard/cv">
                  <FileBadge size={19} />
                  CV builder & feedback
                </NavLink>
                <NavLink to="/dashboard/recommendations">
                  <Compass size={19} />
                  For you
                </NavLink>
                <NavLink to="/dashboard/searches">
                  <BellRing size={19} />
                  Saved searches & alerts
                </NavLink>
              </>
            )}
            <NavLink to="/dashboard/interviews">
              <CalendarDays size={19} />
              Interviews
            </NavLink>
            <NavLink to="/dashboard/messages">
              <MessageCircle size={19} />
              Messages
            </NavLink>
            <NavLink to="/dashboard/notifications">
              <Bell size={19} />
              Notifications
            </NavLink>
            <NavLink to="/dashboard/connections">
              <Users size={19} />
              Connections
            </NavLink>
            {!candidate && (
              <>
                <NavLink to="/dashboard/reports">
                  <BarChart3 size={19} />
                  Analytics & reports
                </NavLink>
                <NavLink to="/dashboard/billing">
                  <CreditCard size={19} />
                  Company billing
                </NavLink>
                <NavLink to="/dashboard/company">
                  <Building2 size={19} />
                  Company profile
                </NavLink>
                <NavLink to="/dashboard/team">
                  <Users size={19} />
                  Hiring team
                </NavLink>
                <NavLink to="/dashboard/verification">
                  <ShieldCheck size={19} />
                  Get verified
                </NavLink>
              </>
            )}
            <NavLink to="/dashboard/email">
              <MailCheck size={19} />
              Email verification
            </NavLink>
            <NavLink to="/dashboard/security">
              <LockKeyhole size={19} />
              Account security
            </NavLink>
            <NavLink to="/dashboard/profile">
              <UserRound size={19} />
              My profile
            </NavLink>
          </nav>
          <div className="dashboard-sidebar-bottom">
            <span aria-hidden="true">✳</span>
            <h3>{candidate ? 'Your next chapter awaits.' : 'Your next great hire awaits.'}</h3>
            <Link
              className="btn btn-primary btn-block btn-sm"
              to={candidate ? '/jobs' : '/dashboard/jobs/new'}
            >
              {candidate ? 'Explore jobs' : 'Post a new job'}
            </Link>
          </div>
        </aside>
        <div className="dashboard-main">
          {user.emailVerificationVersion >= 1 && !user.emailVerifiedAt && (
            <div className="notice verification-banner">
              <span>Confirm your email to receive activity emails.</span>
              <Link className="text-link" to="/dashboard/email">
                Verify email
              </Link>
            </div>
          )}
          <Outlet />
        </div>
      </div>
    </div>
  );
}
export function Overview() {
  usePageTitle('Dashboard');
  const user = useAuth((state) => state.user);
  const candidate = user.role === 'candidate';
  const summary = useResource('/dashboard/summary');
  const recent = useResource(
    candidate ? '/dashboard/applications?limit=4' : '/dashboard/jobs?limit=4',
  );
  const stats = summary.data?.stats;
  const cards = candidate
    ? [
        ['Applications sent', stats?.totalApplications, FileText],
        ['In progress', stats?.activeApplications, Clock3],
        ['Shortlisted', stats?.shortlisted, CheckCheck],
        ['Saved jobs', stats?.savedCount, Bookmark],
      ]
    : [
        ['Job posts', stats?.totalJobs, BriefcaseBusiness],
        ['Open roles', stats?.openJobs, Clock3],
        ['Applications', stats?.totalApplications, FileText],
        ['Shortlisted', stats?.shortlisted, CheckCheck],
      ];
  const complete = [
    user.name,
    user.headline,
    user.location,
    user.bio,
    user.skills?.length,
    candidate ? user.resumeUrl || user.resumeFile?.fileId : user.company,
  ].filter(Boolean).length;
  return (
    <>
      <PageIntro
        eyebrow="YOUR CAREER, IN MOTION"
        title={`Hello, ${user.name.split(' ')[0]}.`}
        action={
          <Link className="btn btn-primary" to={candidate ? '/jobs' : '/dashboard/jobs/new'}>
            {!candidate && <Plus size={18} />}
            {candidate ? 'Find your next role' : 'Post a job'}
          </Link>
        }
      >
        {candidate
          ? 'Here’s how your next chapter is taking shape.'
          : 'Here’s what’s happening with your hiring.'}
      </PageIntro>
      {summary.error ? (
        <ErrorState message={summary.error} retry={summary.refresh} />
      ) : (
        <div className="stats-grid">
          {cards.map(([label, value, icon]) => (
            <StatCard key={label} label={label} value={value} icon={icon} />
          ))}
        </div>
      )}
      <div className="profile-progress panel">
        <span className="progress-flower" aria-hidden="true">
          ✳
        </span>
        <div>
          <h3>Let your profile tell your story.</h3>
          <p>
            {complete === 6
              ? 'Looking good. Keep your experience and skills up to date.'
              : 'A complete profile helps you make a better first impression.'}
          </p>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Profile completion"
            aria-valuenow={Math.round((complete / 6) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${(complete / 6) * 100}%` }} />
          </div>
          <small>{Math.round((complete / 6) * 100)}% complete</small>
        </div>
        <Link className="btn btn-secondary btn-sm" to="/dashboard/profile">
          Edit profile
        </Link>
      </div>
      <div className="section-heading compact-heading">
        <div>
          <h2>{candidate ? 'Recent applications' : 'Your latest job posts'}</h2>
          <p>
            {candidate
              ? 'Every application is a step forward.'
              : 'A quick look at your newest opportunities.'}
          </p>
        </div>
        <Link className="text-link" to={candidate ? '/dashboard/applications' : '/dashboard/jobs'}>
          View all
        </Link>
      </div>
      {recent.loading ? (
        <Loading />
      ) : recent.error ? (
        <ErrorState message={recent.error} retry={recent.refresh} />
      ) : candidate ? (
        <ApplicationRows applications={recent.data?.applications || []} compact />
      ) : (
        <RecruiterJobRows jobs={recent.data?.jobs || []} compact />
      )}
    </>
  );
}
export function Applications() {
  usePageTitle('My applications');
  const [params, setParams] = useSearchParams();
  const page = params.get('page') || '1';
  const resource = useResource(`/dashboard/applications?page=${page}`);
  useSafePage(resource.data?.pagination, setParams);
  const [withdraw, setWithdraw] = useState(null);
  const [details, setDetails] = useState(null);
  return (
    <>
      <PageIntro eyebrow="ONE STEP CLOSER" title="My applications">
        Your opportunities, all in one place. Keep an eye on what’s next.
      </PageIntro>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.refresh} />
      ) : (
        <>
          <ApplicationRows
            applications={resource.data?.applications || []}
            onWithdraw={setWithdraw}
            onDetails={setDetails}
          />
          <Pagination
            pagination={resource.data?.pagination}
            onPage={(value) => setParams({ page: value })}
          />
        </>
      )}
      {withdraw && (
        <ConfirmDialog
          title="Withdraw this application?"
          description="The recruiter will see that you’ve withdrawn. You cannot apply to this same job again with this account."
          label="Withdraw application"
          danger
          onClose={() => setWithdraw(null)}
          onConfirm={async () => {
            const data = await api(`/applications/${withdraw._id}/withdraw`, { method: 'PATCH' });
            notify(data.message);
            resource.refresh();
          }}
        />
      )}
      {details && (
        <Modal title="Your application" onClose={() => setDetails(null)}>
          <p className="muted">
            {details.job?.title} · {details.job?.company}
          </p>
          <StatusBadge status={details.status} />
          <h3 className="modal-subheading">Your introduction</h3>
          <p className="preserve-lines">{details.coverLetter}</p>
          <ResumeLink application={details} />
          <ApplicationTimeline application={details} />
          <div className="activity-actions">
            <ConversationButton applicationId={details._id} />
            <Link className="btn btn-secondary btn-sm" to="/dashboard/interviews">
              My interviews
            </Link>
          </div>
        </Modal>
      )}
    </>
  );
}
export function ApplicationRows({ applications, compact = false, onWithdraw, onDetails }) {
  if (!applications.length)
    return (
      <EmptyState
        title="Your story is just getting started"
        description="Find a role that catches your eye and send your first application."
        action={
          <Link to="/jobs" className="btn btn-primary">
            Explore opportunities
          </Link>
        }
        icon={FileText}
      />
    );
  return (
    <div className="application-list">
      {applications.map((application) => (
        <article className="application-row panel" key={application._id}>
          <Avatar name={application.job?.company || 'Company'} company />
          <div className="application-info">
            <h3>
              {application.job?.status !== 'deleted' ? (
                <Link to={`/jobs/${application.job?._id}`}>
                  {application.job?.title || 'Unavailable role'}
                </Link>
              ) : (
                application.job?.title || 'Removed role'
              )}
            </h3>
            <p>
              {application.job?.company || 'Company'}
              <span>·</span>Applied {dateLabel(application.createdAt)}
            </p>
            {application.job?.status === 'deleted' && (
              <small>This job has been removed. Your application history is retained.</small>
            )}
          </div>
          <div className="application-actions">
            <StatusBadge status={application.status} />
            {!compact && (
              <div className="row-actions">
                <button className="text-link" onClick={() => onDetails(application)}>
                  View application
                </button>
                {['submitted', 'reviewing', 'shortlisted'].includes(application.status) && (
                  <button className="text-link danger-text" onClick={() => onWithdraw(application)}>
                    Withdraw
                  </button>
                )}
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
export function SavedJobs() {
  usePageTitle('Saved jobs');
  const [params, setParams] = useSearchParams();
  const page = params.get('page') || '1';
  const resource = useResource(`/dashboard/saved?page=${page}`);
  useSafePage(resource.data?.pagination, setParams);
  return (
    <>
      <PageIntro eyebrow="KEEP THE GOOD ONES CLOSE" title="Saved opportunities">
        A little collection of what could come next.
      </PageIntro>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.refresh} />
      ) : resource.data?.jobs.length ? (
        <>
          <div className="job-grid dashboard-job-grid">
            {resource.data.jobs.map((job) => (
              <JobCard key={job._id} job={job} onSavedChange={resource.refresh} />
            ))}
          </div>
          <Pagination
            pagination={resource.data.pagination}
            onPage={(value) => setParams({ page: value })}
          />
        </>
      ) : (
        <EmptyState
          title="Keep an opportunity for later"
          description="Tap the bookmark on a job you like. It will be waiting here when you’re ready."
          action={
            <Link to="/jobs" className="btn btn-primary">
              Discover jobs
            </Link>
          }
          icon={Bookmark}
        />
      )}
    </>
  );
}
export function RecruiterJobs() {
  usePageTitle('My job posts');
  const [params, setParams] = useSearchParams();
  const resource = useResource(`/dashboard/jobs?page=${params.get('page') || 1}`);
  const [deleting, setDeleting] = useState(null);
  useSafePage(resource.data?.pagination, setParams);
  return (
    <>
      <PageIntro
        eyebrow="BUILD YOUR NEXT GREAT TEAM"
        title="My job posts"
        action={
          <Link to="/dashboard/jobs/new" className="btn btn-primary">
            <Plus size={18} />
            Post a new job
          </Link>
        }
      >
        Create opportunities. Find your people.
      </PageIntro>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.refresh} />
      ) : (
        <>
          <RecruiterJobRows jobs={resource.data?.jobs || []} onDelete={setDeleting} />
          <Pagination
            pagination={resource.data?.pagination}
            onPage={(page) => setParams({ page })}
          />
        </>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this job post?"
          description={`“${deleting.title}” will be removed from public listings. Existing applications will remain in candidates’ histories. This action cannot be undone from the dashboard.`}
          label="Delete job"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            const data = await api(`/jobs/${deleting._id}`, { method: 'DELETE' });
            notify(data.message);
            resource.refresh();
          }}
        />
      )}
    </>
  );
}
export function RecruiterJobRows({ jobs, compact = false, onDelete }) {
  if (!jobs.length)
    return (
      <EmptyState
        title="Your next great hire starts here"
        description="Post your first opportunity and let the right people find you."
        action={
          <Link to="/dashboard/jobs/new" className="btn btn-primary">
            <Plus size={18} />
            Post your first job
          </Link>
        }
        icon={BriefcaseBusiness}
      />
    );
  return (
    <div className="recruiter-job-list">
      {jobs.map((job) => (
        <article className="management-job panel" key={job._id}>
          <div className="management-job-main">
            <Avatar name={job.company} company />
            <div>
              <h3>
                <Link to={`/jobs/${job._id}`}>{job.title}</Link>
              </h3>
              <p>
                {job.company} · {job.workMode} · {job.type}
              </p>
            </div>
            {['pending', 'hidden', 'rejected'].includes(job.moderationStatus) ? (
              <Badge status={job.moderationStatus}>
                {job.moderationStatus === 'pending' ? 'Awaiting review' : job.moderationStatus}
              </Badge>
            ) : job.status === 'open' && !jobIsOpen(job) ? (
              <span className="status-badge status-closed">Expired</span>
            ) : (
              <StatusBadge status={job.status} />
            )}
          </div>
          {job.moderationNote && (
            <div className="moderation-note">Review note: {job.moderationNote}</div>
          )}
          <div className="management-job-footer">
            <div className="management-job-stats">
              <span>
                <Users size={16} />
                {job.applicantsCount} {job.applicantsCount === 1 ? 'applicant' : 'applicants'}
              </span>
              <span>Deadline {dateLabel(job.deadline)}</span>
            </div>
            <div className="row-actions">
              <Link
                className="btn btn-secondary btn-sm"
                to={`/dashboard/jobs/${job._id}/applicants`}
              >
                <Eye size={15} />
                Applicants
              </Link>
              {!compact && (
                <>
                  <Link
                    className="icon-button"
                    to={`/dashboard/jobs/${job._id}/edit`}
                    aria-label={`Edit ${job.title}`}
                  >
                    <Pencil size={17} />
                  </Link>
                  <button
                    className="icon-button danger-text"
                    aria-label={`Delete ${job.title}`}
                    onClick={() => onDelete(job)}
                  >
                    <Trash2 size={17} />
                  </button>
                </>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
