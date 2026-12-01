import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { api } from '../lib/api';
import { useResource } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { Modal, Select, Textarea, FormError, Button } from './UI';
import { Badge, useAction } from './WorkspaceUI';

export default function JobReport({ job }) {
  const user = useAuth((state) => state.user);
  const location = useLocation();
  const resource = useResource(
    user && user.role !== 'admin' ? '/jobs/' + job._id + '/report' : null,
  );
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ reason: 'scam', details: '' });
  const action = useAction();
  if (user?.role === 'admin' || job.recruiter === user?._id) return null;
  return (
    <div className="job-report-box">
      <Flag size={19} />
      <div>
        <strong>Something doesn’t look right?</strong>
        {resource.data?.report ? (
          <>
            <p>Your report is with our review team.</p>
            <Badge status={resource.data.report.status}>{resource.data.report.status}</Badge>
            {resource.data.report.adminNote && <p>{resource.data.report.adminNote}</p>}
          </>
        ) : (
          <>
            <p>Help keep opportunities safe for everyone.</p>
            {user ? (
              <button
                className="text-link"
                disabled={resource.loading}
                onClick={() => setOpen(true)}
              >
                Report this job
              </button>
            ) : (
              <Link className="text-link" to="/login" state={{ from: location.pathname }}>
                Sign in to report this job
              </Link>
            )}
          </>
        )}
      </div>
      {open && (
        <Modal title="Report this opportunity" onClose={() => setOpen(false)} busy={action.busy}>
          <p className="muted">
            Tell us what concerns you about {job.title}. Your identity will not be shared with the
            recruiter.
          </p>
          <form
            className="stack-form"
            onSubmit={async (event) => {
              event.preventDefault();
              await action.run(
                () => api('/jobs/' + job._id + '/report', { method: 'POST', body: form }),
                () => {
                  setOpen(false);
                  resource.refresh();
                },
              );
            }}
          >
            <FormError message={action.error} />
            <Select
              label="Reason for reporting"
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
              options={[
                { value: 'scam', label: 'Scam or payment request' },
                { value: 'misleading', label: 'Misleading or inaccurate information' },
                { value: 'discrimination', label: 'Discriminatory content' },
                { value: 'other', label: 'Another concern' },
              ]}
            />
            <Textarea
              label="What happened?"
              required
              minLength={20}
              maxLength={2000}
              value={form.details}
              onChange={(event) => setForm({ ...form, details: event.target.value })}
              placeholder="Share enough detail to help our administrators review this job."
              hint="20–2,000 characters. Avoid confidential personal information."
            />
            <Button className="btn-primary" type="submit" loading={action.busy}>
              Submit report
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
