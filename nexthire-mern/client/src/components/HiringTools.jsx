import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LockKeyhole, CalendarPlus, Pencil, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useResource } from '../lib/hooks';
import { Resource, useAction } from './WorkspaceUI';
import { Modal, Textarea, Button, FormError, Pagination, EmptyState } from './UI';
import { InterviewForm, InterviewSummary } from '../pages/Interviews';

export default function HiringTools({ application, onClose }) {
  const [tab, setTab] = useState('notes');
  const navigate = useNavigate();
  return (
    <Modal
      title={'Hiring tools · ' + (application.candidate?.name || 'Candidate')}
      onClose={onClose}
    >
      <div className="activity-tabs" role="group" aria-label="Hiring tools">
        <button className={tab === 'notes' ? 'active' : ''} onClick={() => setTab('notes')}>
          <LockKeyhole size={16} />
          Private notes
        </button>
        <button className={tab === 'interview' ? 'active' : ''} onClick={() => setTab('interview')}>
          <CalendarPlus size={16} />
          Interviews
        </button>
      </div>
      {tab === 'notes' ? (
        <PrivateNotes applicationId={application._id} />
      ) : (
        <ApplicantInterviews
          application={application}
          onOpen={(id) => navigate('/dashboard/interviews?interview=' + id)}
        />
      )}
    </Modal>
  );
}
function PrivateNotes({ applicationId }) {
  const [page, setPage] = useState(1),
    [text, setText] = useState(''),
    [editing, setEditing] = useState(null),
    [removing, setRemoving] = useState(null);
  const resource = useResource('/hiring/applications/' + applicationId + '/notes?page=' + page);
  const action = useAction();
  const reset = () => {
    setText('');
    setEditing(null);
    if (!editing && page !== 1) setPage(1);
    else resource.refresh();
  };
  return (
    <div className="stack-form">
      <div className="notice">
        <LockKeyhole size={18} />
        <span>
          These notes are private to you. They are separate from the application timeline and
          messages shared with the candidate.
        </span>
      </div>
      <form
        className="stack-form private-note-form"
        onSubmit={async (event) => {
          event.preventDefault();
          await action.run(
            () =>
              api(
                editing
                  ? '/hiring/notes/' + editing._id
                  : '/hiring/applications/' + applicationId + '/notes',
                {
                  method: editing ? 'PUT' : 'POST',
                  body: { text, ...(editing ? { revision: editing.__v } : {}) },
                },
              ),
            reset,
          );
        }}
      >
        <FormError message={action.error} />
        <Textarea
          label={editing ? 'Edit private note' : 'New private note'}
          required
          maxLength={3000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Keep your review thoughts and follow-up questions here…"
        />
        <div className="activity-actions">
          <Button className="btn-primary btn-sm" type="submit" loading={action.busy}>
            {editing ? 'Save note changes' : 'Save private note'}
          </Button>
          {editing && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEditing(null);
                setText('');
              }}
            >
              Cancel editing
            </button>
          )}
        </div>
      </form>
      <Resource resource={resource}>
        {({ notes, pagination }) => (
          <>
            {notes.length ? (
              <div className="private-notes">
                {notes.map((note) => (
                  <article className="private-note" key={note._id}>
                    <p className="preserve-lines">{note.text}</p>
                    <small>{new Date(note.updatedAt).toLocaleString()}</small>
                    <div className="activity-actions">
                      <button
                        className="text-link"
                        disabled={action.busy}
                        onClick={() => {
                          setEditing(note);
                          setText(note.text);
                        }}
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                      <button
                        className="text-link danger-text"
                        disabled={action.busy}
                        onClick={() => setRemoving(note._id)}
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    </div>
                    {removing === note._id && (
                      <div className="inline-confirm">
                        <span>Delete this private note?</span>
                        <Button
                          className="btn-secondary btn-sm danger-text"
                          loading={action.busy}
                          onClick={() =>
                            action.run(
                              () => api('/hiring/notes/' + note._id, { method: 'DELETE' }),
                              () => {
                                setRemoving(null);
                                if (editing?._id === note._id) {
                                  setEditing(null);
                                  setText('');
                                }
                                if (notes.length === 1 && page > 1) setPage(page - 1);
                                else resource.refresh();
                              },
                            )
                          }
                        >
                          Delete note
                        </Button>
                        <button className="text-link" onClick={() => setRemoving(null)}>
                          Keep note
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={LockKeyhole}
                title="Room for your thoughts."
                description="Your private review notes will appear here."
              />
            )}
            <Pagination pagination={pagination} onPage={setPage} />
          </>
        )}
      </Resource>
    </div>
  );
}
function ApplicantInterviews({ application, onOpen }) {
  const [inviting, setInviting] = useState(false);
  const resource = useResource(
    '/interviews?scope=all&application=' + application._id + '&limit=30',
  );
  const active = ['submitted', 'reviewing', 'shortlisted'].includes(application.status);
  return (
    <div className="stack-form">
      {inviting ? (
        <InterviewForm
          applicationId={application._id}
          onSaved={() => {
            setInviting(false);
            resource.refresh();
          }}
          onCancel={() => setInviting(false)}
        />
      ) : active ? (
        <button className="btn btn-primary btn-sm" onClick={() => setInviting(true)}>
          <CalendarPlus size={17} />
          Invite to interview
        </button>
      ) : (
        <p className="muted">New interviews are available while an application is active.</p>
      )}
      <Resource resource={resource}>
        {({ interviews }) =>
          interviews.length
            ? interviews.map((item) => (
                <InterviewSummary key={item._id} interview={item} onOpen={() => onOpen(item._id)} />
              ))
            : !inviting && (
                <EmptyState
                  icon={CalendarPlus}
                  title="Start a conversation with the team."
                  description="Send an invitation with a time, joining details and a message for the candidate."
                />
              )
        }
      </Resource>
      <Link to="/dashboard/interviews" className="text-link">
        View interview calendar
      </Link>
    </div>
  );
}
