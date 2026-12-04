import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, CheckCheck, SlidersHorizontal, Mail, BriefcaseBusiness, Users } from 'lucide-react';
import { usePageTitle, useResource, useSafePage } from '../lib/hooks';
import { api } from '../lib/api';
import { useNotifications } from '../store/notifications';
import { PageIntro, Button, FormError, Select, Pagination, EmptyState } from '../components/UI';
import { Badge, Resource, useAction } from '../components/WorkspaceUI';

export default function Notifications() {
  usePageTitle('Notifications');
  const [params, setParams] = useSearchParams();
  const resource = useResource('/notifications?' + params.toString());
  const preferences = useResource('/notifications/preferences');
  const refreshCount = useNotifications((state) => state.refresh);
  const [settings, setSettings] = useState(false);
  const action = useAction();
  useSafePage(resource.data?.pagination, setParams);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') resource.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [resource.refresh]);
  const changed = async () => {
    resource.refresh();
    await refreshCount();
  };
  function filter(key, value) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    next.delete('page');
    setParams(next);
  }
  return (
    <>
      <PageIntro
        eyebrow="STAY CLOSE TO WHAT’S NEXT"
        title="A little update. A new possibility."
        action={
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setSettings(!settings)}
            aria-expanded={settings}
          >
            <SlidersHorizontal size={16} />
            Email preferences
          </button>
        }
      >
        Your applications, interviews, messages, job alerts and connections in one place.
      </PageIntro>
      {settings && (
        <Resource resource={preferences}>
          {({ preferences: value }) => <EmailPreferences preferences={value} />}
        </Resource>
      )}
      <div className="notification-toolbar panel">
        <div className="notification-tabs">
          <button
            className={!params.get('unread') ? 'active' : ''}
            onClick={() => filter('unread', '')}
          >
            All activity
          </button>
          <button
            className={params.get('unread') ? 'active' : ''}
            onClick={() => filter('unread', 'true')}
          >
            Unread <Badge status="neutral">{resource.data?.unread || 0}</Badge>
          </button>
        </div>
        <Select
          label="Activity type"
          value={params.get('group') || ''}
          onChange={(event) => filter('group', event.target.value)}
          options={[
            { value: '', label: 'Everything' },
            { value: 'applications', label: 'Applications' },
            { value: 'connections', label: 'Connections' },
            { value: 'interviews', label: 'Interviews' },
            { value: 'messages', label: 'Messages' },
            { value: 'jobs', label: 'Job alerts' },
            { value: 'billing', label: 'Billing' },
          ]}
        />
        <Button
          className="btn-secondary btn-sm"
          loading={action.busy}
          disabled={!resource.data?.unread}
          onClick={() =>
            action.run(() => api('/notifications/read-all', { method: 'POST' }), changed)
          }
        >
          <CheckCheck size={17} />
          Mark all read
        </Button>
      </div>
      <FormError message={action.error} />
      <Resource resource={resource}>
        {({ notifications, pagination }) =>
          notifications.length ? (
            <>
              <div className="notification-list">
                {notifications.map((item) => (
                  <article
                    className={'panel notification-card ' + (!item.readAt ? 'is-unread' : '')}
                    key={item._id}
                  >
                    <span className="feature-icon">
                      {item.group === 'applications' ? (
                        <BriefcaseBusiness size={22} />
                      ) : (
                        <Users size={22} />
                      )}
                    </span>
                    <div className="notification-copy">
                      <h2>
                        <Link
                          to={item.actionUrl}
                          onClick={() => {
                            if (!item.readAt)
                              action.run(
                                () =>
                                  api('/notifications/' + item._id + '/read', { method: 'PATCH' }),
                                changed,
                              );
                          }}
                        >
                          {item.title}
                        </Link>
                      </h2>
                      <p>{item.message}</p>
                      <time dateTime={item.createdAt}>
                        {new Date(item.createdAt).toLocaleString([], {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </time>
                    </div>
                    {!item.readAt && (
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={action.busy}
                        onClick={() =>
                          action.run(
                            () => api('/notifications/' + item._id + '/read', { method: 'PATCH' }),
                            changed,
                          )
                        }
                      >
                        Mark read
                      </button>
                    )}
                  </article>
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
                icon={Bell}
                title="You’re all caught up."
                description="New applications, hiring updates and connection activity will appear here."
              />
            </div>
          )
        }
      </Resource>
    </>
  );
}
function EmailPreferences({ preferences }) {
  const [form, setForm] = useState(preferences);
  const action = useAction();
  return (
    <form
      className="panel email-preferences stack-form"
      onSubmit={async (event) => {
        event.preventDefault();
        await action.run(() => api('/notifications/preferences', { method: 'PUT', body: form }));
      }}
    >
      <div className="settings-card-heading">
        <span className="feature-icon">
          <Mail size={23} />
        </span>
        <div>
          <h2>The updates you want.</h2>
          <p>Choose which activity emails you receive. Your in-app activity stays available.</p>
        </div>
      </div>
      <FormError message={action.error} />
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={form.applicationEmails}
          onChange={(event) => setForm({ ...form, applicationEmails: event.target.checked })}
        />
        Application and hiring updates
      </label>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={form.connectionEmails}
          onChange={(event) => setForm({ ...form, connectionEmails: event.target.checked })}
        />
        Connection requests and acceptances
      </label>
      {[
        ['interviewEmails', 'Interview invitations, responses and reminders'],
        ['messageEmails', 'New conversation messages'],
        ['jobAlertEmails', 'New matches for saved job searches'],
        ['billingEmails', 'Payment confirmations and pass renewal reminders'],
      ].map(([key, label]) => (
        <label className="checkbox-label" key={key}>
          <input
            type="checkbox"
            checked={form[key] !== false}
            onChange={(event) => setForm({ ...form, [key]: event.target.checked })}
          />
          {label}
        </label>
      ))}
      <Button className="btn-primary btn-sm" type="submit" loading={action.busy}>
        Save email preferences
      </Button>
    </form>
  );
}
