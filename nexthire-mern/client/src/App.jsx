import { Component, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation, Link } from 'react-router-dom';
import { useAuth } from './store/auth';
import { notify } from './store/toast';
import Layout from './components/Layout';
import { Loading, EmptyState } from './components/UI';
import Home from './pages/Home';
import Jobs from './pages/Jobs';
import JobDetails from './pages/JobDetails';
import Auth from './pages/Auth';
import People, { Connections } from './pages/People';
import Contact from './pages/Contact';
import Profile from './pages/Profile';
import NotFound from './pages/NotFound';
import {
  DashboardLayout,
  Overview,
  Applications,
  SavedJobs,
  RecruiterJobs,
} from './pages/Dashboard';
import { JobEditor, Applicants } from './pages/Recruiter';
import PasswordRecovery, { SecuritySettings } from './pages/Passwords';
import Companies, {
  CompanyDetails,
  CompanyWorkspace,
  RecruiterVerification,
  TeamInvitation,
} from './pages/Companies';
import { AdminLayout, AdminOverview, AdminList } from './pages/Admin';
import CareerProfile from './pages/CareerProfile';
import PersonProfile from './pages/PersonProfile';
import Notifications from './pages/Notifications';
import HiringBoard from './pages/HiringBoard';
import Interviews from './pages/Interviews';
import Messages from './pages/Messages';
import MessageReports from './pages/MessageReports';
import { SavedSearches, Recommendations } from './pages/Discovery';
const Reports = lazy(() => import('./pages/Reports'));
const Operations = lazy(() => import('./pages/Operations'));
const CvBuilder = lazy(() => import('./pages/CvBuilder'));
const Billing = lazy(() => import('./pages/Billing'));
const AdminBilling = lazy(() =>
  import('./pages/Billing').then((module) => ({ default: module.AdminBilling })),
);
import VerifyEmail, { EmailSettings } from './pages/EmailVerification';

function RequireAuth() {
  const user = useAuth((state) => state.user);
  const location = useLocation();
  return user ? (
    <Outlet />
  ) : (
    <Navigate
      to="/login"
      state={{ from: location.pathname + location.search + location.hash }}
      replace
    />
  );
}
function RequireRole({ role }) {
  const user = useAuth((state) => state.user);
  return user?.role === role ? (
    <Outlet />
  ) : (
    <EmptyState
      title={`This page is for ${role}s`}
      description="Your dashboard has the tools available for your account type."
      action={
        <Link className="btn btn-primary" to="/dashboard">
          Back to dashboard
        </Link>
      }
    />
  );
}
export default function App() {
  const ready = useAuth((state) => state.ready);
  const initialize = useAuth((state) => state.initialize);
  useEffect(() => {
    initialize();
    const expired = () => {
      if (useAuth.getState().user) {
        useAuth.getState().setUser(null);
        notify('Your session has expired. Please log in again.', 'error');
      }
    };
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, [initialize]);
  if (!ready)
    return (
      <div className="app-loading">
        <Loading label="Getting your next chapter ready…" />
      </div>
    );
  return (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div className="app-loading">
            <Loading label="Opening your workspace…" />
          </div>
        }
      >
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="jobs/:id" element={<JobDetails />} />
            <Route path="people" element={<People />} />
            <Route path="people/:id" element={<PersonProfile />} />
            <Route path="contact" element={<Contact />} />
            <Route path="companies" element={<Companies />} />
            <Route path="companies/:slug" element={<CompanyDetails />} />
            <Route path="verify-email" element={<VerifyEmail />} />
            <Route path="forgot-password" element={<PasswordRecovery />} />
            <Route path="reset-password" element={<PasswordRecovery mode="reset" />} />
            <Route path="team-invite" element={<TeamInvitation />} />
            <Route path="login" element={<Auth key="login" mode="login" />} />
            <Route path="register" element={<Auth key="register" mode="register" />} />
            <Route element={<RequireAuth />}>
              <Route element={<RequireRole role="admin" />}>
                <Route path="admin" element={<AdminLayout />}>
                  <Route index element={<AdminOverview />} />
                  <Route path="users" element={<AdminList key="users" kind="users" />} />
                  <Route
                    path="recruiters"
                    element={<AdminList key="recruiters" kind="recruiters" />}
                  />
                  <Route path="jobs" element={<AdminList key="jobs" kind="jobs" />} />
                  <Route path="reports" element={<AdminList key="reports" kind="reports" />} />
                  <Route path="message-reports" element={<MessageReports />} />
                  <Route path="contacts" element={<AdminList key="contacts" kind="contacts" />} />
                  <Route path="audit" element={<AdminList key="audit" kind="audit" />} />
                  <Route path="security" element={<SecuritySettings />} />
                  <Route path="notifications" element={<Notifications />} />
                  <Route path="reports-analytics" element={<Reports />} />
                  <Route path="operations" element={<Operations />} />
                  <Route path="billing" element={<AdminBilling />} />
                  <Route path="email" element={<EmailSettings />} />
                  <Route path="profile" element={<Profile />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
              <Route path="dashboard" element={<DashboardLayout />}>
                <Route index element={<Overview />} />
                <Route path="profile" element={<Profile />} />
                <Route path="email" element={<EmailSettings />} />
                <Route path="security" element={<SecuritySettings />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="connections" element={<Connections />} />
                <Route path="interviews" element={<Interviews />} />
                <Route path="messages" element={<Messages />} />
                <Route element={<RequireRole role="candidate" />}>
                  <Route path="applications" element={<Applications />} />
                  <Route path="saved" element={<SavedJobs />} />
                  <Route path="career" element={<CareerProfile />} />
                  <Route path="cv" element={<CvBuilder />} />
                  <Route path="searches" element={<SavedSearches />} />
                  <Route path="recommendations" element={<Recommendations />} />
                </Route>
                <Route element={<RequireRole role="recruiter" />}>
                  <Route path="company" element={<CompanyWorkspace />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="billing" element={<Billing />} />
                  <Route path="team" element={<CompanyWorkspace tab="team" />} />
                  <Route path="verification" element={<RecruiterVerification />} />
                  <Route path="jobs" element={<RecruiterJobs />} />
                  <Route path="jobs/new" element={<JobEditor />} />
                  <Route path="jobs/:id/edit" element={<JobEditor />} />
                  <Route path="jobs/:id/applicants" element={<Applicants />} />
                  <Route path="jobs/:id/board" element={<HiringBoard />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    console.error('Interface error:', error);
  }
  render() {
    if (this.state.failed)
      return (
        <div className="container page-shell">
          <EmptyState
            title="Something interrupted this page"
            description="Reload to get things moving again. Check your dashboard before submitting information again."
            action={
              <button className="btn btn-primary" onClick={() => window.location.reload()}>
                Reload page
              </button>
            }
          />
        </div>
      );
    return this.props.children;
  }
}
