import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GraduationCap,
  BriefcaseBusiness,
  FolderKanban,
  Award,
  Plus,
  Pencil,
  Trash2,
  ExternalLink,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../store/auth';
import { usePageTitle } from '../lib/hooks';
import { api } from '../lib/api';
import {
  Input,
  Textarea,
  Button,
  FormError,
  Modal,
  PageIntro,
  ConfirmDialog,
} from '../components/UI';
import { useAction, Badge } from '../components/WorkspaceUI';

const sections = {
  education: { title: 'Education', single: 'education', icon: GraduationCap, limit: 10 },
  experience: {
    title: 'Work experience',
    single: 'experience',
    icon: BriefcaseBusiness,
    limit: 15,
  },
  projects: { title: 'Projects', single: 'project', icon: FolderKanban, limit: 12 },
  certifications: { title: 'Certifications', single: 'certification', icon: Award, limit: 15 },
};
const cleanProfile = (value = {}) =>
  Object.fromEntries(Object.keys(sections).map((key) => [key, value[key] || []]));
export default function CareerProfile() {
  usePageTitle('Career profile');
  const user = useAuth((state) => state.user);
  const setUser = useAuth((state) => state.setUser);
  const [draft, setDraft] = useState(() => cleanProfile(user.candidateProfile));
  const [editing, setEditing] = useState(null);
  const [remove, setRemove] = useState(null);
  const [dirty, setDirty] = useState(false);
  const action = useAction();
  const total = Object.values(draft).reduce((sum, entries) => sum + entries.length, 0);
  return (
    <>
      <PageIntro
        eyebrow="MORE THAN A JOB TITLE"
        title="Let your experience tell the story."
        action={
          user.discoverable && (
            <Link className="btn btn-secondary btn-sm" to={'/people/' + user._id}>
              <Eye size={16} />
              View public profile
            </Link>
          )
        }
      >
        Your education, the work you’ve done and the things you’re proud of.
      </PageIntro>
      <div className="career-intro panel">
        <span className="feature-icon">
          <ShieldCheck size={25} />
        </span>
        <div>
          <h2>Your story, on your terms.</h2>
          <p>
            {user.discoverable
              ? 'Your career details are visible on your public community profile. You can change discovery in My profile.'
              : 'Your public profile is hidden. Authorised hiring reviewers can see these details after you apply to their jobs.'}
          </p>
        </div>
        <Badge status="neutral">{total} entries</Badge>
      </div>
      <FormError message={action.error} />
      <div className="career-editor">
        {Object.entries(sections).map(([kind, section]) => {
          const Icon = section.icon;
          return (
            <section className="panel career-section" key={kind}>
              <div className="career-section-heading">
                <span className="feature-icon">
                  <Icon size={23} />
                </span>
                <div>
                  <h2>{section.title}</h2>
                  <p>
                    {draft[kind].length} of {section.limit} entries
                  </p>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={draft[kind].length >= section.limit || action.busy}
                  onClick={() => setEditing({ kind, index: -1 })}
                >
                  <Plus size={16} />
                  Add {section.single}
                </button>
              </div>
              {draft[kind].length ? (
                <div className="career-entry-list">
                  {draft[kind].map((entry, index) => (
                    <article className="career-edit-entry" key={entry._id || index}>
                      <EntrySummary kind={kind} entry={entry} />
                      <div className="row-actions">
                        <button
                          className="icon-button"
                          aria-label={'Edit ' + section.single + ' ' + (index + 1)}
                          disabled={action.busy}
                          onClick={() => setEditing({ kind, index, entry })}
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          className="icon-button danger-text"
                          aria-label={'Remove ' + section.single + ' ' + (index + 1)}
                          disabled={action.busy}
                          onClick={() => setRemove({ kind, index })}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="career-empty">
                  <p>
                    {kind === 'education'
                      ? 'Where your curiosity took root.'
                      : kind === 'experience'
                        ? 'Every role adds something to your story.'
                        : kind === 'projects'
                          ? 'Show what you’ve made, learned and solved.'
                          : 'Keep your learning milestones close.'}
                  </p>
                  <button
                    className="text-link"
                    disabled={action.busy}
                    onClick={() => setEditing({ kind, index: -1 })}
                  >
                    Add your first {section.single}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="career-save-bar panel">
        <span className="muted">
          {dirty ? 'You have unsaved career profile changes.' : 'Your profile is up to date.'}
        </span>
        <Button
          className="btn-primary"
          loading={action.busy}
          disabled={!dirty}
          onClick={() =>
            action.run(
              () => api('/auth/candidate-profile', { method: 'PUT', body: draft }),
              (result) => {
                setUser(result.user);
                setDraft(cleanProfile(result.user.candidateProfile));
                setDirty(false);
              },
            )
          }
        >
          Save career profile
        </Button>
      </div>
      {editing && (
        <Modal
          title={(editing.index < 0 ? 'Add ' : 'Edit ') + sections[editing.kind].single}
          onClose={() => setEditing(null)}
        >
          <EntryForm
            kind={editing.kind}
            entry={editing.entry}
            onSave={(entry) => {
              setDraft((previous) => ({
                ...previous,
                [editing.kind]:
                  editing.index < 0
                    ? [...previous[editing.kind], entry]
                    : previous[editing.kind].map((value, index) =>
                        index === editing.index ? entry : value,
                      ),
              }));
              setDirty(true);
              setEditing(null);
            }}
          />
        </Modal>
      )}
      {remove && (
        <ConfirmDialog
          title="Remove this entry?"
          description="This updates your draft. Save your career profile to apply the change."
          label="Remove entry"
          danger
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            setDraft((previous) => ({
              ...previous,
              [remove.kind]: previous[remove.kind].filter((_, index) => index !== remove.index),
            }));
            setDirty(true);
          }}
        />
      )}
    </>
  );
}
export function EntryForm({ kind, entry, onSave, submitLabel = 'Add to profile draft' }) {
  const [form, setForm] = useState({
    institution: '',
    degree: '',
    fieldOfStudy: '',
    company: '',
    title: '',
    location: '',
    startDate: '',
    endDate: '',
    current: false,
    description: '',
    url: '',
    name: '',
    issuer: '',
    issueDate: '',
    expiryDate: '',
    credentialId: '',
    credentialUrl: '',
    ...entry,
  });
  const [technologies, setTechnologies] = useState((entry?.technologies || []).join(', '));
  const fields = (name) => ({
    name,
    value: form[name],
    onChange: (event) => setForm({ ...form, [name]: event.target.value }),
  });
  return (
    <form
      className="stack-form career-entry-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          ...form,
          technologies: [
            ...new Set(
              technologies
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean),
            ),
          ],
        });
      }}
    >
      {kind === 'education' && (
        <>
          <Input
            label="Institution"
            required
            minLength={2}
            maxLength={150}
            {...fields('institution')}
          />
          <Input
            label="Degree / qualification"
            required
            minLength={2}
            maxLength={120}
            {...fields('degree')}
          />
          <Input label="Field of study" maxLength={120} {...fields('fieldOfStudy')} />
        </>
      )}
      {kind === 'experience' && (
        <>
          <Input label="Job title" required minLength={2} maxLength={120} {...fields('title')} />
          <Input
            label="Company / organisation"
            required
            minLength={2}
            maxLength={150}
            {...fields('company')}
          />
          <Input label="Location" maxLength={120} {...fields('location')} />
        </>
      )}
      {['education', 'experience'].includes(kind) && (
        <>
          <div className="form-grid">
            <Input
              label="Start month"
              type="month"
              max={new Date().toISOString().slice(0, 7)}
              {...fields('startDate')}
            />
            <Input
              label="End month"
              type="month"
              min={form.startDate || undefined}
              disabled={form.current}
              {...fields('endDate')}
            />
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.current}
              onChange={(event) =>
                setForm({
                  ...form,
                  current: event.target.checked,
                  endDate: event.target.checked ? '' : form.endDate,
                })
              }
            />
            {kind === 'education' ? 'I currently study here' : 'I currently work here'}
          </label>
        </>
      )}
      {kind === 'projects' && (
        <>
          <Input
            label="Project title"
            required
            minLength={2}
            maxLength={150}
            {...fields('title')}
          />
          <Input
            label="Project / repository URL"
            type="url"
            maxLength={1000}
            placeholder="https://..."
            {...fields('url')}
          />
          <Input
            label="Technologies used"
            maxLength={600}
            value={technologies}
            onChange={(event) => setTechnologies(event.target.value)}
            hint="Comma-separated. Up to 15 technologies, 40 characters each."
          />
        </>
      )}
      {kind === 'certifications' && (
        <>
          <Input
            label="Certification name"
            required
            minLength={2}
            maxLength={150}
            {...fields('name')}
          />
          <Input
            label="Issuing organisation"
            required
            minLength={2}
            maxLength={150}
            {...fields('issuer')}
          />
          <div className="form-grid">
            <Input label="Issue month" type="month" {...fields('issueDate')} />
            <Input
              label="Expiry month (optional)"
              type="month"
              min={form.issueDate || undefined}
              {...fields('expiryDate')}
            />
          </div>
          <Input label="Credential ID" maxLength={120} {...fields('credentialId')} />
          <Input
            label="Credential URL"
            type="url"
            maxLength={1000}
            placeholder="https://..."
            {...fields('credentialUrl')}
          />
        </>
      )}
      {kind !== 'certifications' && (
        <Textarea
          label={kind === 'projects' ? 'What did you build?' : 'Description (optional)'}
          required={kind === 'projects'}
          minLength={kind === 'projects' ? 10 : undefined}
          maxLength={kind === 'education' ? 1200 : 2000}
          {...fields('description')}
        />
      )}
      <Button className="btn-primary" type="submit">
        {submitLabel}
      </Button>
    </form>
  );
}
function monthLabel(value) {
  return value
    ? new Date(value + '-01T00:00:00Z').toLocaleDateString([], {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
}
export function EntrySummary({ kind, entry }) {
  const title =
    kind === 'education' ? entry.degree : kind === 'certifications' ? entry.name : entry.title;
  const subtitle =
    kind === 'education'
      ? entry.institution + (entry.fieldOfStudy ? ' · ' + entry.fieldOfStudy : '')
      : kind === 'experience'
        ? entry.company + (entry.location ? ' · ' + entry.location : '')
        : kind === 'certifications'
          ? entry.issuer
          : '';
  const url =
    kind === 'projects' ? entry.url : kind === 'certifications' ? entry.credentialUrl : '';
  return (
    <div className="career-entry-copy">
      <h3>{title}</h3>
      {subtitle && <p className="career-subtitle">{subtitle}</p>}
      {['education', 'experience'].includes(kind) &&
        (entry.startDate || entry.endDate || entry.current) && (
          <span className="career-dates">
            {monthLabel(entry.startDate)}
            {entry.startDate && (entry.current || entry.endDate) ? ' – ' : ''}
            {entry.current ? 'Present' : monthLabel(entry.endDate)}
          </span>
        )}
      {kind === 'certifications' && (
        <p className="career-dates">
          {entry.issueDate && 'Issued ' + monthLabel(entry.issueDate)}
          {entry.expiryDate && ' · Expires ' + monthLabel(entry.expiryDate)}
          {entry.credentialId && ' · Credential ' + entry.credentialId}
        </p>
      )}
      {entry.description && <p className="preserve-lines">{entry.description}</p>}
      {kind === 'projects' && entry.technologies?.length > 0 && (
        <div className="skill-tags">
          {entry.technologies.map((value) => (
            <span key={value}>{value}</span>
          ))}
        </div>
      )}
      {url && (
        <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} />
          {kind === 'projects' ? 'View project' : 'View credential'}
        </a>
      )}
    </div>
  );
}
export function CareerSections({ profile }) {
  const data = cleanProfile(profile);
  return (
    <div className="career-public-sections">
      {Object.entries(sections)
        .filter(([kind]) => data[kind].length)
        .map(([kind, section]) => {
          const Icon = section.icon;
          return (
            <section className="panel career-section" key={kind}>
              <div className="career-section-heading">
                <span className="feature-icon">
                  <Icon size={23} />
                </span>
                <h2>{section.title}</h2>
              </div>
              <div className="career-entry-list">
                {data[kind].map((entry, index) => (
                  <article className="career-read-entry" key={entry._id || index}>
                    <EntrySummary kind={kind} entry={entry} />
                  </article>
                ))}
              </div>
            </section>
          );
        })}
    </div>
  );
}
