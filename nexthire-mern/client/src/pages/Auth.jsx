import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, BriefcaseBusiness, UserRound, Check, ShieldCheck } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import { usePageTitle } from '../lib/hooks';
import { Button, Input, Field, FormError } from '../components/UI';
import { notify } from '../store/toast';

export default function Auth({ mode }) {
  const signup = mode === 'register';
  usePageTitle(signup ? 'Create your account' : 'Welcome back');
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuth((state) => state.user);
  const setUser = useAuth((state) => state.setUser);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: params.get('role') === 'recruiter' ? 'recruiter' : 'candidate',
    company: '',
    discoverable: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const from =
    typeof location.state?.from === 'string' &&
    location.state.from.startsWith('/') &&
    !location.state.from.startsWith('//')
      ? location.state.from
      : '/dashboard';
  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, from, navigate]);
  const change = (event) =>
    setForm({
      ...form,
      [event.target.name]:
        event.target.type === 'checkbox' ? event.target.checked : event.target.value,
    });
  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await api(signup ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: signup ? form : { email: form.email, password: form.password },
      });
      setUser(result.user);
      notify(signup ? 'Your account is ready. Welcome to NextHire!' : 'Welcome back.');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="auth-page">
      <div className="container auth-layout">
        <aside className="auth-story">
          <span className="eyebrow">MAKE YOUR NEXT MOVE</span>
          <h1>
            {signup ? (
              <>
                You bring the ambition.
                <br />
                <em>We bring the possibilities.</em>
              </>
            ) : (
              <>
                Good to
                <br />
                have you <em>back.</em>
              </>
            )}
          </h1>
          <p>
            A place for your skills, your ambitions,
            <br />
            and whatever comes next.
          </p>
          <div className="auth-benefits">
            {[
              'Discover work that means something',
              'Keep every application in one place',
              'Connect with people who get it',
            ].map((text) => (
              <div key={text}>
                <span>
                  <Check size={17} />
                </span>
                {text}
              </div>
            ))}
          </div>
          <div className="auth-flower" aria-hidden="true">
            ✳
          </div>
          <span className="auth-story-bottom">YOUR NEXT CHAPTER STARTS WITH YOU.</span>
        </aside>
        <div className="auth-form-panel">
          <span className="form-overline">
            {signup ? 'A FRESH START' : 'YOUR NEXT CHAPTER CONTINUES'}
          </span>
          <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
          <p className="muted">
            {signup
              ? 'A few details. A world of opportunity.'
              : 'Log in to pick up where you left off.'}
          </p>
          {signup && (
            <div className="role-options" role="group" aria-label="Account type">
              <button
                type="button"
                className={form.role === 'candidate' ? 'selected' : ''}
                aria-pressed={form.role === 'candidate'}
                onClick={() => setForm({ ...form, role: 'candidate' })}
              >
                <UserRound size={21} />
                <span>I’m finding a job</span>
              </button>
              <button
                type="button"
                className={form.role === 'recruiter' ? 'selected' : ''}
                aria-pressed={form.role === 'recruiter'}
                onClick={() => setForm({ ...form, role: 'recruiter' })}
              >
                <BriefcaseBusiness size={21} />
                <span>I’m hiring talent</span>
              </button>
            </div>
          )}
          <form className="stack-form" onSubmit={submit}>
            <FormError message={error} />
            {signup && (
              <Input
                label="Full name"
                name="name"
                autoComplete="name"
                placeholder="Your full name"
                required
                minLength={2}
                maxLength={80}
                value={form.name}
                onChange={change}
              />
            )}
            <Input
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              maxLength={254}
              value={form.email}
              onChange={change}
            />
            <Field
              label="Password"
              hint={signup ? 'Use at least 8 characters. Your password stays private.' : undefined}
            >
              {(id) => (
                <div className="password-field">
                  <input
                    id={id}
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={signup ? 'new-password' : 'current-password'}
                    placeholder={signup ? 'Create a strong password' : 'Enter your password'}
                    required
                    minLength={signup ? 8 : 1}
                    maxLength={72}
                    value={form.password}
                    onChange={change}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              )}
            </Field>
            {!signup && (
              <Link className="forgot-password-link" to="/forgot-password">
                Forgot your password?
              </Link>
            )}
            {signup && form.role === 'recruiter' && (
              <Input
                label="Company name"
                name="company"
                autoComplete="organization"
                required
                minLength={2}
                maxLength={100}
                placeholder="Where are you hiring?"
                value={form.company}
                onChange={change}
              />
            )}
            {signup && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="discoverable"
                  checked={form.discoverable}
                  onChange={change}
                />
                <span>
                  Show my name, headline, and skills in the public community. I can change this in
                  my profile.
                </span>
              </label>
            )}
            <Button loading={busy} className="btn-primary btn-block" type="submit">
              {signup ? 'Create account' : 'Log in'}
            </Button>
          </form>
          <p className="auth-switch">
            {signup ? 'Already part of the community?' : 'New around here?'}{' '}
            <Link to={signup ? '/login' : '/register'} state={location.state}>
              {signup ? 'Log in' : 'Create an account'}
            </Link>
          </p>
          <div className="auth-security">
            <ShieldCheck size={17} />
            Your email and resume are never shown publicly.
          </div>
        </div>
      </div>
    </section>
  );
}
