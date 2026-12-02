import { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  LogOut,
  LayoutDashboard,
  BriefcaseBusiness,
  Users,
  Mail,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../store/auth';
import { notify } from '../store/toast';
import { Logo, Avatar, Toasts } from './UI';
import NotificationBell from './NotificationBell';
import { avatarUrl } from '../lib/api';

export default function Layout() {
  const { user, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    setMenu(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);
  async function signOut() {
    setLeaving(true);
    try {
      await logout();
      navigate('/');
      notify('You have signed out.');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setLeaving(false);
    }
  }
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="header">
        <div className="container header-inner">
          <Logo />
          <nav className="desktop-nav" aria-label="Main navigation">
            <NavLink to="/jobs">Find a job</NavLink>
            <NavLink to="/companies">Companies</NavLink>
            <NavLink to="/people">Community</NavLink>
            <NavLink to="/contact">Contact</NavLink>
          </nav>
          <div className="header-actions">
            {user ? (
              <>
                <NotificationBell />
                <Link className="account-link" to="/dashboard" aria-label="Dashboard">
                  <Avatar name={user.name} src={avatarUrl(user)} />
                  <span>Dashboard</span>
                </Link>
                <button
                  className="icon-button desktop-signout"
                  onClick={signOut}
                  disabled={leaving}
                  aria-label="Sign out"
                >
                  <LogOut size={19} />
                </button>
              </>
            ) : (
              <>
                <Link className="login-link" to="/login">
                  Log in
                </Link>
                <Link className="btn btn-primary btn-sm" to="/register">
                  Get started
                </Link>
              </>
            )}
            <button
              className="icon-button menu-toggle"
              aria-expanded={menu}
              aria-controls="mobile-menu"
              aria-label={menu ? 'Close menu' : 'Open menu'}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="mobile-nav" id="mobile-menu" aria-label="Mobile navigation">
            <NavLink to="/jobs">
              <BriefcaseBusiness size={18} />
              Find a job
            </NavLink>
            <NavLink to="/companies">Companies</NavLink>
            <NavLink to="/people">
              <Users size={18} />
              Community
            </NavLink>
            <NavLink to="/contact">
              <Mail size={18} />
              Contact
            </NavLink>
            {user ? (
              <>
                <NavLink to="/dashboard">
                  <LayoutDashboard size={18} />
                  Dashboard
                </NavLink>
                <button onClick={signOut} disabled={leaving}>
                  <LogOut size={18} />
                  Sign out
                </button>
              </>
            ) : (
              <NavLink to="/login">Log in</NavLink>
            )}
          </nav>
        )}
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container footer-top">
          <div className="footer-about">
            <Logo light />
            <p>
              Good work starts with the right connection.
              <br />
              Make your next move with us.
            </p>
            <span className="footer-tag">Built for your next chapter</span>
          </div>
          <div>
            <h3>Discover</h3>
            <Link to="/jobs">Explore jobs</Link>
            <Link to="/jobs?workMode=Remote">Remote opportunities</Link>
            <Link to="/people">Our community</Link>
          </div>
          <div>
            <h3>For you</h3>
            <Link to={user ? '/dashboard' : '/register'}>Your dashboard</Link>
            <Link
              to={
                user?.role === 'admin'
                  ? '/admin/jobs'
                  : user?.role === 'recruiter'
                    ? '/dashboard/jobs/new'
                    : user
                      ? '/dashboard/applications'
                      : '/register?role=recruiter'
              }
            >
              {user?.role === 'admin'
                ? 'Review job posts'
                : user?.role === 'candidate'
                  ? 'My applications'
                  : 'Post a job'}
            </Link>
            <Link to="/contact">Get in touch</Link>
          </div>
          <div className="footer-note">
            <span className="small-label">A little ambition goes a long way.</span>
            <h3>
              Let’s find
              <br />
              what’s next<span>.</span>
            </h3>
            <Link to="/jobs" className="footer-cta">
              Start exploring <ExternalLink size={15} />
            </Link>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} NextHire. Made for meaningful connections.</span>
          <span>Thoughtful careers. Meaningful connections.</span>
        </div>
      </footer>
      <Toasts />
    </>
  );
}
