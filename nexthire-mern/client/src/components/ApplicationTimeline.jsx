import { Check, Clock3, Download, ExternalLink } from 'lucide-react';
import { fileUrl } from '../lib/api';
import { statusLabel } from '../lib/format';

export function ResumeLink({ application, label, className = 'btn btn-secondary btn-sm' }) {
  const uploaded = application?.resumeFile?.fileId;
  const url = uploaded ? fileUrl(application.resumeFile.fileId) : application?.resumeUrl;
  if (!url) return <span className="muted">No CV is attached to this record.</span>;
  return (
    <a className={className} href={url} target="_blank" rel="noopener noreferrer">
      {uploaded ? <Download size={16} /> : <ExternalLink size={16} />}
      {label || (uploaded ? 'Download submitted CV' : 'Open submitted resume')}
    </a>
  );
}
export default function ApplicationTimeline({ application }) {
  const history = application?.history || [];
  return (
    <section className="application-timeline" aria-label="Application status history">
      <h3>Every step, in one place.</h3>
      {history.length ? (
        <ol>
          {history.map((entry, index) => (
            <li
              key={entry._id || index}
              className={index === history.length - 1 ? 'is-latest' : ''}
            >
              <span className="timeline-marker" aria-hidden="true">
                {index === history.length - 1 ? <Clock3 size={14} /> : <Check size={14} />}
              </span>
              <div>
                <strong>{statusLabel(entry.to)}</strong>
                {entry.source === 'legacy' && <span className="legacy-label">Imported record</span>}
                {entry.at && (
                  <time dateTime={entry.at}>
                    {new Date(entry.at).toLocaleString([], {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </time>
                )}
                {entry.actor?.name && <small>Updated by {entry.actor.name}</small>}
                {entry.note && <p className="preserve-lines">{entry.note}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">
          Earlier status changes were not recorded. New changes will appear here.
        </p>
      )}
    </section>
  );
}
