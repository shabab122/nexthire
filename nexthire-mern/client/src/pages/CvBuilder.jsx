import { useState } from 'react';
import { FileText, Download, Save, Plus, Pencil, Trash2, Sparkles } from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { usePageTitle, useResource } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { Resource, Badge, useAction } from '../components/WorkspaceUI';
import {
  PageIntro,
  Input,
  Textarea,
  Select,
  Button,
  FormError,
  Modal,
  ConfirmDialog,
} from '../components/UI';
import { EntryForm, EntrySummary } from './CareerProfile';
const sections = {
  education: ['Education', 10],
  experience: ['Experience', 15],
  projects: ['Projects', 12],
  certifications: ['Certifications', 15],
};
export default function CvBuilder() {
  usePageTitle('CV builder & feedback');
  const source = useResource('/cv/draft');
  return (
    <>
      <PageIntro eyebrow="YOUR STORY, READY TO SHARE" title="A CV that sounds like you.">
        Build a private CV from your profile, edit it separately, and export a PDF. Your public
        profile and earlier applications stay as they are.
      </PageIntro>
      <Resource resource={source}>{({ draft }) => <CvEditor initial={draft} />}</Resource>
    </>
  );
}
function CvEditor({ initial }) {
  const [data, setData] = useState(structuredClone(initial.data)),
    [revision, setRevision] = useState(initial.__v),
    [snapshot, setSnapshot] = useState(JSON.stringify(initial.data));
  const [skillText, setSkillText] = useState(initial.data.skills.join(', '));
  const [editing, setEditing] = useState(null),
    [remove, setRemove] = useState(null),
    [importing, setImporting] = useState(false);
  const [jobDescription, setJobDescription] = useState(''),
    [useAI, setUseAI] = useState(false),
    [language, setLanguage] = useState('en'),
    [review, setReview] = useState(null);
  const action = useAction(),
    reviewAction = useAction(),
    setUser = useAuth((state) => state.setUser);
  const history = useResource('/cv/reviews');
  const dirty = JSON.stringify(data) !== snapshot,
    saved = revision >= 0 && !dirty;
  const update = (key, value) => setData((previous) => ({ ...previous, [key]: value }));
  async function save() {
    await action.run(
      () => api('/cv/draft', { method: 'PUT', body: { data, revision } }),
      (result) => {
        setRevision(result.draft.__v);
        setData(result.draft.data);
        setSkillText(result.draft.data.skills.join(', '));
        setSnapshot(JSON.stringify(result.draft.data));
      },
    );
  }
  return (
    <>
      <div className="panel cv-toolbar">
        <span className="cv-save-state">
          {dirty
            ? 'You have unsaved CV changes.'
            : revision < 0
              ? 'Save your first CV draft.'
              : 'Your CV draft is saved.'}
        </span>
        <div className="activity-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => setImporting(true)}>
            Import current profile
          </button>
          {saved ? (
            <a className="btn btn-secondary btn-sm" href={apiUrl('/cv/draft/pdf')}>
              <Download size={16} />
              Download PDF
            </a>
          ) : (
            <button className="btn btn-secondary btn-sm" disabled>
              <Download size={16} />
              Save before PDF export
            </button>
          )}
          <Button
            className="btn-primary btn-sm"
            loading={action.busy}
            disabled={!dirty && revision >= 0}
            onClick={save}
          >
            <Save size={16} />
            Save CV draft
          </Button>
        </div>
      </div>
      <FormError message={action.error} />
      <div className="cv-builder-layout">
        <div className="cv-edit-sections">
          <section className="panel stack-form">
            <div className="settings-card-heading">
              <span className="feature-icon">
                <FileText size={24} />
              </span>
              <div>
                <h2>Start with your introduction</h2>
                <p>Contact fields appear in your PDF.</p>
              </div>
            </div>
            <div className="form-grid">
              {[
                ['name', 'Full name', 80],
                ['headline', 'Professional headline', 160],
                ['email', 'Contact email', 254],
                ['phone', 'Contact phone', 40],
                ['location', 'Location', 100],
                ['website', 'Website', 1000],
              ].map(([key, label, max]) => (
                <Input
                  key={key}
                  label={label}
                  maxLength={max}
                  required={key === 'name'}
                  type={key === 'email' ? 'email' : key === 'website' ? 'url' : 'text'}
                  value={data[key] || ''}
                  onChange={(event) => update(key, event.target.value)}
                />
              ))}
            </div>
            <Textarea
              label="Profile summary"
              maxLength={2500}
              value={data.summary}
              onChange={(event) => update('summary', event.target.value)}
            />
            <Input
              label="CV skills"
              maxLength={1230}
              value={skillText}
              onChange={(event) => {
                setSkillText(event.target.value);
                update(
                  'skills',
                  event.target.value
                    .split(',')
                    .map((value) => value.trim())
                    .filter(Boolean),
                );
              }}
              hint="Up to 30 skills, separated by commas."
            />
            <Select
              label="PDF style"
              value={data.template}
              options={[
                { value: 'modern', label: 'Modern green' },
                { value: 'classic', label: 'Classic ink' },
              ]}
              onChange={(event) => update('template', event.target.value)}
            />
          </section>
          {Object.entries(sections).map(([kind, [label, limit]]) => (
            <section className="panel cv-section" key={kind}>
              <div className="workspace-section-heading">
                <div>
                  <h2>{label}</h2>
                  <p>
                    {data.career[kind].length} of {limit} entries
                  </p>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={data.career[kind].length >= limit}
                  onClick={() => setEditing({ kind, index: -1 })}
                >
                  <Plus size={16} />
                  Add
                </button>
              </div>
              {data.career[kind].length ? (
                data.career[kind].map((entry, index) => (
                  <article className="career-edit-entry" key={entry._id || index}>
                    <EntrySummary kind={kind} entry={entry} />
                    <div className="row-actions">
                      <button
                        className="icon-button"
                        aria-label={'Edit CV ' + kind + ' ' + (index + 1)}
                        onClick={() => setEditing({ kind, index, entry })}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-button danger-text"
                        aria-label={'Remove CV ' + kind + ' ' + (index + 1)}
                        onClick={() => setRemove({ kind, index })}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <p className="muted">Add the details you want in this CV.</p>
              )}
            </section>
          ))}
        </div>
        <aside className="cv-preview-wrap">
          <div className={'cv-preview cv-' + data.template}>
            <header>
              <h2>{data.name || 'Your name'}</h2>
              <p>{data.headline}</p>
              <small>
                {[data.email, data.phone, data.location, data.website].filter(Boolean).join(' · ')}
              </small>
            </header>
            {data.summary && (
              <section>
                <h3>Profile</h3>
                <p>{data.summary}</p>
              </section>
            )}
            {data.skills.length > 0 && (
              <section>
                <h3>Skills</h3>
                <p>{data.skills.join(' · ')}</p>
              </section>
            )}
            {Object.entries(sections)
              .filter(([kind]) => data.career[kind].length)
              .map(([kind, [label]]) => (
                <section key={kind}>
                  <h3>{label}</h3>
                  {data.career[kind].map((entry, index) => (
                    <div key={index}>
                      <EntrySummary kind={kind} entry={entry} />
                    </div>
                  ))}
                </section>
              ))}
          </div>
          <p className="field-hint">
            Live content preview. PDF page breaks adjust to the length of your CV.
          </p>
          <Button
            className="btn-secondary btn-block"
            disabled={!saved}
            loading={action.busy}
            onClick={() =>
              action.run(
                () => api('/cv/draft/use', { method: 'POST', body: { revision } }),
                (result) => setUser(result.user),
              )
            }
          >
            Use saved PDF for applications
          </Button>
        </aside>
      </div>
      <section className="panel cv-feedback-section">
        <div className="settings-card-heading">
          <span className="feature-icon">
            <Sparkles size={25} />
          </span>
          <div>
            <h2>A second look at your CV.</h2>
            <p>Review the saved draft. Suggestions are writing advice for you to check and edit.</p>
          </div>
        </div>
        <FormError message={reviewAction.error} />
        <div className="form-grid">
          <Textarea
            label="Target job description (optional)"
            maxLength={6000}
            value={jobDescription}
            onChange={(event) => setJobDescription(event.target.value)}
          />
          <div className="stack-form">
            <Select
              label="AI feedback language"
              value={language}
              options={[
                { value: 'en', label: 'English' },
                { value: 'bn', label: 'Bangla' },
              ]}
              onChange={(event) => setLanguage(event.target.value)}
            />
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={useAI}
                onChange={(event) => setUseAI(event.target.checked)}
              />
              Use local Ollama AI for this review
            </label>
            <p className="field-hint">
              Writing sections are sent to your configured local AI server. Name, contact email and
              phone are excluded. If AI is unavailable, the result is labelled Basic checklist.
            </p>
            <Button
              className="btn-primary"
              disabled={!saved}
              loading={reviewAction.busy}
              onClick={() =>
                reviewAction.run(
                  () =>
                    api('/cv/reviews', {
                      method: 'POST',
                      body: { revision, useAI, jobDescription, language },
                    }),
                  (result) => {
                    setReview(result.review);
                    history.refresh();
                  },
                )
              }
            >
              {useAI ? 'Review with local AI' : 'Run basic review'}
            </Button>
            {!saved && <small className="muted">Save your CV draft before reviewing.</small>}
          </div>
        </div>
        {review && (
          <ReviewResult review={review} onSummary={(summary) => update('summary', summary)} />
        )}
        <Resource resource={history}>
          {({ reviews }) =>
            reviews.length > 0 && (
              <details className="cv-review-history">
                <summary>Previous CV reviews</summary>
                {reviews.map((item) => (
                  <button className="text-link" key={item._id} onClick={() => setReview(item)}>
                    {new Date(item.createdAt).toLocaleString()} ·{' '}
                    {item.mode === 'ollama' ? 'Local AI' : 'Basic checklist'}
                  </button>
                ))}
              </details>
            )
          }
        </Resource>
      </section>
      {editing && (
        <Modal title={'Edit CV ' + sections[editing.kind][0]} onClose={() => setEditing(null)}>
          <EntryForm
            kind={editing.kind}
            entry={editing.entry}
            submitLabel="Apply to CV draft"
            onSave={(entry) => {
              setData((previous) => ({
                ...previous,
                career: {
                  ...previous.career,
                  [editing.kind]:
                    editing.index < 0
                      ? [...previous.career[editing.kind], entry]
                      : previous.career[editing.kind].map((old, index) =>
                          index === editing.index ? entry : old,
                        ),
                },
              }));
              setEditing(null);
            }}
          />
        </Modal>
      )}
      {remove && (
        <ConfirmDialog
          title="Remove this CV entry?"
          description="This changes your CV draft only. Save the draft to apply it."
          label="Remove entry"
          onClose={() => setRemove(null)}
          onConfirm={async () =>
            setData((previous) => ({
              ...previous,
              career: {
                ...previous.career,
                [remove.kind]: previous.career[remove.kind].filter(
                  (_, index) => index !== remove.index,
                ),
              },
            }))
          }
        />
      )}
      {importing && (
        <ConfirmDialog
          title="Import your current profile?"
          description="This replaces the content in this CV draft. Your profile and submitted applications stay unchanged. Save the CV draft when ready."
          label="Import profile"
          onClose={() => setImporting(false)}
          onConfirm={async () => {
            const result = await api('/cv/profile-source');
            setData(result.data);
            setSkillText(result.data.skills.join(', '));
          }}
        />
      )}
    </>
  );
}
function ReviewResult({ review, onSummary }) {
  return (
    <div className="cv-review-result">
      <Badge status={review.mode === 'ollama' ? 'verified' : 'neutral'}>
        {review.mode === 'ollama' ? 'Local AI · ' + review.model : 'Basic checklist'}
      </Badge>
      {review.fallbackReason && <p className="notice">{review.fallbackReason}</p>}
      <p>{review.report.overview}</p>
      {review.report.strengths.length > 0 && (
        <>
          <h3>What’s working</h3>
          <ul>
            {review.report.strengths.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </ul>
        </>
      )}
      {review.report.improvements.length > 0 && (
        <>
          <h3>What to improve</h3>
          <div className="cv-improvements">
            {review.report.improvements.map((item, index) => (
              <article key={index}>
                <strong>{item.section}</strong>
                <p>{item.issue}</p>
                <p>{item.suggestion}</p>
              </article>
            ))}
          </div>
        </>
      )}
      {review.report.questions.length > 0 && (
        <>
          <h3>Details to check</h3>
          <ul>
            {review.report.questions.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </ul>
        </>
      )}
      {review.report.suggestedSummary && (
        <div className="suggested-summary">
          <h3>Suggested summary</h3>
          <p>{review.report.suggestedSummary}</p>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onSummary(review.report.suggestedSummary)}
          >
            Use in draft
          </button>
          <small>Check the facts before saving.</small>
        </div>
      )}
    </div>
  );
}
