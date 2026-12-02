import { useState, useEffect } from 'react';
import { Badge } from '../components/WorkspaceUI';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Search, MapPin, UserPlus, Check, Clock3, ExternalLink, Users } from 'lucide-react';
import { api, avatarUrl } from '../lib/api';
import { useResource, usePageTitle, useSafePage } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { notify } from '../store/toast';
import {
  Avatar,
  Button,
  PageIntro,
  ErrorState,
  Loading,
  EmptyState,
  Pagination,
  ConfirmDialog,
} from '../components/UI';

export default function People() {
  usePageTitle('Meet the community');
  const user = useAuth((state) => state.user);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [busy, setBusy] = useState('');
  useEffect(() => setQ(params.get('q') || ''), [params]);
  const people = useResource(`/people?${params.toString()}`);
  useSafePage(people.data?.pagination, setParams);
  const states = useResource(
    user && people.data?.people.length
      ? `/people/connections?with=${people.data.people.map((person) => person._id).join(',')}&limit=50`
      : null,
  );
  const navigate = useNavigate();
  const location = useLocation();
  async function connect(person, existing) {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    setBusy(person._id);
    try {
      const result = existing
        ? await api(`/people/connections/${existing._id}/accept`, { method: 'PATCH' })
        : await api(`/people/${person._id}/connect`, { method: 'POST' });
      notify(result.message);
      states.refresh();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="community-page page-shell">
      <div className="container">
        <PageIntro
          eyebrow="YOUR PEOPLE ARE OUT THERE"
          title="A little connection. A lot of possibility."
        >
          Meet the builders, thinkers, and teams shaping what comes next.
        </PageIntro>
        {user && !user.discoverable && (
          <div className="info-banner">
            <Users size={20} />
            <p>
              Your profile is currently private. You can still connect with people.{' '}
              <Link to="/dashboard/profile">Make your profile discoverable</Link> when you’re ready.
            </p>
          </div>
        )}
        <div className="people-search-toolbar">
          <form
            className="people-search"
            onSubmit={(event) => {
              event.preventDefault();
              const next = new URLSearchParams(params);
              q.trim() ? next.set('q', q.trim()) : next.delete('q');
              next.delete('page');
              setParams(next);
            }}
          >
            <Search size={20} />
            <input
              aria-label="Search the community"
              maxLength={100}
              placeholder="Search people, skills, or companies"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
            <button className="btn btn-primary btn-sm">Search</button>
          </form>
          <label className="sort-select">
            <span className="sr-only">Filter by account type</span>
            <select
              value={params.get('role') || ''}
              onChange={(event) => {
                const next = new URLSearchParams(params);
                event.target.value ? next.set('role', event.target.value) : next.delete('role');
                next.delete('page');
                setParams(next);
              }}
            >
              <option value="">Everyone</option>
              <option value="candidate">Candidates</option>
              <option value="recruiter">Recruiters</option>
            </select>
          </label>
        </div>
        {user && states.error && (
          <div className="info-banner">
            <p>
              {states.error}{' '}
              <button className="text-link" onClick={states.refresh}>
                Reload connection status
              </button>
            </p>
          </div>
        )}
        {people.loading ? (
          <Loading label="Meeting the community…" />
        ) : people.error ? (
          <ErrorState message={people.error} retry={people.refresh} />
        ) : people.data?.people.length ? (
          <>
            <div className="people-grid">
              {people.data.people.map((person) => {
                const existing = states.data?.connections.find(
                  (connection) =>
                    connection.requester?._id === person._id ||
                    connection.recipient?._id === person._id,
                );
                const accepted = existing?.status === 'accepted';
                const incoming =
                  existing?.status === 'pending' && existing.recipient?._id === user?._id;
                return (
                  <article className="person-card panel" key={person._id}>
                    <div className="person-card-top">
                      <Avatar name={person.name} src={avatarUrl(person)} large />
                      <span
                        className={`person-role ${person.role === 'recruiter' ? 'is-recruiter' : ''}`}
                      >
                        {person.role === 'recruiter' ? 'Hiring talent' : 'Community member'}
                      </span>
                    </div>
                    <h2>
                      <Link to={'/people/' + person._id}>{person.name}</Link>
                    </h2>
                    {person.verified && <Badge status="verified">Verified recruiter</Badge>}
                    <p className="person-headline">
                      {person.headline ||
                        (person.company ? `At ${person.company}` : 'Here for what comes next.')}
                    </p>
                    <p className="person-location">
                      <MapPin size={14} />
                      {person.location || 'Location not specified'}
                    </p>
                    <div className="skill-tags">
                      {person.skills.slice(0, 4).map((skill) => (
                        <span key={skill}>{skill}</span>
                      ))}
                    </div>
                    <div className="person-card-footer">
                      {person._id === user?._id ? (
                        <Link className="btn btn-secondary btn-sm" to="/dashboard/profile">
                          Edit your profile
                        </Link>
                      ) : (
                        <Button
                          className={
                            accepted || (existing && !incoming)
                              ? 'btn-secondary btn-sm'
                              : 'btn-primary btn-sm'
                          }
                          loading={busy === person._id}
                          disabled={
                            accepted ||
                            Boolean(existing && !incoming) ||
                            Boolean(user && (states.loading || states.error))
                          }
                          onClick={() => connect(person, incoming ? existing : null)}
                        >
                          {accepted ? (
                            <Check size={16} />
                          ) : existing && !incoming ? (
                            <Clock3 size={16} />
                          ) : (
                            <UserPlus size={16} />
                          )}
                          {accepted
                            ? 'Connected'
                            : incoming
                              ? 'Accept request'
                              : existing
                                ? 'Request sent'
                                : 'Connect'}
                        </Button>
                      )}
                      {person.website && (
                        <a
                          className="icon-button"
                          href={person.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${person.name}’s website`}
                        >
                          <ExternalLink size={18} />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <Pagination
              pagination={people.data.pagination}
              onPage={(page) => {
                const next = new URLSearchParams(params);
                next.set('page', page);
                setParams(next);
              }}
            />
          </>
        ) : (
          <EmptyState
            title="No people found this time"
            description="Try a different name or skill, or explore the full community."
            action={
              <button className="btn btn-primary" onClick={() => setParams({})}>
                Meet everyone
              </button>
            }
            icon={Users}
          />
        )}
      </div>
    </div>
  );
}
export function Connections() {
  usePageTitle('My connections');
  const user = useAuth((state) => state.user);
  const [params, setParams] = useSearchParams();
  const resource = useResource(`/people/connections?page=${params.get('page') || 1}`);
  const [busy, setBusy] = useState('');
  const [remove, setRemove] = useState(null);
  useSafePage(resource.data?.pagination, setParams);
  async function accept(connection) {
    setBusy(connection._id);
    try {
      const data = await api(`/people/connections/${connection._id}/accept`, { method: 'PATCH' });
      notify(data.message);
      resource.refresh();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <PageIntro
        eyebrow="GROW TOGETHER"
        title="My connections"
        action={
          <Link className="btn btn-primary" to="/people">
            <UserPlus size={18} />
            Meet more people
          </Link>
        }
      >
        Good things happen when the right people connect.
      </PageIntro>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.refresh} />
      ) : resource.data?.connections.length ? (
        <>
          <div className="connections-list">
            {resource.data.connections.map((connection) => {
              const incoming = connection.recipient?._id === user._id;
              const person = incoming ? connection.requester : connection.recipient;
              return (
                <article className="connection-row panel" key={connection._id}>
                  <Avatar name={person?.name} src={avatarUrl(person)} />
                  <div className="connection-person">
                    <h3>{person?.name || 'Community member'}</h3>
                    <p>{person?.headline || person?.company || 'NextHire community'}</p>
                    <small>
                      {connection.status === 'accepted'
                        ? 'You’re connected'
                        : incoming
                          ? 'Would like to connect with you'
                          : 'Your invitation is pending'}
                    </small>
                  </div>
                  <div className="row-actions">
                    {connection.status === 'pending' && incoming && (
                      <Button
                        loading={busy === connection._id}
                        className="btn-primary btn-sm"
                        onClick={() => accept(connection)}
                      >
                        Accept
                      </Button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setRemove(connection)}
                    >
                      {connection.status === 'accepted'
                        ? 'Remove'
                        : incoming
                          ? 'Decline'
                          : 'Cancel request'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <Pagination
            pagination={resource.data.pagination}
            onPage={(page) => setParams({ page })}
          />
        </>
      ) : (
        <EmptyState
          title="Your people are waiting"
          description="Visit the community to send a connection request. Incoming invitations and accepted connections will appear here."
          icon={Users}
          action={
            <Link className="btn btn-primary" to="/people">
              Explore the community
            </Link>
          }
        />
      )}
      {remove && (
        <ConfirmDialog
          title={remove.status === 'accepted' ? 'Remove this connection?' : 'Remove this request?'}
          description="This will remove the connection or pending invitation for both people. You can send a new request later if their profile is discoverable."
          label="Remove"
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            const result = await api(`/people/connections/${remove._id}`, { method: 'DELETE' });
            notify(result.message);
            resource.refresh();
          }}
        />
      )}
    </>
  );
}
