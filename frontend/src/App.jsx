import React from 'react';
import { Router, Routes, Route } from './Router';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ChangePassword } from './pages/ChangePassword';
import { AccountSecurity } from './pages/AccountSecurity';
import { PublicSpace } from './pages/PublicSpace';
import { Subscriptions } from './pages/Subscriptions';
import { ResumeBuilder } from './pages/ResumeBuilder';

export function App() {
  return (
    <Router>
      <AuthProvider>
        <div className="app-container">
          <Navbar />
          <main className="main-content">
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
              <Route path="/account" element={<AccountSecurity />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </Router>
  );
}

export default App;
