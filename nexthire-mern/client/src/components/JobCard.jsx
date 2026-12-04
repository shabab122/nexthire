import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { MapPin, Bookmark, Clock3 } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import { salary, timeAgo, jobIsOpen } from '../lib/format';
import { notify } from '../store/toast';
import { Avatar } from './UI';

export default function JobCard({ job, onSavedChange }) {
  const user = useAuth((state) => state.user);
  const refresh = useAuth((state) => state.refresh);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const saved = user?.savedJobs?.includes(job._id);
  async function toggleSave() {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    setSaving(true);
    try {
      await api(`/jobs/${job._id}/save`, { method: saved ? 'DELETE' : 'POST' });
      await refresh();
      onSavedChange?.();
      notify(saved ? 'Job removed from saved jobs.' : 'Job saved to your dashboard.');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  }
  return (
    <article className="job-card">
      <div className="job-card-top">
        <Avatar name={job.company} company />
        <div className="job-card-company">
          <span>{job.company}</span>
          <span className="job-time">{timeAgo(job.createdAt)}</span>
        </div>
        {(!user || user.role === 'candidate') && (
          <button
            className={`bookmark-button ${saved ? 'is-saved' : ''}`}
            aria-label={`${saved ? 'Unsave' : 'Save'} ${job.title}`}
            aria-pressed={Boolean(saved)}
            onClick={toggleSave}
            disabled={saving}
          >
            <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>
      <h3>
        <Link to={`/jobs/${job._id}`}>{job.title}</Link>
      </h3>
      <p className="job-location">
        <MapPin size={15} />
        {job.location}
      </p>
      <div className="job-tags">
        <span>{job.type}</span>
        <span>{job.workMode}</span>
        {job.featured && <span className="tag-featured">Featured</span>}
        {job.promotedUntil && new Date(job.promotedUntil) > new Date() && jobIsOpen(job) && (
          <span className="tag-sponsored">Sponsored</span>
        )}
      </div>
      <div className="job-card-bottom">
        <strong>{salary(job)}</strong>
        <Link to={`/jobs/${job._id}`} className="text-link">
          View job
        </Link>
      </div>
    </article>
  );
}
