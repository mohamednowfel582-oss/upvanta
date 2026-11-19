import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { subscriptionAPI } from '../../services/api';

/**
 * Calculates whether the given date/time is within the permitted payment window:
 * 05:00:00 AM to 11:45:00 AM IST (Asia/Kolkata)
 */
export function checkISTPaymentWindow(date = new Date()) {
  try {
    const istString = date.toLocaleString('en-US', {
      timeZone: 'Asia/Kolkata',
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const [datePart, timePart] = istString.split(', ');
    const [hStr, mStr, sStr] = timePart.split(':');
    const hours = parseInt(hStr, 10);
    const minutes = parseInt(mStr, 10);
    const seconds = parseInt(sStr, 10);

    const totalSeconds = hours * 3600 + minutes * 60 + seconds;
    const windowStartSeconds = 5 * 3600; // 05:00:00
    const windowEndSeconds = 11 * 3600 + 45 * 60; // 11:45:00

    const isAllowed = totalSeconds >= windowStartSeconds && totalSeconds <= windowEndSeconds;

    return {
      allowed: isAllowed,
      hours,
      minutes,
      seconds,
      formattedTime: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} IST`
    };
  } catch (err) {
    return {
      allowed: false,
      formattedTime: 'IST Time'
    };
  }
}

export const PaymentWindowBanner = ({ compact = false, onWindowStatusChange = null }) => {
  const [windowStatus, setWindowStatus] = useState(() => checkISTPaymentWindow());
  const [serverStatus, setServerStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const refreshStatus = async () => {
    // 1. Calculate locally in Asia/Kolkata
    const local = checkISTPaymentWindow();
    setWindowStatus(local);

    // 2. Fetch server-evaluated authoritative status
    try {
      setLoading(true);
      const res = await subscriptionAPI.getPaymentWindow();
      if (res && res.success) {
        setServerStatus(res);
        if (onWindowStatusChange) {
          onWindowStatusChange(res.allowed);
        }
      }
    } catch (_) {
      // Non-fatal, use local calculation
      if (onWindowStatusChange) {
        onWindowStatusChange(local.allowed);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(() => {
      const current = checkISTPaymentWindow();
      setWindowStatus(current);
    }, 15000); // Check every 15s

    return () => clearInterval(interval);
  }, []);

  const isAllowed = serverStatus ? serverStatus.allowed : windowStatus.allowed;
  const displayTime = serverStatus?.currentIST || windowStatus.formattedTime;

  if (compact) {
    return (
      <div
        className={`payment-window-pill ${isAllowed ? 'open' : 'closed'}`}
        title={`Permitted hours: 05:00 AM - 11:45 AM IST. Current: ${displayTime}`}
      >
        <span className="status-dot" />
        <span className="status-text">
          {isAllowed ? 'Payments OPEN (05:00 - 11:45 AM IST)' : 'Payments CLOSED (05:00 - 11:45 AM IST)'}
        </span>
        <span className="status-time">[{displayTime}]</span>
      </div>
    );
  }

  return (
    <div className={`payment-window-card ${isAllowed ? 'open' : 'closed'}`}>
      <div className="payment-window-icon">
        {isAllowed ? (
          <CheckCircle2 size={24} color="#2ba640" />
        ) : (
          <Clock size={24} color="#f59e0b" />
        )}
      </div>

      <div className="payment-window-content">
        <div className="payment-window-header">
          <span className="payment-window-badge">
            <span className="status-dot" />
            {isAllowed ? 'Payment Gateway ACTIVE' : 'Payment Window RESTRICTED'}
          </span>
          <span className="payment-window-clock">
            Current IST: <strong>{displayTime}</strong>
          </span>
          <button
            onClick={refreshStatus}
            className="btn-icon-subtle"
            title="Refresh time window status"
            aria-label="Refresh window status"
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spinning' : ''} />
          </button>
        </div>

        <p className="payment-window-message">
          {isAllowed ? (
            <>
              Payments are currently permitted. Orders and upgrades can be placed between{' '}
              <strong>05:00 AM</strong> and <strong>11:45 AM IST</strong> (Asia/Kolkata).
            </>
          ) : (
            <>
              Payments are currently <strong>closed</strong>. In accordance with platform policy, subscription
              payments and upgrades are processed exclusively between <strong>05:00 AM</strong> and{' '}
              <strong>11:45 AM IST</strong>.
            </>
          )}
        </p>

        {!isAllowed && (
          <div className="payment-window-alert">
            <AlertCircle size={15} color="#f59e0b" />
            <span>
              Orders attempted outside this time window are rejected by backend security (HTTP 403 PAYMENT_WINDOW_CLOSED).
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default PaymentWindowBanner;
