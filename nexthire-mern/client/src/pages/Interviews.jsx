import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock3, Video, MapPin, ArrowUpRight } from 'lucide-react';
import { api } from '../lib/api';
import { usePageTitle, useSafePage } from '../lib/hooks';
import { useLiveResource, deviceZone, localDateInput, interviewTime } from '../lib/activity-hooks';
import { Resource, Badge, useAction } from '../components/WorkspaceUI';
import {
  PageIntro,
  Input,
  Textarea,
  Select,
  Button,
  Modal,
  FormError,
  EmptyState,
  Pagination,
} from '../components/UI';

const live = ['invited', 'accepted', 'reschedule_requested'];
export function InterviewForm({ applicationId, interview, onSaved, onCancel }) {
  const zone = deviceZone();
  const [form, setForm] = useState({
    title: interview?.title || 'Meet the team',
    start: localDateInput(interview?.startAt || new Date(Date.now() + 86400000)),
    duration: interview
      ? Math.round((new Date(interview.endAt) - new Date(interview.startAt)) / 60000)
      : 30,
    mode: interview?.mode || 'video',
    location: interview?.location || '',
    meetingUrl: interview?.meetingUrl || '',
    instructions: interview?.instructions || '',
  });
  const action = useAction();
  const input = (key) => ({
    value: form[key],
    onChange: (event) => setForm({ ...form, [key]: event.target.value }),
  });
  return (
    <form
      className="stack-form interview-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const date = new Date(form.start);
        if (!Number.isFinite(date.getTime()) || localDateInput(date) !== form.start) {
          action.setError('Choose a valid date and time for your device timezone.');
          return;
        }
        await action.run(
          () =>
            api(interview ? '/interviews/' + interview._id + '/schedule' : '/interviews', {
              method: interview ? 'PATCH' : 'POST',
              body: {
                title: form.title,
                startAt: date.toISOString(),
                duration: Number(form.duration),
                timezone: zone,
                mode: form.mode,
                location: form.location,
                meetingUrl: form.meetingUrl,
                instructions: form.instructions,
                ...(interview ? { revision: interview.revision } : { applicationId }),
              },
            }),
          (result) => onSaved?.(result.interview),
        );
      }}
    >
      <p className="muted">
        {interview
          ? 'Send a revised invitation. The candidate will need to accept the new time.'
          : 'Invite this applicant to a conversation with your team.'}
      </p>
      <FormError message={action.error} />
      <Input label="Interview title" required minLength={3} maxLength={120} {...input('title')} />
      <div className="form-grid">
        <Input
          label={'Date and time (' + zone + ')'}
          type="datetime-local"
          min={localDateInput(new Date(Date.now() + 6 * 60000))}
          required
          {...input('start')}
        />
        <Input
          label="Duration in minutes"
          type="number"
          required
          min={15}
          max={240}
          step={1}
          {...input('duration')}
        />
      </div>
      <p className="field-hint">
        Times use this device’s timezone, {zone}. Each participant sees the invitation in their own
        local time.
      </p>
      <Select
        label="Interview format"
        options={[
          { value: 'video', label: 'Video call' },
          { value: 'phone', label: 'Phone call' },
          { value: 'in_person', label: 'In person' },
        ]}
        {...input('mode')}
      />
      {form.mode === 'video' ? (
        <Input
          label="HTTPS meeting link"
          type="url"
          required
          maxLength={1000}
          placeholder="https://…"
          {...input('meetingUrl')}
        />
      ) : (
        <Input
          label={form.mode === 'phone' ? 'Phone and joining instructions' : 'Meeting location'}
          required
          maxLength={500}
          {...input('location')}
        />
      )}
      <Textarea
        label="Instructions for the candidate"
        maxLength={1500}
        {...input('instructions')}
        hint="Visible to the candidate and authorised hiring reviewers."
      />
      <div className="activity-actions">
        <Button type="submit" className="btn-primary" loading={action.busy}>
          {interview ? 'Send revised invitation' : 'Send interview invitation'}
        </Button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={action.busy}
            onClick={onCancel}
          >
            Cancel editing
          </button>
        )}
      </div>
    </form>
  );
}
export function InterviewSummary({ interview, onOpen }) {
  return (
    <article className="panel interview-card">
      <div className="activity-card-heading">
        <span className="feature-icon">
          <CalendarDays size={24} />
        </span>
        <div>
          <h2>{interview.title}</h2>
          <p>
            {interview.job?.title} · {interview.job?.company}
          </p>
        </div>
        <Badge status={interview.status}>{interview.status.replaceAll('_', ' ')}</Badge>
      </div>
      <p className="interview-time">
        <Clock3 size={17} />
        <strong>{interviewTime(interview.startAt)}</strong>
      </p>
      <p className="muted">
        {Math.round((new Date(interview.endAt) - new Date(interview.startAt)) / 60000)} minutes ·{' '}
        {interview.mode.replaceAll('_', ' ')} ·{' '}
        {interview.canManage
          ? interview.candidate?.name
          : 'With ' + (interview.organizer?.name || 'the hiring team')}
      </p>
      <button className="btn btn-secondary btn-sm" onClick={onOpen}>
        Review invitation
        <ArrowUpRight size={16} />
      </button>
    </article>
  );
}
export default function Interviews() {
  usePageTitle('Interviews');
  const [params, setParams] = useSearchParams();
  const resource = useLiveResource(
    '/interviews?scope=' +
      (params.get('scope') || 'upcoming') +
      '&page=' +
      (params.get('page') || 1),
    30000,
  );
  useSafePage(resource.data?.pagination, setParams);
  const update = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key === 'scope') next.delete('page');
    setParams(next);
  };
  return (
    <>
      <PageIntro eyebrow="MAKE TIME FOR THE NEXT CHAPTER" title="Your interview calendar.">
        Invitations, responses and revised plans, together in one place. Times below use{' '}
        {deviceZone()}.
      </PageIntro>
      <div className="activity-toolbar panel">
        <Select
          label="Show interviews"
          value={params.get('scope') || 'upcoming'}
          onChange={(event) => update('scope', event.target.value)}
          options={[
            { value: 'upcoming', label: 'Upcoming interviews' },
            { value: 'past', label: 'Past & closed interviews' },
            { value: 'all', label: 'All interviews' },
          ]}
        />
        <button className="btn btn-secondary btn-sm" onClick={resource.refresh}>
          Refresh
        </button>
      </div>
      <Resource resource={resource}>
        {({ interviews, pagination }) =>
          interviews.length ? (
            <>
              <div className="activity-card-list">
                {interviews.map((item) => (
                  <InterviewSummary
                    key={item._id}
                    interview={item}
                    onOpen={() => update('interview', item._id)}
                  />
                ))}
              </div>
              <Pagination pagination={pagination} onPage={(page) => update('page', page)} />
            </>
          ) : (
            <div className="panel">
              <EmptyState
                icon={CalendarDays}
                title="A little space for what’s next."
                description="Interview invitations will appear here. Recruiters can invite an applicant from their job’s hiring tools."
              />
            </div>
          )
        }
      </Resource>
      {params.get('interview') && (
        <InterviewDialog
          id={params.get('interview')}
          onClose={() => update('interview', '')}
          onChanged={resource.refresh}
        />
      )}
    </>
  );
}
export function InterviewDialog({ id, onClose, onChanged }) {
  const resource = useLiveResource('/interviews/' + id, 30000);
  return (
    <Modal title="Interview invitation" onClose={onClose}>
      <Resource resource={resource}>
        {({ interview }) => (
          <InterviewReview
            key={interview._id + ':' + interview.revision}
            interview={interview}
            onChanged={() => {
              resource.refresh();
              onChanged?.();
            }}
          />
        )}
      </Resource>
    </Modal>
  );
}
function InterviewReview({ interview, onChanged }) {
  const [editing, setEditing] = useState(false),
    [requesting, setRequesting] = useState(false);
  const [start, setStart] = useState(
    localDateInput(new Date(new Date(interview.startAt).getTime() + 86400000)),
  );
  const [note, setNote] = useState(''),
    [requestNote, setRequestNote] = useState('');
  const action = useAction();
  const active = live.includes(interview.status),
    future = new Date(interview.startAt) > new Date();
  const change = (body) =>
    action.run(
      () =>
        api('/interviews/' + interview._id + '/respond', {
          method: 'PATCH',
          body: { revision: interview.revision, ...body },
        }),
      onChanged,
    );
  if (editing)
    return (
      <InterviewForm interview={interview} onSaved={onChanged} onCancel={() => setEditing(false)} />
    );
  return (
    <div className="interview-detail">
      <div className="activity-card-heading">
        <div>
          <h2>{interview.title}</h2>
          <p>
            {interview.job?.title} · {interview.job?.company}
          </p>
        </div>
        <Badge status={interview.status}>{interview.status.replaceAll('_', ' ')}</Badge>
      </div>
      <div className="interview-date-block">
        <CalendarDays size={27} />
        <div>
          <strong>{interviewTime(interview.startAt)}</strong>
          <span>Ends {interviewTime(interview.endAt)}</span>
          {interview.timezone !== deviceZone() && (
            <small>
              Scheduled time: {interviewTime(interview.startAt, interview.timezone)} (
              {interview.timezone})
            </small>
          )}
        </div>
      </div>
      <p className="muted">
        Candidate: {interview.candidate?.name} · Organiser: {interview.organizer?.name}
      </p>
      {interview.mode === 'video' ? (
        <a
          className="btn btn-secondary btn-sm"
          href={interview.meetingUrl}
          target="_blank"
          rel="noreferrer"
        >
          <Video size={17} />
          Open meeting link
        </a>
      ) : (
        <p>
          <MapPin size={16} />
          {interview.location}
        </p>
      )}
      {interview.instructions && (
        <div className="interview-instructions">
          <h3>Before we meet</h3>
          <p className="preserve-lines">{interview.instructions}</p>
        </div>
      )}
      {interview.proposal?.startAt && (
        <div className="notice">
          <div>
            <strong>A new time was requested</strong>
            <p>
              {interviewTime(interview.proposal.startAt)} · {interview.proposal.timezone}
            </p>
            <p className="preserve-lines">{interview.proposal.note}</p>
            <small>
              The original time stays reserved until the hiring team sends a revised invitation.
            </small>
          </div>
        </div>
      )}
      <FormError message={action.error} />
      {!interview.canManage && active && future && (
        <div className="interview-response stack-form">
          <Textarea
            label="Message to the hiring team (optional)"
            maxLength={1500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="activity-actions">
            <Button
              className="btn-primary btn-sm"
              loading={action.busy}
              disabled={interview.status === 'accepted'}
              onClick={() => change({ action: 'accept', note })}
            >
              Accept interview
            </Button>
            <button
              className="btn btn-secondary btn-sm"
              disabled={action.busy}
              onClick={() => setRequesting(!requesting)}
            >
              Request a different time
            </button>
            <Button
              className="btn-secondary btn-sm danger-text"
              loading={action.busy}
              onClick={() => change({ action: 'decline', note })}
            >
              Decline invitation
            </Button>
          </div>
          {requesting && (
            <form
              className="stack-form proposal-form"
              onSubmit={(event) => {
                event.preventDefault();
                const date = new Date(start);
                if (!Number.isFinite(date.getTime()) || localDateInput(date) !== start) {
                  action.setError('Choose a valid local date and time.');
                  return;
                }
                change({
                  action: 'request_reschedule',
                  proposal: {
                    startAt: date.toISOString(),
                    timezone: deviceZone(),
                    note: requestNote,
                  },
                });
              }}
            >
              <Input
                label={'Suggested date and time (' + deviceZone() + ')'}
                type="datetime-local"
                required
                min={localDateInput(new Date(Date.now() + 6 * 60000))}
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
              <Textarea
                label="Reason for the new time"
                required
                minLength={5}
                maxLength={1500}
                value={requestNote}
                onChange={(event) => setRequestNote(event.target.value)}
              />
              <Button type="submit" className="btn-primary btn-sm" loading={action.busy}>
                Send time request
              </Button>
            </form>
          )}
        </div>
      )}
      {interview.canManage && active && (
        <div className="interview-response stack-form">
          <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>
            Reschedule interview
          </button>
          <Textarea
            label="Closing note"
            hint="Required when cancelling or marking the interview complete."
            minLength={3}
            maxLength={1500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="activity-actions">
            <Button
              className="btn-secondary btn-sm danger-text"
              loading={action.busy}
              disabled={note.trim().length < 3}
              onClick={() =>
                action.run(
                  () =>
                    api('/interviews/' + interview._id + '/close', {
                      method: 'PATCH',
                      body: { revision: interview.revision, action: 'cancel', note },
                    }),
                  onChanged,
                )
              }
            >
              Cancel interview
            </Button>
            {interview.status === 'accepted' && new Date(interview.endAt) <= new Date() && (
              <Button
                className="btn-primary btn-sm"
                loading={action.busy}
                disabled={note.trim().length < 3}
                onClick={() =>
                  action.run(
                    () =>
                      api('/interviews/' + interview._id + '/close', {
                        method: 'PATCH',
                        body: { revision: interview.revision, action: 'complete', note },
                      }),
                    onChanged,
                  )
                }
              >
                Mark completed
              </Button>
            )}
          </div>
        </div>
      )}
      <h3 className="modal-subheading">Invitation history</h3>
      <ol className="interview-history">
        {interview.history.map((event) => (
          <li key={event._id}>
            <strong>{event.action.replaceAll('_', ' ')}</strong>
            <span>
              {event.actor?.name || 'Hiring team'} · {new Date(event.at).toLocaleString()}
            </span>
            {event.startAt && <small>{interviewTime(event.startAt)}</small>}
            {event.note && <p className="preserve-lines">{event.note}</p>}
          </li>
        ))}
      </ol>
      <Link className="text-link" to="/dashboard/interviews">
        Open interview calendar
      </Link>
    </div>
  );
}
