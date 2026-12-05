import React, { useEffect } from 'react';
import { AlertTriangle, X, Loader2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const ConfirmDialog = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = true,
  loading = false,
  onConfirm,
  onCancel
}) => {
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="vylo-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vylo-confirm-title"
      aria-describedby="vylo-confirm-desc"
    >
      <div className="vylo-modal-card" style={{ maxWidth: '430px' }}>
        <div className="vylo-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              className="vylo-modal-badge"
              style={
                danger
                  ? undefined
                  : { background: 'rgba(62, 166, 255, 0.14)', color: '#3ea6ff' }
              }
            >
              <AlertTriangle size={20} />
            </div>
            <h3 id="vylo-confirm-title" style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
              {title}
            </h3>
          </div>
          <button
            type="button"
            className="vylo-modal-close"
            onClick={onCancel}
            disabled={loading}
            aria-label={t('common.close')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="vylo-modal-body">
          <p
            id="vylo-confirm-desc"
            style={{ margin: '0 0 20px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}
          >
            {message}
          </p>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-outline"
              onClick={onCancel}
              disabled={loading}
            >
              {cancelLabel || t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={onConfirm}
              disabled={loading}
              style={{
                width: 'auto',
                padding: '10px 18px',
                background: danger ? 'var(--brand-red)' : '#2563eb'
              }}
              autoFocus
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>{confirmLabel || t('common.confirm')}</span>
                </>
              ) : (
                <span>{confirmLabel || t('common.confirm')}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
