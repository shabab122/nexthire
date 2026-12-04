import { useState } from 'react';
import { Link } from 'react-router-dom';
import ProfileMedia from '../components/ProfileMedia';
import { EmailStatusCard } from './EmailVerification';
import { ShieldCheck, Link2, Check } from 'lucide-react';
import { useAuth } from '../store/auth';
import { api, avatarUrl } from '../lib/api';
import { usePageTitle } from '../lib/hooks';
import { notify } from '../store/toast';
import { PageIntro, Avatar, Input, Textarea, Button, FormError } from '../components/UI';

export default function Profile() {
  usePageTitle('My profile');
  const user = useAuth((state) => state.user);
  const setUser = useAuth((state) => state.setUser);
  const [form, setForm] = useState({
    name: user.name,
    headline: user.headline || '',
    company: user.company || '',
    location: user.location || '',
    bio: user.bio || '',
    website: user.website || '',
    resumeUrl: user.resumeUrl || '',
    skills: (user.skills || []).join(', '),
    discoverable: user.discoverable,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  function change(event) {
    setSaved(false);
    setForm({
      ...form,
      [event.target.name]:
        event.target.type === 'checkbox' ? event.target.checked : event.target.value,
    });
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const result = await api('/auth/profile', {
        method: 'PUT',
        body: {
          ...form,
          skills: [
            ...new Set(
              form.skills
                .split(',')
                .map((skill) => skill.trim())
                .filter(Boolean),
            ),
          ],
        },
      });
      setUser(result.user);
      setSaved(true);
      notify(result.message);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageIntro eyebrow="TELL YOUR STORY" title="My profile">
        A little about you. A lot of possibility.
      </PageIntro>
      <EmailStatusCard />
      <div className="profile-cover panel">
        <Avatar name={form.name || user.name} src={avatarUrl(user)} large />
        <div>
          <h2>{form.name || user.name}</h2>
          <p>{form.headline || 'Your next chapter starts with your story.'}</p>
          <span className="role-pill">
            {user.role === 'candidate'
              ? 'Candidate'
              : user.role === 'admin'
                ? 'Administrator'
                : 'Recruiter'}{' '}
            account
          </span>
        </div>
        <span className="profile-cover-art" aria-hidden="true">
          ✳
        </span>
      </div>
      <ProfileMedia />
      <form className="panel profile-form stack-form" onSubmit={submit}>
        <FormError message={error} />
        <div className="form-section-title">
          <h2>The essentials</h2>
          <p>Introduce yourself to your next opportunity.</p>
        </div>
        <div className="form-grid">
          <Input
            label="Full name"
            name="name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={form.name}
            onChange={change}
          />
          <Input
            label="Email address"
            type="email"
            value={user.email}
            disabled
            hint="Your account email cannot be changed here."
          />
          <Input
            label="Professional headline"
            name="headline"
            maxLength={160}
            value={form.headline}
            onChange={change}
            placeholder="Frontend developer · Curious problem solver"
          />
          <Input
            label="Location"
            name="location"
            maxLength={100}
            value={form.location}
            onChange={change}
            placeholder="Dhaka, Bangladesh"
          />
          <Input
            label={user.role === 'recruiter' ? 'Company name' : 'Company / institution (optional)'}
            name="company"
            required={user.role === 'recruiter'}
            minLength={user.role === 'recruiter' ? 2 : 0}
            maxLength={100}
            value={form.company}
            onChange={change}
            placeholder="Where you work or study"
          />
          <Input
            label="Website / portfolio"
            name="website"
            type="url"
            maxLength={1000}
            value={form.website}
            onChange={change}
            placeholder="https://your-portfolio.com"
          />
        </div>
        <Textarea
          label="About you"
          name="bio"
          maxLength={1500}
          value={form.bio}
          onChange={change}
          placeholder="What do you enjoy working on? What are you curious about?"
          hint={`${form.bio.length}/1500 characters`}
        />
        <Input
          label="Skills"
          name="skills"
          maxLength={600}
          value={form.skills}
          onChange={change}
          placeholder="React, JavaScript, Problem solving"
          hint="Separate with commas. Up to 15 skills, 40 characters per skill."
        />
        {user.role === 'candidate' && (
          <>
            <div className="form-section-title">
              <h2>Your resume</h2>
              <p>A ready-to-share introduction to your experience.</p>
            </div>
            <Input
              label="Public resume link"
              name="resumeUrl"
              type="url"
              maxLength={1000}
              value={form.resumeUrl}
              onChange={change}
              placeholder="https://your-public-resume-link"
              hint="Use HTTPS. For Google Drive, enable ‘Anyone with the link’ viewer access. You can also provide a different link when applying."
            />
          </>
        )}
        <div className="privacy-settings">
          <ShieldCheck size={23} />
          <div>
            <h3>You’re in control</h3>
            <label className="checkbox-label">
              <input
                type="checkbox"
                name="discoverable"
                disabled={user.role === 'admin'}
                checked={form.discoverable}
                onChange={change}
              />
              <span>
                {user.role === 'admin'
                  ? 'Administrator accounts are not listed in the public community.'
                  : 'Make my profile visible in the public community.'}
              </span>
            </label>
            <p>
              Public profiles show your photo, name, headline, company, location, bio, skills,
              website and career details. Your email and resume stay private. Existing connections
              are retained if you hide your profile.
            </p>
          </div>
        </div>
        <div className="form-footer">
          {saved && (
            <span className="saved-indicator">
              <Check size={17} />
              All changes saved
            </span>
          )}
          <Button loading={busy} type="submit" className="btn-primary">
            Save profile
          </Button>
        </div>
      </form>
      {user.role === 'candidate' && (
        <div className="panel career-profile-cta">
          <div>
            <h2>There’s more to your story.</h2>
            <p>Add your education, work experience, projects and certifications.</p>
          </div>
          <Link className="btn btn-primary" to="/dashboard/career">
            Build your career profile
          </Link>
        </div>
      )}
    </>
  );
}
