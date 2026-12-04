import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, Download, Eye, FileText, BriefcaseBusiness } from 'lucide-react';
import { useAuth } from '../store/auth';
import { usePageTitle, useResource } from '../lib/hooks';
import { apiUrl, queryString } from '../lib/api';
import { Resource } from '../components/WorkspaceUI';
import { PageIntro, Input, Select, Button, StatCard } from '../components/UI';
const day = (value) => new Date(value).toISOString().slice(0, 10);
export default function Reports() {
  usePageTitle('Analytics & reports');
  const [params, setParams] = useSearchParams(),
    user = useAuth((state) => state.user);
  const [defaults] = useState(() => ({
    from: day(Date.now() - 29 * 86400000),
    to: day(Date.now()),
  }));
  const [from, setFrom] = useState(params.get('from') || day(Date.now() - 29 * 86400000)),
    [to, setTo] = useState(params.get('to') || day(Date.now()));
  const [company, setCompany] = useState(params.get('company') || '');
  const companies = useResource(user.role === 'recruiter' ? '/companies/mine' : null);
  useEffect(() => {
    setFrom(params.get('from') || defaults.from);
    setTo(params.get('to') || defaults.to);
    setCompany(params.get('company') || '');
  }, [params, defaults]);
  const query = queryString({
    from: params.get('from') || defaults.from,
    to: params.get('to') || defaults.to,
    company: params.get('company') || '',
  });
  const report = useResource('/analytics?' + query);
  return (
    <>
      <PageIntro
        eyebrow="UNDERSTAND WHAT’S MOVING"
        title="Hiring, with a clearer view."
        action={
          <a className="btn btn-secondary btn-sm" href={apiUrl('/analytics/export?' + query)}>
            <Download size={17} />
            Export CSV
          </a>
        }
      >
        Job reach, application activity and hiring stages for the jobs you can review. Report dates
        use UTC.
      </PageIntro>
      <form
        className="panel report-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setParams({ from, to, ...(company ? { company } : {}) });
        }}
      >
        <Input
          label="From date (UTC)"
          type="date"
          required
          max={to}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <Input
          label="To date (UTC)"
          type="date"
          required
          min={from}
          max={day(Date.now())}
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
        {companies.data && (
          <Select
            label="Company scope"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            options={[
              { value: '', label: 'All jobs I can review' },
              ...companies.data.companies.map((item) => ({ value: item._id, label: item.name })),
            ]}
          />
        )}
        <Button className="btn-primary btn-sm" type="submit">
          Update report
        </Button>
      </form>
      <Resource resource={report}>
        {(data) => (
          <>
            <div className="stats-grid report-stats">
              {[
                ['Jobs', data.summary.jobs, BriefcaseBusiness],
                ['Open jobs', data.summary.openJobs, BarChart3],
                ['Daily viewers', data.summary.views, Eye],
                ['Applications', data.summary.applications, FileText],
              ].map(([label, value, icon]) => (
                <StatCard key={label} label={label} value={value} icon={icon} />
              ))}
            </div>
            <section className="panel report-chart">
              <div className="workspace-section-heading">
                <div>
                  <h2>Activity over time</h2>
                  <p>
                    {data.range.from} to {data.range.to} · UTC days
                  </p>
                </div>
                <span className="report-legend">
                  <i />
                  Viewers <i />
                  Applications
                </span>
              </div>
              <DailyChart rows={data.daily} />
              <details className="report-data-details">
                <summary>View daily numbers</summary>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Daily viewers</th>
                        <th>Applications</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.daily.map((row) => (
                        <tr key={row.day}>
                          <td>{row.day}</td>
                          <td>{row.views}</td>
                          <td>{row.applications}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <p className="field-hint">{data.viewNote}</p>
            </section>
            <section className="panel stage-report">
              <h2>Application stages</h2>
              <p className="muted">
                Current stages of applications received in the selected period.
              </p>
              <div className="stage-report-grid">
                {Object.entries(data.stages).map(([stage, value]) => (
                  <div key={stage}>
                    <span>{stage}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <p className="field-hint">
                Shortlist/hire activity counts recorded transitions during this period:{' '}
                {data.transitions.shortlisted || 0} shortlists · {data.transitions.hired || 0}{' '}
                hires. Imported legacy states are excluded.
              </p>
            </section>
            <section className="panel report-table">
              <h2>Job performance</h2>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th>Company</th>
                      <th>Status</th>
                      <th>Daily viewers</th>
                      <th>Applications</th>
                      <th>Shortlisted</th>
                      <th>Hired</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.jobs.map((job) => (
                      <tr key={job._id}>
                        <th scope="row">{job.title}</th>
                        <td>{job.company}</td>
                        <td>{job.status}</td>
                        <td>{job.views}</td>
                        <td>{job.applications}</td>
                        <td>{job.stages.shortlisted}</td>
                        <td>{job.stages.hired}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.jobs.length && <p className="muted">No jobs are available in this scope.</p>}
              </div>
            </section>
          </>
        )}
      </Resource>
    </>
  );
}
function DailyChart({ rows }) {
  const max = Math.max(1, ...rows.flatMap((row) => [row.views, row.applications])),
    width = Math.max(600, rows.length * 24),
    height = 210;
  return (
    <div className="report-chart-scroll">
      <svg
        viewBox={'0 0 ' + width + ' ' + height}
        style={{ minWidth: width }}
        role="img"
        aria-label="Daily recorded viewers and new applications. Exact values are available in the daily numbers table."
      >
        {[0, 0.5, 1].map((level) => (
          <g key={level}>
            <line
              x1="30"
              x2={width - 10}
              y1={height - 32 - level * 150}
              y2={height - 32 - level * 150}
              stroke="#e7ede4"
            />
            <text x="3" y={height - 28 - level * 150} fontSize="10" fill="#7b8877">
              {Math.round(max * level)}
            </text>
          </g>
        ))}
        {rows.map((row, index) => {
          const x = 35 + (index * (width - 55)) / rows.length;
          return (
            <g key={row.day}>
              <title>
                {row.day + ': ' + row.views + ' viewers, ' + row.applications + ' applications'}
              </title>
              <rect
                x={x}
                y={height - 32 - (row.views / max) * 150}
                width="7"
                height={(row.views / max) * 150}
                rx="2"
                fill="#aac297"
              />
              <rect
                x={x + 8}
                y={height - 32 - (row.applications / max) * 150}
                width="7"
                height={(row.applications / max) * 150}
                rx="2"
                fill="#24594a"
              />
              {index % Math.max(1, Math.ceil(rows.length / 8)) === 0 && (
                <text x={x} y={height - 10} fontSize="9" fill="#7b8877">
                  {row.day.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
