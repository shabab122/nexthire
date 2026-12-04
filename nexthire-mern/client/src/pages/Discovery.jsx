import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BellRing, BookmarkPlus, Compass, Pencil, Pause, Play, Trash2 } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api, queryString } from '../lib/api';
import { usePageTitle, useResource, useSafePage } from '../lib/hooks';
import { notify } from '../store/toast';
import { useAction, Resource, Badge } from '../components/WorkspaceUI';
import {
  PageIntro,
  Button,
  Input,
  Select,
  FormError,
  EmptyState,
  Modal,
  ConfirmDialog,
  Pagination,
} from '../components/UI';
import JobCard from '../components/JobCard';
import { AdvancedCriteriaFields, advancedDefaults } from '../components/AdvancedSearch';

const defaultCriteria = {
  q: '',
  location: '',
  category: '',
  type: '',
  workMode: '',
  experience: '',
  currency: '',
  salaryPeriod: 'month',
  featured: '',
  sort: 'newest',
  ...advancedDefaults,
};
function currentCriteria(params) {
  return Object.fromEntries(
    Object.entries(defaultCriteria).map(([key, value]) => [key, params.get(key) || value]),
  );
}
export function SaveSearchButton({ params }) {
  const user = useAuth((state) => state.user);
  const [open, setOpen] = useState(false);
  if (user?.role !== 'candidate') return null;
  return (
    <>
      <button className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>
        <BookmarkPlus size={17} />
        Save this search
      </button>
      {open && (
        <Modal title="Keep this search close" onClose={() => setOpen(false)}>
          <SavedSearchForm criteria={currentCriteria(params)} onSaved={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}
function SavedSearchForm({ search, criteria = defaultCriteria, onSaved }) {
  const [name, setName] = useState(search?.name || '');
  const [filters, setFilters] = useState({ ...defaultCriteria, ...(search?.criteria || criteria) });
  const [enabled, setEnabled] = useState(search?.enabled ?? true);
  const action = useAction();
  const options = (label, choices) => [{ value: '', label }, ...choices];
  const update = (key, value) =>
    setFilters((previous) => ({
      ...previous,
      [key]: value,
      ...(key === 'currency' && !value
        ? {
            salaryMin: '',
            salaryMax: '',
            ...(previous.sort === 'salary' ? { sort: 'newest' } : {}),
          }
        : {}),
      ...(((key === 'searchMode' && value !== 'indexed') || (key === 'q' && !value.trim())) &&
      previous.sort === 'relevance'
        ? { sort: 'newest' }
        : {}),
    }));
  return (
    <form
      className="stack-form"
      onSubmit={async (event) => {
        event.preventDefault();
        await action.run(
          () =>
            api('/discovery/saved-searches' + (search ? '/' + search._id : ''), {
              method: search ? 'PUT' : 'POST',
              body: {
                name,
                criteria: filters,
                enabled,
                ...(search ? { revision: search.revision } : {}),
              },
            }),
          () => {
            onSaved();
          },
        );
      }}
    >
      <p className="muted">
        Get an update when a newly published role matches these filters. Saving or changing a search
        starts alerts from that point onward.
      </p>
      <FormError message={action.error} />
      <Input
        label="Search name"
        required
        minLength={2}
        maxLength={80}
        placeholder="e.g. React roles in Dhaka"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="form-grid">
        <Input
          label="Job keywords"
          maxLength={100}
          value={filters.q}
          onChange={(event) => update('q', event.target.value)}
        />
        <Input
          label="Job location"
          maxLength={100}
          value={filters.location}
          onChange={(event) => update('location', event.target.value)}
        />
        <Select
          label="Job category"
          value={filters.category}
          options={options('All categories', [
            'Engineering',
            'Design',
            'Marketing',
            'Business',
            'Data & Analytics',
            'Customer Success',
          ])}
          onChange={(event) => update('category', event.target.value)}
        />
        <Select
          label="Job type"
          value={filters.type}
          options={options('Any type', ['Full-time', 'Part-time', 'Contract', 'Internship'])}
          onChange={(event) => update('type', event.target.value)}
        />
        <Select
          label="Work arrangement"
          value={filters.workMode}
          options={options('Any arrangement', ['On-site', 'Hybrid', 'Remote'])}
          onChange={(event) => update('workMode', event.target.value)}
        />
        <Select
          label="Experience level"
          value={filters.experience}
          options={options('Any level', ['Entry level', 'Mid level', 'Senior level'])}
          onChange={(event) => update('experience', event.target.value)}
        />
        <Select
          label="Currency"
          value={filters.currency}
          options={options('Any currency', ['BDT', 'USD', 'EUR', 'GBP'])}
          onChange={(event) => update('currency', event.target.value)}
        />
        <AdvancedCriteriaFields value={filters} onChange={update} />
        <Select
          label="Sort matches"
          value={filters.sort}
          options={[
            { value: 'newest', label: 'Newest first' },
            { value: 'deadline', label: 'Deadline soonest' },
            ...(filters.searchMode === 'indexed' && filters.q
              ? [{ value: 'relevance', label: 'Keyword relevance' }]
              : []),
            ...(filters.currency ? [{ value: 'salary', label: 'Highest salary' }] : []),
          ]}
          onChange={(event) => update('sort', event.target.value)}
        />
        <Select
          label="Featured jobs"
          value={filters.featured}
          options={[
            { value: '', label: 'Any job' },
            { value: 'true', label: 'Featured only' },
            { value: 'false', label: 'Non-featured only' },
          ]}
          onChange={(event) => update('featured', event.target.value)}
        />
      </div>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        Enable alerts for this search
      </label>
      <Button type="submit" className="btn-primary" loading={action.busy}>
        {search ? 'Save search changes' : 'Save search'}
      </Button>
    </form>
  );
}
export function SavedSearches() {
  usePageTitle('Saved searches & job alerts');
  const resource = useResource('/discovery/saved-searches');
  const [editing, setEditing] = useState(null),
    [adding, setAdding] = useState(false),
    [removing, setRemoving] = useState(null);
  const action = useAction();
  return (
    <>
      <PageIntro
        eyebrow="GOOD OPPORTUNITIES FIND THEIR WAY BACK"
        title="Saved searches & alerts."
        action={
          <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
            <BookmarkPlus size={17} />
            New saved search
          </button>
        }
      >
        Keep up to 20 searches. New matches appear in Notifications; choose email delivery in your
        notification preferences.
      </PageIntro>
      <FormError message={action.error} />
      <Resource resource={resource}>
        {({ searches }) =>
          searches.length ? (
            <div className="activity-card-list">
              {searches.map((search) => (
                <article className="panel saved-search-card" key={search._id}>
                  <div className="activity-card-heading">
                    <span className="feature-icon">
                      <BellRing size={23} />
                    </span>
                    <div>
                      <h2>{search.name}</h2>
                      <span className="muted">
                        {search.lastCheckedAt
                          ? 'Last checked ' + new Date(search.lastCheckedAt).toLocaleString()
                          : 'Waiting for the next alert check'}
                      </span>
                    </div>
                    <Badge status={search.enabled ? 'verified' : 'neutral'}>
                      {search.enabled ? 'Alerts on' : 'Paused'}
                    </Badge>
                  </div>
                  <div className="skill-tags">
                    {Object.entries(search.criteria)
                      .filter(([key, value]) => value && !['sort', 'salaryPeriod'].includes(key))
                      .map(([key, value]) => (
                        <span key={key}>
                          {key}: {value}
                        </span>
                      ))}
                  </div>
                  <div className="activity-actions">
                    <Link
                      className="btn btn-secondary btn-sm"
                      to={'/jobs?' + queryString(search.criteria)}
                    >
                      View matching jobs
                    </Link>
                    <button className="btn btn-secondary btn-sm" onClick={() => setEditing(search)}>
                      <Pencil size={15} />
                      Edit
                    </button>
                    <Button
                      className="btn-secondary btn-sm"
                      loading={action.busy}
                      onClick={() =>
                        action.run(
                          () =>
                            api('/discovery/saved-searches/' + search._id, {
                              method: 'PUT',
                              body: {
                                name: search.name,
                                criteria: search.criteria,
                                enabled: !search.enabled,
                                revision: search.revision,
                              },
                            }),
                          resource.refresh,
                        )
                      }
                    >
                      {search.enabled ? <Pause size={15} /> : <Play size={15} />}
                      {search.enabled ? 'Pause alerts' : 'Resume alerts'}
                    </Button>
                    <button
                      className="btn btn-secondary btn-sm danger-text"
                      onClick={() => setRemoving(search)}
                    >
                      <Trash2 size={15} />
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="panel">
              <EmptyState
                icon={BellRing}
                title="Let the right roles come to you."
                description="Save your filters while browsing jobs, or create a search here."
                action={
                  <Link to="/jobs" className="btn btn-primary">
                    Explore jobs
                  </Link>
                }
              />
            </div>
          )
        }
      </Resource>
      {(adding || editing) && (
        <Modal
          title={editing ? 'Edit saved search' : 'Create a saved search'}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
        >
          <SavedSearchForm
            search={editing}
            onSaved={() => {
              setAdding(false);
              setEditing(null);
              resource.refresh();
            }}
          />
        </Modal>
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this saved search?"
          description={
            'Alerts for “' + removing.name + '” will stop. You can create another search later.'
          }
          label="Remove search"
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await api('/discovery/saved-searches/' + removing._id, { method: 'DELETE' });
            resource.refresh();
          }}
        />
      )}
    </>
  );
}
export function Recommendations() {
  usePageTitle('Recommended jobs');
  const [params, setParams] = useSearchParams();
  const resource = useResource('/discovery/recommendations?page=' + (params.get('page') || 1));
  useSafePage(resource.data?.pagination, setParams);
  return (
    <>
      <PageIntro
        eyebrow="A LITTLE CLOSER TO YOUR NEXT CHAPTER"
        title="Opportunities for you."
        action={
          <Link to="/dashboard/career" className="btn btn-secondary btn-sm">
            Update career details
          </Link>
        }
      >
        Suggestions use your profile skills, project technologies and location. Jobs you already
        applied to stay in your application history.
      </PageIntro>
      <Resource resource={resource}>
        {({ jobs, pagination, hasSkillSignals }) => (
          <>
            {!hasSkillSignals && (
              <div className="notice">
                <Compass size={19} />
                Add skills or project technologies for skill-based suggestions. Here are recent open
                opportunities to explore.{' '}
                <Link className="text-link" to="/dashboard/profile">
                  Edit profile
                </Link>
              </div>
            )}
            {jobs.length ? (
              <>
                <div className="job-grid dashboard-job-grid">
                  {jobs.map((job) => (
                    <div className="recommendation-card" key={job._id}>
                      <JobCard job={job} />
                      <div className="recommendation-reasons">
                        {job.matchedSkills.length ? (
                          <>
                            <strong>Skills in common</strong>
                            <div className="skill-tags">
                              {job.matchedSkills.map((skill) => (
                                <span key={skill}>{skill}</span>
                              ))}
                            </div>
                          </>
                        ) : (
                          <span>Open opportunity to explore</span>
                        )}
                        {job.locationMatch && <small>Matches your profile location</small>}
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination pagination={pagination} onPage={(page) => setParams({ page })} />
              </>
            ) : (
              <div className="panel">
                <EmptyState
                  title="No matching opportunities just yet."
                  description="New roles matching your profile will appear here. You can also browse all jobs or update your skills."
                  action={
                    <Link className="btn btn-primary" to="/jobs">
                      Browse all jobs
                    </Link>
                  }
                />
              </div>
            )}
          </>
        )}
      </Resource>
    </>
  );
}
