import { Link, useLocation, useParams } from 'react-router-dom';
import { MapPin, Globe2, UserPlus, Check, Mail } from 'lucide-react';
import { useResource, usePageTitle } from '../lib/hooks';
import { api, avatarUrl } from '../lib/api';
import { useAuth } from '../store/auth';
import { Avatar, Button, FormError, Modal } from '../components/UI';
import { Badge, Resource, useAction } from '../components/WorkspaceUI';
import { CareerSections } from './CareerProfile';
import ApplicationTimeline, { ResumeLink } from '../components/ApplicationTimeline';

export default function PersonProfile() {
  const { id } = useParams();
  const location = useLocation();
  const resource = useResource('/people/' + id);
  const user = useAuth((state) => state.user);
  const connections = useResource(
    user && user._id !== id ? '/people/connections?with=' + id : null,
  );
  const action = useAction();
  usePageTitle(resource.data?.person.name || 'Community profile');
  return (
    <div className="container page-shell person-profile-page">
      <Link className="breadcrumb" to="/people">
        Back to the community
      </Link>
      <Resource resource={resource}>
        {({ person }) => {
          const connection = connections.data?.connections[0];
          const incoming =
            connection?.status === 'pending' && connection.recipient?._id === user?._id;
          return (
            <>
              <section className="panel person-profile-cover">
                <Avatar name={person.name} src={avatarUrl(person)} large />
                <div>
                  <span className="eyebrow">
                    {person.role === 'candidate'
                      ? 'MEET THE PERSON BEHIND THE SKILLS'
                      : 'MEET YOUR NEXT CONNECTION'}
                  </span>
                  <h1>{person.name}</h1>
                  <p>{person.headline || person.company}</p>
                  {person.verified && <Badge status="verified">Verified recruiter</Badge>}
                </div>
                {user?._id === person._id ? (
                  <Link className="btn btn-primary" to="/dashboard/profile">
                    Edit your profile
                  </Link>
                ) : !user ? (
                  <Link className="btn btn-primary" to="/login" state={{ from: location.pathname }}>
                    Sign in to connect
                  </Link>
                ) : (
                  <Button
                    className="btn-primary"
                    loading={action.busy}
                    disabled={
                      connections.loading ||
                      Boolean(connections.error) ||
                      connection?.status === 'accepted' ||
                      Boolean(connection && !incoming)
                    }
                    onClick={() =>
                      action.run(
                        () =>
                          api(
                            incoming
                              ? '/people/connections/' + connection._id + '/accept'
                              : '/people/' + person._id + '/connect',
                            { method: incoming ? 'PATCH' : 'POST' },
                          ),
                        connections.refresh,
                      )
                    }
                  >
                    {connection?.status === 'accepted' ? (
                      <Check size={17} />
                    ) : (
                      <UserPlus size={17} />
                    )}
                    {connection?.status === 'accepted'
                      ? 'Connected'
                      : incoming
                        ? 'Accept request'
                        : connection
                          ? 'Request sent'
                          : 'Connect'}
                  </Button>
                )}
              </section>
              <FormError message={action.error || connections.error} />
              <PersonIntroduction person={person} />
              <CareerSections profile={person.candidateProfile} />
            </>
          );
        }}
      </Resource>
    </div>
  );
}
export function PersonIntroduction({ person, privateView = false }) {
  return (
    <section className="panel person-introduction">
      <div className="person-meta">
        {person.location && (
          <span>
            <MapPin size={16} />
            {person.location}
          </span>
        )}
        {person.website && (
          <a href={person.website} target="_blank" rel="noopener noreferrer">
            <Globe2 size={16} />
            Portfolio / website
          </a>
        )}
        {privateView && person.email && (
          <a href={'mailto:' + person.email}>
            <Mail size={16} />
            {person.email}
          </a>
        )}
      </div>
      {person.bio && (
        <>
          <h2>A little about me.</h2>
          <p className="preserve-lines">{person.bio}</p>
        </>
      )}
      {person.skills?.length > 0 && (
        <div className="skill-tags">
          {person.skills.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </div>
      )}
    </section>
  );
}
export function ApplicantProfile({ applicationId, onClose }) {
  const resource = useResource('/applications/' + applicationId + '/candidate-profile');
  return (
    <Modal title="Candidate profile" onClose={onClose}>
      <Resource resource={resource}>
        {({ candidate, application }) => (
          <div className="applicant-profile-detail">
            <div className="applicant-profile-heading">
              <Avatar name={candidate.name} src={avatarUrl(candidate)} large />
              <div>
                <h2>{candidate.name}</h2>
                <p>{candidate.headline}</p>
              </div>
            </div>
            <PersonIntroduction person={candidate} privateView />
            <ResumeLink application={application} />
            <CareerSections profile={candidate.candidateProfile} />
            <ApplicationTimeline application={application} />
          </div>
        )}
      </Resource>
    </Modal>
  );
}
