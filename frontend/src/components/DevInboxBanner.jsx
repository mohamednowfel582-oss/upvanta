import React, { useState, useEffect } from 'react';
import { Terminal, Copy, Check, Sparkles } from 'lucide-react';
import { authAPI } from '../services/api';

export const DevInboxBanner = ({ onFillOTP }) => {
  const [latestItem, setLatestItem] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const fetchLatest = async () => {
      try {
        const res = await authAPI.getDevInbox();
        if (res.success && res.items && res.items.length > 0) {
          setLatestItem(res.items[res.items.length - 1]);
        }
      } catch {
        // Silently ignore in production or when dev route is inactive
      }
    };

    fetchLatest();
    const interval = setInterval(fetchLatest, 2000);
    return () => clearInterval(interval);
  }, []);

  if (!latestItem) return null;

  const handleCopy = (text) => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="dev-banner">
      <div className="dev-banner-header">
        <Terminal size={16} />
        <span>Developer Test Mode: Simulated {latestItem.resetMethod} Dispatch</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
        <div>
          {latestItem.type === 'OTP' ? (
            <span>
              Generated OTP: <strong style={{ color: 'var(--text-primary)', letterSpacing: '2px', fontSize: '1.05rem' }}>{latestItem.otp}</strong>
            </span>
          ) : (
            <span>
              Generated Temp Password: <strong style={{ color: '#15803D', fontSize: '1rem' }}>{latestItem.tempPassword}</strong>
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {latestItem.type === 'OTP' && onFillOTP && (
            <button
              onClick={() => onFillOTP(latestItem.otp)}
              style={{
                background: '#4f46e5',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                padding: '4px 10px',
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Sparkles size={13} /> Auto-fill OTP
            </button>
          )}
          <button
            onClick={() => handleCopy(latestItem.otp || latestItem.tempPassword)}
            style={{
              background: '#374151',
              color: '#d1d5db',
              border: 'none',
              borderRadius: '6px',
              padding: '4px 8px',
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            {copied ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
};
