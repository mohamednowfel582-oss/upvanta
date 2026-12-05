import React from 'react';

/**
 * Original UPVANTA Brand Mark & Wordmark
 * Geometric stylized "U" sweeping upward into an ascending growth arrow,
 * paired with bold Inter typography.
 */
export const UpvantaLogo = ({
  size = 'md',
  variant = 'light',
  showWordmark = true,
  showTagline = false
}) => {
  const dimensions = {
    sm: { icon: 30, text: '1.1rem', sub: '0.66rem' },
    md: { icon: 36, text: '1.3rem', sub: '0.7rem' },
    lg: { icon: 46, text: '1.65rem', sub: '0.78rem' }
  }[size] || { icon: 36, text: '1.3rem', sub: '0.7rem' };

  const isDarkBg = variant === 'dark';
  const wordmarkColor = isDarkBg ? '#FFFFFF' : '#172033';
  const accentColor = isDarkBg ? '#93C5FD' : '#1769E0';
  const taglineColor = isDarkBg ? '#CBD5E1' : '#64748B';

  return (
    <span className="upvanta-brand-lockup" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
      <svg
        width={dimensions.icon}
        height={dimensions.icon}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <defs>
          <linearGradient id="upvantaBrandGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1769E0" />
            <stop offset="100%" stopColor="#7656E8" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#upvantaBrandGrad)" />
        <path
          d="M19 21V34.5C19 41.6797 24.8203 47.5 32 47.5C39.1797 47.5 45 41.6797 45 34.5V22"
          stroke="#FFFFFF"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M37 25L45 17L51 25"
          stroke="#FFFFFF"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showWordmark && (
        <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.08 }}>
          <span
            style={{
              fontSize: dimensions.text,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: wordmarkColor
            }}
          >
            UP<span style={{ color: accentColor }}>VANTA</span>
          </span>
          {showTagline && (
            <span
              style={{
                fontSize: dimensions.sub,
                fontWeight: 600,
                letterSpacing: '0.02em',
                color: taglineColor,
                marginTop: '2px'
              }}
            >
              Learn. Intern. Work. Grow.
            </span>
          )}
        </span>
      )}
    </span>
  );
};

export default UpvantaLogo;
