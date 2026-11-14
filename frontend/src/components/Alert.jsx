import React from 'react';
import { AlertCircle, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export const Alert = ({ type = 'error', message, title, onClose, className = '' }) => {
  if (!message) return null;

  const config = {
    error: {
      alertClass: 'alert-error',
      icon: <AlertCircle className="alert-icon" size={20} />
    },
    success: {
      alertClass: 'alert-success',
      icon: <CheckCircle2 className="alert-icon" size={20} />
    },
    warning: {
      alertClass: 'alert-warning',
      icon: <AlertTriangle className="alert-icon" size={20} />
    },
    info: {
      alertClass: 'alert-warning',
      icon: <Info className="alert-icon" size={20} />
    }
  };

  const { alertClass, icon } = config[type] || config.error;

  return (
    <div className={`alert ${alertClass} ${className}`} role="alert">
      {icon}
      <div style={{ flex: 1 }}>
        {title && <div style={{ fontWeight: 600, marginBottom: '2px' }}>{title}</div>}
        <div>{message}</div>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            opacity: 0.7,
            cursor: 'pointer',
            padding: 2
          }}
          aria-label="Dismiss alert"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
};
