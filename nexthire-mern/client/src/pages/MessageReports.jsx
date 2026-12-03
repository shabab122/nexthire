import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { api } from '../lib/api';
import { usePageTitle, useResource, useSafePage } from '../lib/hooks';
import { Resource, Badge, useAction } from '../components/WorkspaceUI';
import {
  PageIntro,
  Select,
  Textarea,
  Button,
  FormError,
  EmptyState,
  Pagination,
} from '../components/UI';
export default function MessageReports() {
  usePageTitle('Message reports');
  const [params, setParams] = useSearchParams();
  const resource = useResource('/messaging/reports?' + params.toString());
  useSafePage(resource.data?.pagination, setParams);
  return (
    <>
      <PageIntro eyebrow="KEEP CONVERSATIONS RESPECTFUL" title="Message reports.">
        Review reported messages and record your decision. Account suspension remains available in
        People & accounts.
      </PageIntro>
      <div className="panel activity-toolbar">
        <Select
          label="Report status"
          value={params.get('status') || ''}
          onChange={(event) => setParams(event.target.value ? { status: event.target.value } : {})}
          options={[{ value: '', label: 'All reports' }, 'open', 'resolved', 'dismissed']}
        />
        <Link className="btn btn-secondary btn-sm" to="/admin/users">
          People & accounts
        </Link>
      </div>
      <Resource resource={resource}>
        {({ reports, pagination }) =>
          reports.length ? (
            <>
              <div className="activity-card-list">
                {reports.map((report) => (
                  <ReportCard key={report._id} report={report} onUpdated={resource.refresh} />
                ))}
              </div>
              <Pagination
                pagination={pagination}
                onPage={(page) => {
                  const next = new URLSearchParams(params);
                  next.set('page', page);
                  setParams(next);
                }}
              />
            </>
          ) : (
            <div className="panel">
              <EmptyState
                icon={Flag}
                title="No reports in this view."
                description="Reported conversation messages will appear here."
              />
            </div>
          )
        }
      </Resource>
    </>
  );
}
function ReportCard({ report, onUpdated }) {
  const [note, setNote] = useState(''),
    action = useAction();
  return (
    <article className="panel message-report-card">
      <div className="activity-card-heading">
        <div>
          <h2>{report.reason}</h2>
          <p>
            {report.conversation?.job?.title} · {report.conversation?.job?.company}
          </p>
        </div>
        <Badge status={report.status}>{report.status}</Badge>
      </div>
      <p className="muted">
        Reported by {report.reporter?.name} · {new Date(report.createdAt).toLocaleString()}
      </p>
      <p className="muted">
        Participants: {report.conversation?.candidate?.name} and{' '}
        {report.conversation?.recruiter?.name}
      </p>
      <p className="muted">
        Reported message from {report.message?.sender?.name || 'Unavailable account'}
      </p>
      <blockquote className="reported-message">
        {report.message?.text || 'Message unavailable'}
      </blockquote>
      <p className="preserve-lines">{report.details}</p>
      <FormError message={action.error} />
      {report.status === 'open' ? (
        <div className="stack-form">
          <Textarea
            label="Administrator review note"
            required
            minLength={5}
            maxLength={1500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="activity-actions">
            {['resolved', 'dismissed'].map((status) => (
              <Button
                key={status}
                className={status === 'resolved' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                loading={action.busy}
                disabled={note.trim().length < 5}
                onClick={() =>
                  action.run(
                    () =>
                      api('/messaging/reports/' + report._id, {
                        method: 'PATCH',
                        body: { status, adminNote: note },
                      }),
                    onUpdated,
                  )
                }
              >
                {status === 'resolved' ? 'Resolve report' : 'Dismiss report'}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className="notice">
          <span>
            {report.adminNote}
            <small>Reviewed by {report.reviewedBy?.name || 'Administrator'}</small>
          </span>
        </div>
      )}
    </article>
  );
}
