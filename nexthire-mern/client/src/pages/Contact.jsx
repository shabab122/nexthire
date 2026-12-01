import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, BriefcaseBusiness, Users, CircleCheck, Send } from 'lucide-react';
import { api } from '../lib/api';
import { usePageTitle } from '../lib/hooks';
import { Input, Textarea, FormError, Button, PageIntro } from '../components/UI';

const faqs = [
  [
    'How do I apply for a job?',
    'Create a candidate account, open a job that interests you, and choose “Apply for this role.” Add a public HTTPS resume link and a short introduction. You can track progress in your dashboard.',
  ],
  [
    'Can I post a job as a recruiter?',
    'Yes. Register with the recruiter account type and provide your company name. Your dashboard lets you submit, edit, close, or delete your own job posts and review applications. New recruiters need admin review before jobs appear publicly; verified recruiters can publish directly.',
  ],
  [
    'Who can see my profile and resume?',
    'Your profile appears in the community only when you enable public discovery. Your email and resume are never included in public profiles. A recruiter receives your email, resume link, and introduction when you apply to their job.',
  ],
  [
    'How do connections work?',
    'Visit the community and send a connection request. The other person can accept or decline it. You can manage incoming requests and existing connections from your dashboard.',
  ],
];
export default function Contact() {
  usePageTitle('Get in touch');
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/contact', { method: 'POST', body: form });
      setSent(true);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="contact-page page-shell">
      <div className="container">
        <PageIntro eyebrow="LET’S TALK" title="Good conversations start here.">
          A question, an idea, or a little feedback. We’re all ears.
        </PageIntro>
        <div className="contact-layout">
          <div className="contact-story">
            <span className="contact-art" aria-hidden="true">
              ✳
            </span>
            <h2>
              Let’s make
              <br />
              what’s next
              <br />
              <em>a little better.</em>
            </h2>
            <p>
              NextHire brings people and opportunities together. Your thoughts help shape the
              experience.
            </p>
            <div className="contact-topics">
              <div>
                <BriefcaseBusiness size={22} />
                <span>
                  <strong>Hiring or job searching?</strong>
                  <small>We’d like to hear about your experience.</small>
                </span>
              </div>
              <div>
                <Users size={22} />
                <span>
                  <strong>A community idea?</strong>
                  <small>Tell us what would help you connect.</small>
                </span>
              </div>
              <div>
                <MessageCircle size={22} />
                <span>
                  <strong>Something on your mind?</strong>
                  <small>Send a note using this form.</small>
                </span>
              </div>
            </div>
          </div>
          <div className="panel contact-form-panel">
            {sent ? (
              <div className="contact-success" role="status">
                <span>
                  <CircleCheck size={38} />
                </span>
                <h2>Message received.</h2>
                <p>Thank you for taking the time. Your note has been saved with NextHire.</p>
                <Button className="btn-primary" onClick={() => setSent(false)}>
                  Send another message
                </Button>
                <Link className="text-link" to="/jobs">
                  Explore opportunities
                </Link>
              </div>
            ) : (
              <form className="stack-form" onSubmit={submit}>
                <h2>Send us a note</h2>
                <FormError message={error} />
                <div className="form-grid">
                  <Input
                    label="Your name"
                    name="name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.name}
                    onChange={change}
                    placeholder="Full name"
                  />
                  <Input
                    label="Email address"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={form.email}
                    onChange={change}
                    placeholder="you@example.com"
                  />
                </div>
                <Input
                  label="What’s it about?"
                  name="subject"
                  required
                  minLength={4}
                  maxLength={120}
                  value={form.subject}
                  onChange={change}
                  placeholder="A brief subject"
                />
                <Textarea
                  label="Your message"
                  name="message"
                  required
                  minLength={20}
                  maxLength={3000}
                  rows={7}
                  value={form.message}
                  onChange={change}
                  placeholder="Tell us a little more…"
                  hint={`${form.message.length}/3000 characters · at least 20`}
                />
                <Button className="btn-primary" type="submit" loading={busy}>
                  <Send size={17} />
                  Send message
                </Button>
              </form>
            )}
          </div>
        </div>
        <section className="faq-section">
          <div>
            <span className="eyebrow">A LITTLE CLARITY</span>
            <h2>
              Good questions.
              <br />
              Simple answers.
            </h2>
          </div>
          <div className="faq-list">
            {faqs.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
