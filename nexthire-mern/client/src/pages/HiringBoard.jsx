import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Columns3, Search, FileText } from 'lucide-react';
import { usePageTitle, useResource } from '../lib/hooks';
import { api, avatarUrl } from '../lib/api';
import { Resource, useAction } from '../components/WorkspaceUI';
import {
  PageIntro,
  Button,
  Input,
  Select,
  Avatar,
  FormError,
  EmptyState,
  StatusBadge,
} from '../components/UI';
import HiringTools from '../components/HiringTools';
import { ApplicantProfile } from './PersonProfile';
import { ConversationButton } from './Messages';

const stages = [
  ['submitted', 'Submitted'],
  ['reviewing', 'In review'],
  ['shortlisted', 'Shortlisted'],
  ['hired', 'Hired'],
  ['rejected', 'Not selected'],
  ['withdrawn', 'Withdrawn'],
];
export default function HiringBoard() {
  usePageTitle('Hiring board');
  const { id } = useParams(),
    [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || ''),
    [skills, setSkills] = useState(params.get('skills') || '');
  const [tools, setTools] = useState(null),
    [profile, setProfile] = useState(null),
    [version, setVersion] = useState(0);
  const job = useResource('/jobs/' + id);
  useEffect(() => {
    setQ(params.get('q') || '');
    setSkills(params.get('skills') || '');
  }, [params]);
  return (
    <>
      <Link className="breadcrumb" to="/dashboard/jobs">
        My job posts
      </Link>
      <PageIntro
        eyebrow="MAKE ROOM FOR THE RIGHT PEOPLE"
        title={job.data?.job.title || 'Hiring board'}
        action={
          <Link className="btn btn-secondary btn-sm" to={'/dashboard/jobs/' + id + '/applicants'}>
            Applicant list
          </Link>
        }
      >
        A clear view of every stage. Review a candidate, keep a private note, or plan your next
        conversation.
      </PageIntro>
      <form
        className="panel board-search"
        onSubmit={(event) => {
          event.preventDefault();
          setParams({
            ...(q.trim() ? { q: q.trim() } : {}),
            ...(skills.trim() ? { skills: skills.trim() } : {}),
          });
        }}
      >
        <Input
          label="Search board"
          placeholder="Name, headline or email"
          maxLength={100}
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        <Input
          label="Required skills"
          placeholder="React, JavaScript"
          maxLength={220}
          value={skills}
          onChange={(event) => setSkills(event.target.value)}
        />
        <Button type="submit" className="btn-primary btn-sm">
          <Search size={16} />
          Search board
        </Button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setQ('');
            setSkills('');
            setParams({});
          }}
        >
          Clear
        </button>
      </form>
      <Resource resource={job}>
        {({ job: item }) =>
          item.canManage ? (
            <div className="hiring-board">
              {stages.map(([stage, label]) => (
                <BoardColumn
                  key={stage + ':' + version + ':' + params.toString()}
                  jobId={id}
                  stage={stage}
                  label={label}
                  query={params.toString()}
                  onUpdated={() => setVersion((value) => value + 1)}
                  onTools={setTools}
                  onProfile={setProfile}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Columns3}
              title="This hiring board belongs to another team."
              description="Open a job you manage from your dashboard."
            />
          )
        }
      </Resource>
      {tools && <HiringTools application={tools} onClose={() => setTools(null)} />}
      {profile && <ApplicantProfile applicationId={profile} onClose={() => setProfile(null)} />}
    </>
  );
}
function BoardColumn({ jobId, stage, label, query, onUpdated, onTools, onProfile }) {
  const [page, setPage] = useState(1);
  const resource = useResource(
    '/jobs/' + jobId + '/applicants?' + query + '&status=' + stage + '&limit=6&page=' + page,
  );
  return (
    <section className={'board-column board-' + stage} aria-label={label + ' applications'}>
      <header>
        <h2>{label}</h2>
        <span>{resource.data?.pagination.total ?? '…'}</span>
      </header>
      <Resource resource={resource}>
        {({ applications, pagination }) => (
          <>
            {applications.length ? (
              applications.map((application) => (
                <BoardCard
                  key={application._id}
                  application={application}
                  onUpdated={onUpdated}
                  onTools={() => onTools(application)}
                  onProfile={() => onProfile(application._id)}
                />
              ))
            ) : (
              <div className="board-empty">
                <FileText size={22} />
                <p>No applications in this stage.</p>
              </div>
            )}
            {pagination.pages > 1 && (
              <div className="board-pagination">
                <button
                  className="text-link"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <span>
                  {page}/{pagination.pages}
                </span>
                <button
                  className="text-link"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </Resource>
    </section>
  );
}
function BoardCard({ application, onUpdated, onTools, onProfile }) {
  const [next, setNext] = useState('');
  const action = useAction();
  return (
    <article className="board-card">
      <div className="board-person">
        <Avatar name={application.candidate?.name} src={avatarUrl(application.candidate)} />
        <div>
          <h3>{application.candidate?.name || 'Candidate'}</h3>
          <p>{application.candidate?.headline || 'NextHire candidate'}</p>
        </div>
      </div>
      <div className="skill-tags">
        {application.candidate?.skills?.slice(0, 4).map((skill) => (
          <span key={skill}>{skill}</span>
        ))}
      </div>
      <button className="text-link" onClick={onProfile}>
        Review full profile
      </button>
      <div className="activity-actions">
        <button className="btn btn-secondary btn-sm" onClick={onTools}>
          Notes & interview
        </button>
        <ConversationButton applicationId={application._id} />
      </div>
      {application.allowedStatuses.length > 0 ? (
        <form
          className="stack-form board-stage-form"
          onSubmit={(event) => {
            event.preventDefault();
            action.run(
              () =>
                api('/applications/' + application._id + '/status', {
                  method: 'PATCH',
                  body: { status: next },
                }),
              onUpdated,
            );
          }}
        >
          <FormError message={action.error} />
          <Select
            label="Move to stage"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            options={[
              { value: '', label: 'Choose next stage' },
              ...application.allowedStatuses.map((status) => ({
                value: status,
                label: stages.find(([key]) => key === status)?.[1] || status,
              })),
            ]}
          />
          <Button
            className="btn-primary btn-sm"
            type="submit"
            disabled={!next}
            loading={action.busy}
          >
            Update stage
          </Button>
        </form>
      ) : (
        <div className="board-final">
          <StatusBadge status={application.status} />
          <small>This application has reached its final stage.</small>
        </div>
      )}
    </article>
  );
}
