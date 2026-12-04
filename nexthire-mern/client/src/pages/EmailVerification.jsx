import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import { useResource, usePageTitle } from '../lib/hooks';
import { Resource, Badge, useAction } from '../components/WorkspaceUI';
import { PageIntro, Button, FormError } from '../components/UI';
export function EmailSettings() {
  usePageTitle('Email verification');
  const status = useResource('/auth/email-verification'),
    refreshUser = useAuth((state) => state.refresh),
    action = useAction();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <PageIntro eyebrow="ONE SMALL CHECK FOR YOUR ACCOUNT" title="Confirm your email.">
        Verify ownership of your account email. This is separate from recruiter verification.
      </PageIntro>
      <Resource resource={status}>
        {(data) => {
          const wait = data.canResendAt
            ? Math.max(0, Math.ceil((new Date(data.canResendAt) - now) / 1000))
            : 0;
          return (
            <section className="panel email-verification-card">
              <span className="feature-icon">
                {data.verified ? <MailCheck size={29} /> : <Mail size={29} />}
              </span>
              <h2>{data.email}</h2>
              <Badge status={data.verified ? 'verified' : 'neutral'}>
                {data.verified ? 'Email verified' : 'Not yet verified'}
              </Badge>
              <p>
                {data.verified
                  ? 'Ownership was confirmed on ' + new Date(data.verifiedAt).toLocaleString() + '.'
                  : 'We will send a private, single-use link. It expires after 24 hours; sending another link replaces the old one.'}
              </p>
              <FormError message={action.error} />
              <div className="activity-actions">
                {!data.verified && (
                  <Button
                    className="btn-primary"
                    loading={action.busy}
                    disabled={wait > 0}
                    onClick={() =>
                      action.run(
                        () => api('/auth/email-verification/resend', { method: 'POST' }),
                        status.refresh,
                      )
                    }
                  >
                    {wait ? 'Request again in ' + wait + 's' : 'Send verification email'}
                  </Button>
                )}
                <Button
                  className="btn-secondary"
                  loading={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      await refreshUser();
                      status.refresh();
                    })
                  }
                >
                  Refresh verification status
                </Button>
              </div>
              <p className="field-hint">
                For new registrations, activity emails start after verification. In-app activity
                remains available. Existing accounts retain their working access while they confirm
                ownership.
              </p>
            </section>
          );
        }}
      </Resource>
    </>
  );
}
export default function VerifyEmail() {
  usePageTitle('Verify email');
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || '',
  );
  const [done, setDone] = useState(false),
    action = useAction(),
    user = useAuth((state) => state.user),
    refresh = useAuth((state) => state.refresh);
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return (
    <div className="container page-shell">
      <div className="panel verify-email-page">
        <span className="feature-icon">
          <ShieldCheck size={30} />
        </span>
        <h1>{done ? 'Your email is confirmed.' : 'One last step: confirm your email.'}</h1>
        <p>
          {done
            ? 'Return to your account. This link does not sign you in on another device.'
            : 'Choose the button below to confirm ownership. Opening the page alone does not use the link.'}
        </p>
        <FormError message={action.error} />
        {!done &&
          (/^[a-f0-9]{64}$/.test(token) ? (
            <Button
              className="btn-primary"
              loading={action.busy}
              onClick={() =>
                action.run(
                  () =>
                    api('/auth/email-verification/confirm', { method: 'POST', body: { token } }),
                  async () => {
                    setDone(true);
                    if (user) await refresh();
                  },
                )
              }
            >
              Verify my email
            </Button>
          ) : (
            <FormError message="This verification link is incomplete. Request a fresh link from your account." />
          ))}
        <Link
          className="btn btn-secondary"
          to={user ? (user.role === 'admin' ? '/admin/email' : '/dashboard/email') : '/login'}
        >
          {user ? 'Back to email settings' : 'Sign in'}
        </Link>
      </div>
    </div>
  );
}
export function EmailStatusCard() {
  const user = useAuth((state) => state.user);
  return (
    <div className="panel profile-email-status">
      <MailCheck size={24} />
      <div>
        <strong>
          {user.emailVerifiedAt ? 'Email ownership confirmed' : 'Confirm your account email'}
        </strong>
        <p>{user.email}</p>
      </div>
      <Link
        className="btn btn-secondary btn-sm"
        to={user.role === 'admin' ? '/admin/email' : '/dashboard/email'}
      >
        {user.emailVerifiedAt ? 'Email settings' : 'Verify email'}
      </Link>
    </div>
  );
}
