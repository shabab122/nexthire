import { Link } from 'react-router-dom';
import { usePageTitle } from '../lib/hooks';
export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <section className="not-found container">
      <span className="eyebrow">A SMALL DETOUR</span>
      <div aria-hidden="true">
        404<span>✳</span>
      </div>
      <h1>This page has moved on.</h1>
      <p>Let’s get you back to your next opportunity.</p>
      <Link to="/jobs" className="btn btn-primary">
        Explore jobs
      </Link>
      <Link to="/" className="text-link">
        Back to home
      </Link>
    </section>
  );
}
