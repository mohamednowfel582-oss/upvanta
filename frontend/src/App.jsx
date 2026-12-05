import React, { useEffect } from 'react';
import { Router, Routes, Route, useLocation, useNavigate } from './Router';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Navbar } from './components/Navbar';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ChangePassword } from './pages/ChangePassword';
import { AccountSecurity } from './pages/AccountSecurity';
import { LoginActivity } from './pages/LoginActivity';
import { PublicSpace } from './pages/PublicSpace';
import { Subscriptions } from './pages/Subscriptions';
import { ResumeBuilder } from './pages/ResumeBuilder';
import { Internships } from './pages/Internships';
import { Jobs } from './pages/Jobs';
import { OnlineTrainings } from './pages/OnlineTrainings';
import { OpportunityDetails } from './pages/OpportunityDetails';
import { ProfileDashboard } from './pages/ProfileDashboard';
import { Footer } from './components/Footer';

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
            </main>
            <Footer />
          </div>
        </LanguageProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
