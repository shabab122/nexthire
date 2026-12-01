import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck, MailCheck, Check, LockKeyhole } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { usePageTitle } from '../lib/hooks';
import { Input, Button, FormError, PageIntro } from '../components/UI';
import { PasswordInput, useAction } from '../components/WorkspaceUI';

export default function PasswordRecovery({ mode = 'forgot' }) {
  const reset = mode === 'reset';
  usePageTitle(reset ? 'Reset password' : 'Forgot password');
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || '',
  );
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  const [form, setForm] = useState({ email: '', password: '', confirm: '' });
  const [done, setDone] = useState(false);
  const action = useAction();
  const setUser = useAuth((state) => state.setUser);
  async function submit(event) {
    event.preventDefault();
    if (reset && form.password !== form.confirm) {
      action.setError('The two passwords do not match.');
      return;
    }
    await action.run(
      () =>
        api('/auth/' + (reset ? 'reset-password' : 'forgot-password'), {
          method: 'POST',
          body: reset ? { token, password: form.password } : { email: form.email },
        }),
      () => {
        setDone(true);
        if (reset) setUser(null);
      },
    );
  }
  return (
    <section className="recovery-page">
      <div className="container recovery-layout">
        <div className="recovery-story">
          <span className="eyebrow">A LITTLE HELP, WHEN YOU NEED IT</span>
          <h1>
            A fresh start.
            <br />
            <em>Same ambition.</em>
          </h1>
          <p>Get back to the people, possibilities and work waiting for you.</p>
          <div className="recovery-trust">
            <ShieldCheck size={24} />
            <div>
              <strong>Your account, protected.</strong>
              <span>Private links. A password only you know.</span>
            </div>
          </div>
        </div>
        <div className="panel recovery-card">
          <span className="feature-icon">
            {done ? <MailCheck size={28} /> : <KeyRound size={28} />}
          </span>
          <span className="eyebrow">ACCOUNT RECOVERY</span>
          <h2>
            {done
              ? reset
                ? 'You’re ready to return.'
                : 'Check your inbox.'
              : reset
                ? 'Choose a new password.'
                : 'Forgot your password?'}
          </h2>
          <p>
            {done
              ? reset
                ? 'Your password is updated and previous sessions are signed out.'
                : 'If an active account matches your email, you’ll receive a reset link. Check spam too. You can request another link after one minute.'
              : reset
                ? 'Make it unique. Use at least 8 characters. This link can be used once and expires after 15 minutes.'
                : 'It happens. Enter your account email and we’ll help you get back in.'}
          </p>
          {done ? (
            <Link className="btn btn-primary btn-block" to="/login">
              Back to sign in
            </Link>
          ) : reset && !/^[a-f0-9]{64}$/.test(token) ? (
            <div className="stack-form">
              <FormError message="This reset link is incomplete. Please request a new one." />
              <Link className="btn btn-primary" to="/forgot-password">
                Request a new link
              </Link>
            </div>
          ) : (
            <form className="stack-form" onSubmit={submit}>
              <FormError message={action.error} />
              {reset ? (
                <>
                  <PasswordInput
                    label="New password"
                    minLength={8}
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                  />
                  <PasswordInput
                    label="Confirm new password"
                    minLength={8}
                    value={form.confirm}
                    onChange={(event) => setForm({ ...form, confirm: event.target.value })}
                  />
                </>
              ) : (
                <Input
                  label="Email address"
                  type="email"
                  required
                  autoComplete="email"
                  maxLength={254}
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
              )}
              <Button className="btn-primary btn-block" loading={action.busy} type="submit">
                {reset ? 'Save new password' : 'Send reset link'}
              </Button>
              <Link className="recovery-back" to="/login">
                Back to sign in
              </Link>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
export function SecuritySettings() {
  usePageTitle('Account security');
  const navigate = useNavigate();
  const setUser = useAuth((state) => state.setUser);
  const [form, setForm] = useState({ currentPassword: '', password: '', confirm: '' });
  const action = useAction();
  async function submit(event) {
    event.preventDefault();
    if (form.password !== form.confirm) {
      action.setError('The two new passwords do not match.');
      return;
    }
    await action.run(
      () =>
        api('/auth/change-password', {
          method: 'POST',
          body: { currentPassword: form.currentPassword, password: form.password },
        }),
      () => {
        setUser(null);
        navigate('/login', { replace: true });
      },
    );
  }
  return (
    <>
      <PageIntro eyebrow="YOUR ACCOUNT, YOUR CONTROL" title="Account security">
        Keep your next chapter in safe hands.
      </PageIntro>
      <div className="settings-grid">
        <form className="panel settings-card stack-form" onSubmit={submit}>
          <div className="settings-card-heading">
            <span className="feature-icon">
              <LockKeyhole size={24} />
            </span>
            <div>
              <h2>Change password</h2>
              <p>A small update. A safer account.</p>
            </div>
          </div>
          <FormError message={action.error} />
          <PasswordInput
            label="Current password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}
          />
          <PasswordInput
            label="New password"
            minLength={8}
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
          />
          <PasswordInput
            label="Confirm new password"
            minLength={8}
            value={form.confirm}
            onChange={(event) => setForm({ ...form, confirm: event.target.value })}
          />
          <p className="muted">
            Changing your password signs you out on every device. Sign in again with your new
            password.
          </p>
          <Button className="btn-primary" type="submit" loading={action.busy}>
            Update password
          </Button>
        </form>
        <aside className="security-tips panel">
          <ShieldCheck size={36} />
          <h3>A few good habits.</h3>
          <ul>
            <li>
              <Check size={17} />
              Use a unique password for NextHire.
            </li>
            <li>
              <Check size={17} />
              Keep your reset links to yourself.
            </li>
            <li>
              <Check size={17} />
              Sign out on shared computers.
            </li>
          </ul>
          <Link className="text-link" to="/forgot-password">
            Forgot your current password?
          </Link>
        </aside>
      </div>
    </>
  );
}
