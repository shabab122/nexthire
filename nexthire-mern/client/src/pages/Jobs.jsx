import { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, MapPin, SlidersHorizontal, X } from 'lucide-react';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import {
  PageIntro,
  ErrorState,
  SkeletonCards,
  EmptyState,
  Pagination,
  Select,
} from '../components/UI';
import JobCard from '../components/JobCard';
import { SaveSearchButton } from './Discovery';
import AdvancedSearch from '../components/AdvancedSearch';

const categories = [
  'Engineering',
  'Design',
  'Marketing',
  'Business',
  'Data & Analytics',
  'Customer Success',
];
export default function Jobs() {
  usePageTitle('Explore jobs');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [location, setLocation] = useState(params.get('location') || '');
  const resultTop = useRef(null);
  const [filtersOpen, setFiltersOpen] = useState(
    () => window.matchMedia('(min-width: 721px)').matches,
  );
  useEffect(() => {
    setQ(params.get('q') || '');
    setLocation(params.get('location') || '');
  }, [params]);
  const { data, loading, error, refresh } = useResource(`/jobs?${params.toString()}`);
  useSafePage(data?.pagination, setParams);
  function update(key, value) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }
  function search(event) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    q.trim() ? next.set('q', q.trim()) : next.delete('q');
    location.trim() ? next.set('location', location.trim()) : next.delete('location');
    next.delete('page');
    if (!q.trim() && next.get('sort') === 'relevance') next.delete('sort');
    setParams(next);
  }
  const filters = [
    'category',
    'type',
    'workMode',
    'experience',
    'currency',
    'salaryMin',
    'salaryMax',
    'skills',
    'postedWithin',
  ].filter((key) => params.get(key));
  return (
    <div className="page-shell">
      <section className="jobs-banner">
        <div className="container">
          <PageIntro
            eyebrow="FIND YOUR NEXT CHAPTER"
            title="Good work is out there."
            action={<SaveSearchButton params={params} />}
          >
            Let’s find the opportunity that feels right for you.
          </PageIntro>
          <form className="browse-search" onSubmit={search}>
            <label className="search-field">
              <Search size={21} />
              <input
                aria-label="Search jobs"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                maxLength={100}
                placeholder="Job title, keyword, or company"
              />
            </label>
            <label className="search-field">
              <MapPin size={21} />
              <input
                aria-label="Filter by location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                maxLength={100}
                placeholder="City or remote"
              />
            </label>
            <button className="btn btn-primary">Search jobs</button>
          </form>
        </div>
      </section>
      <div className="container browse-layout">
        <aside className="filter-sidebar">
          <details
            open={filtersOpen}
            onToggle={(event) => setFiltersOpen(event.currentTarget.open)}
            className="filter-details"
          >
            <summary>
              <SlidersHorizontal size={18} />
              Refine your search
            </summary>
            <div className="filter-content">
              <div className="filter-title">
                <h3>Filters</h3>
                <button className="text-link" onClick={() => setParams({})}>
                  Reset all
                </button>
              </div>
              <fieldset className="category-filter">
                <legend>Category</legend>
                <label>
                  <input
                    type="radio"
                    name="category"
                    checked={!params.get('category')}
                    onChange={() => update('category', '')}
                  />
                  <span>All categories</span>
                </label>
                {categories.map((category) => (
                  <label key={category}>
                    <input
                      type="radio"
                      name="category"
                      checked={params.get('category') === category}
                      onChange={() => update('category', category)}
                    />
                    <span>{category}</span>
                  </label>
                ))}
              </fieldset>
              <Select
                label="Work arrangement"
                value={params.get('workMode') || ''}
                onChange={(event) => update('workMode', event.target.value)}
                options={[{ value: '', label: 'Any arrangement' }, 'On-site', 'Hybrid', 'Remote']}
              />
              <Select
                label="Employment type"
                value={params.get('type') || ''}
                onChange={(event) => update('type', event.target.value)}
                options={[
                  { value: '', label: 'Any type' },
                  'Full-time',
                  'Part-time',
                  'Contract',
                  'Internship',
                ]}
              />
              <Select
                label="Experience"
                value={params.get('experience') || ''}
                onChange={(event) => update('experience', event.target.value)}
                options={[
                  { value: '', label: 'Any experience' },
                  'Entry level',
                  'Mid level',
                  'Senior level',
                ]}
              />
              <Select
                label="Salary currency"
                value={params.get('currency') || ''}
                onChange={(event) => {
                  const next = new URLSearchParams(params);
                  const value = event.target.value;
                  value ? next.set('currency', value) : next.delete('currency');
                  if (!value) {
                    if (next.get('sort') === 'salary') next.delete('sort');
                    next.delete('salaryMin');
                    next.delete('salaryMax');
                  }
                  next.delete('page');
                  setParams(next);
                }}
                options={[{ value: '', label: 'Any currency' }, 'BDT', 'USD', 'EUR', 'GBP']}
              />
              <AdvancedSearch params={params} setParams={setParams} />
            </div>
          </details>
          <div className="sidebar-tip">
            <Sparkle />
            <h3>A new direction?</h3>
            <p>
              Try searching for a skill instead of a job title. Your next role might surprise you.
            </p>
          </div>
        </aside>
        <div className="browse-results" ref={resultTop}>
          <div className="results-toolbar">
            <div>
              <h2>
                {loading
                  ? 'Finding opportunities…'
                  : `${data?.pagination.total ?? 0} ${data?.pagination.total === 1 ? 'opportunity' : 'opportunities'}`}
              </h2>
              <p>A fresh start could be one application away.</p>
            </div>
            <label className="sort-select">
              <span className="sr-only">Sort jobs</span>
              <select
                value={params.get('sort') || 'newest'}
                onChange={(event) => update('sort', event.target.value)}
              >
                <option value="newest">Newest first</option>
                <option value="deadline">Deadline first</option>
                <option
                  value="relevance"
                  disabled={params.get('searchMode') !== 'indexed' || !params.get('q')}
                >
                  Keyword relevance
                </option>
                <option value="salary" disabled={!params.get('currency')}>
                  Salary: high to low
                </option>
              </select>
            </label>
          </div>
          {filters.length > 0 && (
            <div className="active-filters">
              {filters.map((key) => (
                <button
                  key={key}
                  onClick={() => {
                    if (key === 'currency') {
                      const next = new URLSearchParams(params);
                      next.delete(key);
                      if (next.get('sort') === 'salary') next.delete('sort');
                      next.delete('salaryMin');
                      next.delete('salaryMax');
                      next.delete('page');
                      setParams(next);
                    } else update(key, '');
                  }}
                >
                  {params.get(key)}
                  <X size={13} />
                </button>
              ))}
            </div>
          )}
          {loading ? (
            <SkeletonCards count={6} />
          ) : error ? (
            <ErrorState message={error} retry={refresh} />
          ) : data?.jobs.length ? (
            <>
              <div className="job-grid">
                {data.jobs.map((job) => (
                  <JobCard key={job._id} job={job} />
                ))}
              </div>
              <Pagination
                pagination={data.pagination}
                onPage={(page) => {
                  update('page', page);
                  resultTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
            </>
          ) : (
            <EmptyState
              title="No matches just yet"
              description="Try a different keyword, broaden your location, or clear a filter to discover more roles."
              action={
                <button className="btn btn-primary" onClick={() => setParams({})}>
                  Clear all filters
                </button>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
function Sparkle() {
  return (
    <span className="sidebar-spark" aria-hidden="true">
      ✳
    </span>
  );
}
