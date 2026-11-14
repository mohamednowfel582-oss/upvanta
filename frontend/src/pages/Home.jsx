import React from 'react';
import { Play, ShieldCheck, KeyRound, Clock, Eye, Sparkles, CheckCircle2 } from 'lucide-react';
import { Link } from '../Router';
import { useAuth } from '../context/AuthContext';

export const Home = () => {
  const { isAuthenticated, user, mustChangePassword } = useAuth();

  const dummyVideos = [
    {
      id: '1',
      title: 'Building a Full-Stack YouTube Clone with Secure Auth & OTP Recovery',
      channel: 'VYLO Tech',
      views: '124K views',
      time: '2 days ago',
      duration: '18:42',
      thumbnail: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=60'
    },
    {
      id: '2',
      title: 'Advanced Cybersecurity: Preventing OTP Brute Force & Rate Limiting',
      channel: 'SecOps Mastery',
      views: '89K views',
      time: '5 days ago',
      duration: '14:15',
      thumbnail: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=600&auto=format&fit=crop&q=60'
    },
    {
      id: '3',
      title: 'Modern UI/UX Design for Video Streaming Platforms',
      channel: 'DesignVerse',
      views: '45K views',
      time: '1 week ago',
      duration: '22:08',
      thumbnail: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=600&auto=format&fit=crop&q=60'
    },
    {
      id: '4',
      title: 'Full Stack Node.js & React Web App Architecture in 2026',
      channel: 'DevLaunch',
      views: '210K views',
      time: '3 weeks ago',
      duration: '31:50',
      thumbnail: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600&auto=format&fit=crop&q=60'
    }
  ];

  return (
    <div className="page-wrapper">
      {/* Module 2 Internship Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1f1b24 0%, #15151e 100%)',
          border: '1px solid #332a45',
          borderRadius: 16,
          padding: '24px 28px',
          marginBottom: 32,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16
        }}
      >
        <div style={{ maxWidth: 650 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#c084fc', fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
            <Sparkles size={16} />
            <span>Elevance Skills Internship • Module 2 Active</span>
          </div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#fff', marginBottom: 6 }}>
            Forgot Password & Secure OTP Verification
          </h2>
          <p style={{ color: '#9ca3af', fontSize: '0.92rem', lineHeight: 1.5 }}>
            Production-grade password recovery flow with dual-channel recovery (Email & SMS), cryptographically secure 6-digit OTPs, SHA-256 storage, 24-hour rate limit protection, temporary English passwords, and full security audit logging.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/forgot-password" className="btn-primary" style={{ width: 'auto', padding: '10px 20px' }}>
            <KeyRound size={16} />
            <span>Test Password Recovery</span>
          </Link>

          {isAuthenticated && (
            <Link to="/account" className="btn-secondary">
              <ShieldCheck size={16} color="#4ade80" />
              <span>View Security Audit</span>
            </Link>
          )}
        </div>
      </div>

      {/* Video Feed */}
      <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: 18 }}>Recommended Videos</h3>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 24
        }}
      >
        {dummyVideos.map((video) => (
          <div
            key={video.id}
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: 12,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              transition: 'transform 0.2s',
              cursor: 'pointer'
            }}
          >
            {/* Thumbnail */}
            <div style={{ position: 'relative', width: '100%', height: 160, background: '#000' }}>
              <img
                src={video.thumbnail}
                alt={video.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <span
                style={{
                  position: 'absolute',
                  bottom: 8,
                  right: 8,
                  background: 'rgba(0, 0, 0, 0.8)',
                  color: '#fff',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '2px 6px',
                  borderRadius: 4
                }}
              >
                {video.duration}
              </span>
            </div>

            {/* Content */}
            <div style={{ padding: 16 }}>
              <h4 style={{ fontSize: '0.96rem', fontWeight: 600, lineHeight: 1.4, color: '#fff', marginBottom: 8 }}>
                {video.title}
              </h4>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{video.channel}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                {video.views} • {video.time}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
