import React, { Suspense, lazy, useEffect } from 'react';
import { Router, Routes, Route, useLocation, useNavigate } from './Router';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

const lazyPage = (importer, exportName) =>
  lazy(() => importer().then((m) => ({ default: m[exportName] || m.default })));

const Home = lazyPage(() => import('./pages/Home'), 'Home');
const Login = lazyPage(() => import('./pages/Login'), 'Login');
const Register = lazyPage(() => import('./pages/Register'), 'Register');
const GoogleAuthCallback = lazyPage(() => import('./pages/GoogleAuthCallback'), 'GoogleAuthCallback');
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword'), 'ForgotPassword');
const ChangePassword = lazyPage(() => import('./pages/ChangePassword'), 'ChangePassword');
const AccountSecurity = lazyPage(() => import('./pages/AccountSecurity'), 'AccountSecurity');
const LoginActivity = lazyPage(() => import('./pages/LoginActivity'), 'LoginActivity');
const PublicSpace = lazyPage(() => import('./pages/PublicSpace'), 'PublicSpace');
const Subscriptions = lazyPage(() => import('./pages/Subscriptions'), 'Subscriptions');
const ResumeBuilder = lazyPage(() => import('./pages/ResumeBuilder'), 'ResumeBuilder');
const Internships = lazyPage(() => import('./pages/Internships'), 'Internships');
const Jobs = lazyPage(() => import('./pages/Jobs'), 'Jobs');
const OnlineTrainings = lazyPage(() => import('./pages/OnlineTrainings'), 'OnlineTrainings');
const OpportunityDetails = lazyPage(() => import('./pages/OpportunityDetails'), 'OpportunityDetails');
const ProfileDashboard = lazyPage(() => import('./pages/ProfileDashboard'), 'ProfileDashboard');

function RouteLoader() {
  return (
    <div
      style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#64748B',
        fontSize: '0.95rem',
        fontWeight: 500
      }}
      aria-busy="true"
    >
      Loading...
    </div>
  );
}

function GlobalLanguageBanner() {
  const { languageNotice, languageError, clearLanguageError } = useLanguage();
  if (!languageNotice && !languageError) return null;

  return (
    <div className="vylo-lang-toast-wrap" role="status" aria-live="polite">
      {languageError ? (
        <div className="vylo-lang-toast error" onClick={clearLanguageError}>
          {languageError}
        </div>
      ) : (
        <div className="vylo-lang-toast success">{languageNotice}</div>
      )}
    </div>
  );
}

function ForcedPasswordGuard({ children }) {
  const { isAuthenticated, mustChangePassword, loading } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && isAuthenticated && mustChangePassword && pathname !== '/change-password') {
      navigate('/change-password', { replace: true });
    }
  }, [loading, isAuthenticated, mustChangePassword, pathname, navigate]);

  if (!loading && isAuthenticated && mustChangePassword && pathname !== '/change-password') {
    return <ChangePassword />;
  }

  return children;
}

export function App() {
  return (
    <Router>
      <AuthProvider>
        <LanguageProvider>
          <div className="app-container">
            <Navbar />
            <GlobalLanguageBanner />
            <main className="main-content">
              <Suspense fallback={<RouteLoader />}>
                <ForcedPasswordGuard>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/public-space" element={<PublicSpace />} />
                    <Route path="/public-space/hashtag/:tag" element={<PublicSpace />} />
                    <Route path="/public-space/profile/:userId" element={<PublicSpace />} />
                    <Route path="/subscriptions" element={<Subscriptions />} />
                    <Route path="/resumes" element={<ResumeBuilder />} />
                    <Route path="/resumes/new" element={<ResumeBuilder />} />
                    <Route path="/resumes/:id" element={<ResumeBuilder />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/auth/google/callback" element={<GoogleAuthCallback />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/change-password" element={<ChangePassword />} />
                    <Route path="/internships" element={<Internships />} />
                    <Route path="/jobs" element={<Jobs />} />
                    <Route path="/trainings" element={<OnlineTrainings />} />
                    <Route path="/opportunities/:id" element={<OpportunityDetails />} />
                    <Route path="/profile" element={<ProfileDashboard />} />
                    <Route path="/dashboard" element={<ProfileDashboard />} />
                    <Route path="/account" element={<AccountSecurity />} />
                    <Route path="/security" element={<AccountSecurity />} />
                    <Route path="/login-activity" element={<LoginActivity />} />
                    <Route path="*" element={<Home />} />
                  </Routes>
                </ForcedPasswordGuard>
              </Suspense>
            </main>
            <Footer />
          </div>
        </LanguageProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
