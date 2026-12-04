import { useState } from 'react';
import { ShieldCheck, Database, Download, CheckCircle2, Activity, LockKeyhole } from 'lucide-react';
import { usePageTitle } from '../lib/hooks';
import { useLiveResource } from '../lib/activity-hooks';
import { api, apiUrl } from '../lib/api';
import { Resource, Badge, useAction, PasswordInput } from '../components/WorkspaceUI';
import {
  PageIntro,
  Button,
  FormError,
  Input,
  Textarea,
  Select,
  Modal,
  Pagination,
} from '../components/UI';
export default function Operations() {
  usePageTitle('Operations & recovery');
  const status = useLiveResource('/operations/status', 10000),
    backups = useLiveResource('/operations/backups', 10000);
  const [state, setState] = useState('open'),
    [page, setPage] = useState(1),
    [unlocking, setUnlocking] = useState(false);
  const errors = useLiveResource('/operations/errors?state=' + state + '&page=' + page, 15000);
  const action = useAction(),
    unlocked = status.data?.backupUnlocked;
  const refresh = () => {
    status.refresh();
    backups.refresh();
    errors.refresh();
  };
  return (
    <>
      <PageIntro
        eyebrow="KEEP THE WORK SAFE AND VISIBLE"
        title="Operations & recovery."
        action={
          <button className="btn btn-secondary btn-sm" onClick={refresh}>
            Refresh status
          </button>
        }
      >
        Encrypted recovery copies, background delivery health and grouped errors. Backup actions
        require a recent password confirmation.
      </PageIntro>
      <Resource resource={status}>
        {(data) => (
          <>
            {data.maintenance && (
              <div className="notice">
                A backup snapshot is in progress. Writes briefly pause; retry changes after it
                finishes.
              </div>
            )}
            <div className="operations-status-grid">
              {[
                ['Database', data.database, Database],
                ['Open error groups', data.errors.open, Activity],
                ['Pending activity emails', data.queues.pendingMail, ShieldCheck],
                ['Pending paid activations', data.queues.pendingActivations, CheckCircle2],
              ].map(([label, value, Icon]) => (
                <div className="panel operation-status" key={label}>
                  <Icon size={22} />
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <section className="panel operations-backup">
              <div className="workspace-section-heading">
                <div>
                  <h2>Encrypted backups</h2>
                  <p>
                    {data.backup.configured
                      ? 'Recovery key configured · key ID ' + data.backup.keyId
                      : 'Configure the recovery key with npm run setup.'}
                  </p>
                </div>
                <Badge status={unlocked ? 'verified' : 'neutral'}>
                  {unlocked ? 'Backup actions unlocked' : 'Locked'}
                </Badge>
              </div>
              <p className="muted">
                Archives include application data and private CV files. Downloads stay encrypted.
                Keep the recovery key separately; it is never displayed here.
              </p>
              <FormError message={action.error} />
              <div className="activity-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => setUnlocking(true)}>
                  <LockKeyhole size={16} />
                  Confirm password
                </button>
                <Button
                  className="btn-primary btn-sm"
                  disabled={!unlocked || !data.backup.configured}
                  loading={action.busy}
                  onClick={() =>
                    action.run(() => api('/operations/backups', { method: 'POST' }), refresh)
                  }
                >
                  Create encrypted backup
                </Button>
              </div>
              <Resource resource={backups}>
                {({ backups: items }) =>
                  items.length ? (
                    <div className="backup-list">
                      {items.map((item) => (
                        <article className="backup-row" key={item._id}>
                          <div>
                            <strong>{new Date(item.createdAt).toLocaleString()}</strong>
                            <span>
                              {item.kind} ·{' '}
                              {item.bytes
                                ? (item.bytes / 1048576).toFixed(2) + ' MB'
                                : 'Size pending'}{' '}
                              · {item.status}
                            </span>
                            {item.verifiedAt && (
                              <small>Verified {new Date(item.verifiedAt).toLocaleString()}</small>
                            )}
                            {item.errorCode && <small>{item.errorCode}</small>}
                          </div>
                          <div className="activity-actions">
                            {item.status === 'ready' && (
                              <>
                                {unlocked ? (
                                  <a
                                    className="btn btn-secondary btn-sm"
                                    href={apiUrl('/operations/backups/' + item._id + '/download')}
                                  >
                                    <Download size={15} />
                                    Download encrypted
                                  </a>
                                ) : (
                                  <button className="btn btn-secondary btn-sm" disabled>
                                    Unlock to download
                                  </button>
                                )}
                                <Button
                                  className="btn-secondary btn-sm"
                                  disabled={!unlocked}
                                  loading={action.busy}
                                  onClick={() =>
                                    action.run(
                                      () =>
                                        api('/operations/backups/' + item._id + '/verify', {
                                          method: 'POST',
                                        }),
                                      refresh,
                                    )
                                  }
                                >
                                  Verify archive
                                </Button>
                              </>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">No backup has been created yet.</p>
                  )
                }
              </Resource>
              <BackupSchedule
                key={data.backup.intervalHours + ':' + data.backup.retention}
                backup={data.backup}
                unlocked={unlocked}
                onSaved={refresh}
              />
              <details className="restore-help">
                <summary>Restore into a new database</summary>
                <p>
                  Use the included backup:restore command with an encrypted archive and a new, empty
                  database name. The tool rejects the active/source database and any non-empty
                  target. It authenticates the archive before inserting documents.
                </p>
                <p>
                  Instructions are in docs/OPERATIONS.md. Verify the restored database before
                  switching your application to it. Stop any separate scripts or external writers
                  during recovery.
                </p>
              </details>
            </section>
            <section className="panel worker-health">
              <h2>Background services</h2>
              <dl>
                <div>
                  <dt>API uptime</dt>
                  <dd>{Math.floor(data.uptimeSeconds / 60)} minutes</dd>
                </div>
                <div>
                  <dt>Payment environment</dt>
                  <dd>{data.services.billingMode}</dd>
                </div>
                <div>
                  <dt>Local AI configuration</dt>
                  <dd>{data.services.localAIEnabled ? data.services.model : 'Disabled'}</dd>
                </div>
                <div>
                  <dt>Failed email attempts</dt>
                  <dd>{data.queues.failedMail}</dd>
                </div>
              </dl>
            </section>
          </>
        )}
      </Resource>
      <section className="panel operations-errors">
        <div className="workspace-section-heading">
          <div>
            <h2>Grouped operational errors</h2>
            <p>
              Codes and route patterns are stored; request bodies, credentials and raw query strings
              are excluded.
            </p>
          </div>
          <Select
            label="Error state"
            value={state}
            onChange={(event) => {
              setState(event.target.value);
              setPage(1);
            }}
            options={['open', 'resolved']}
          />
        </div>
        <Resource resource={errors}>
          {({ events, pagination }) => (
            <>
              {events.length ? (
                events.map((event) => (
                  <ErrorGroup
                    key={event._id + String(event.resolvedAt)}
                    event={event}
                    onSaved={refresh}
                  />
                ))
              ) : (
                <p className="muted">No error groups in this view.</p>
              )}
              <Pagination pagination={pagination} onPage={setPage} />
            </>
          )}
        </Resource>
      </section>
      {unlocking && (
        <Modal title="Confirm backup access" onClose={() => setUnlocking(false)}>
          <ConfirmAccess
            onDone={() => {
              setUnlocking(false);
              status.refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
function ConfirmAccess({ onDone }) {
  const [password, setPassword] = useState(''),
    action = useAction();
  return (
    <form
      className="stack-form"
      onSubmit={async (event) => {
        event.preventDefault();
        await action.run(
          () => api('/operations/reauth', { method: 'POST', body: { password } }),
          () => {
            setPassword('');
            onDone();
          },
        );
      }}
    >
      <p className="muted">
        Confirm your current account password to unlock encrypted backup actions for five minutes.
      </p>
      <FormError message={action.error} />
      <PasswordInput
        label="Current administrator password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Button className="btn-primary" type="submit" loading={action.busy}>
        Confirm access
      </Button>
    </form>
  );
}
function BackupSchedule({ backup, unlocked, onSaved }) {
  const [interval, setIntervalValue] = useState(backup.intervalHours),
    [retention, setRetention] = useState(backup.retention),
    action = useAction();
  return (
    <form
      className="backup-schedule stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        action.run(
          () =>
            api('/operations/settings', {
              method: 'PUT',
              body: { backupIntervalHours: Number(interval), retention: Number(retention) },
            }),
          onSaved,
        );
      }}
    >
      <h3>Automatic backups</h3>
      <div className="form-grid">
        <Select
          label="Backup interval"
          value={String(interval)}
          onChange={(event) => setIntervalValue(event.target.value)}
          options={[
            { value: '0', label: 'Off' },
            { value: '6', label: 'Every 6 hours' },
            { value: '12', label: 'Every 12 hours' },
            { value: '24', label: 'Every day' },
            { value: '168', label: 'Every week' },
          ]}
        />
        <Input
          label="Completed archives to retain"
          type="number"
          min={2}
          max={30}
          required
          value={retention}
          onChange={(event) => setRetention(event.target.value)}
        />
      </div>
      <p className="field-hint">
        After a new backup completes, older archives beyond this count are removed. Scheduling
        requires the API process and a persistent private backup disk.
      </p>
      <FormError message={action.error} />
      <Button
        className="btn-secondary btn-sm"
        type="submit"
        loading={action.busy}
        disabled={!unlocked}
      >
        Save backup schedule
      </Button>
    </form>
  );
}
function ErrorGroup({ event, onSaved }) {
  const [note, setNote] = useState(''),
    action = useAction();
  return (
    <article className="error-group">
      <div className="activity-card-heading">
        <div>
          <h3>{event.code}</h3>
          <p>
            {event.method} {event.source} · HTTP {event.status}
          </p>
        </div>
        <Badge status="neutral">{event.count} occurrences</Badge>
      </div>
      <p className="muted">
        First {new Date(event.firstSeen).toLocaleString()} · Latest{' '}
        {new Date(event.lastSeen).toLocaleString()}
      </p>
      <p className="field-hint">
        Latest request reference: {event.lastRequestId || 'Background task'}
      </p>
      {event.resolvedAt ? (
        <p>{event.reviewNote}</p>
      ) : (
        <div className="stack-form">
          <Textarea
            label="Review note"
            minLength={5}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <FormError message={action.error} />
          <Button
            className="btn-secondary btn-sm"
            loading={action.busy}
            disabled={note.trim().length < 5}
            onClick={() =>
              action.run(
                () => api('/operations/errors/' + event._id, { method: 'PATCH', body: { note } }),
                onSaved,
              )
            }
          >
            Mark reviewed
          </Button>
        </div>
      )}
    </article>
  );
}
