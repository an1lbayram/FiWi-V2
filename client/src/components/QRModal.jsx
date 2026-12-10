import React, { useCallback, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { QrCode, Download, X } from 'lucide-react';

/**
 * @param {{ profile?: { ssid?: string, name?: string, qrCodeDataUrl?: string }, onClose: () => void }} props
 */
export default function QRModal({ profile, onClose }) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!profile) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [profile, onClose]);

  const handleDownload = useCallback(() => {
    if (!profile?.qrCodeDataUrl) return;
    const safeName = (profile.ssid || profile.name || 'profile').replace(/[^a-zA-Z0-9-_]/g, '_');
    const a = document.createElement('a');
    a.href = profile.qrCodeDataUrl;
    a.download = `FiWi-${safeName}-QR.png`;
    a.click();
  }, [profile]);

  if (!profile) return null;

  return (
    <div className="modal-overlay">
      <div
        className="glass-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-modal-title"
        style={{ width: '100%', maxWidth: '400px', padding: '20px', position: 'relative', textAlign: 'center', margin: 'auto' }}
      >

        <button
          onClick={onClose}
          aria-label={t('close') || 'Close'}
          style={{ position: 'absolute', right: '14px', top: '14px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
        >
          <X size={20} aria-hidden="true" />
        </button>

        <div style={{
          width: '46px',
          height: '46px',
          borderRadius: '12px',
          background: 'rgba(0, 242, 254, 0.1)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '12px'
        }}>
          <QrCode size={24} color="var(--accent-cyan)" aria-hidden="true" />
        </div>

        <h3 id="qr-modal-title" style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--text-main)', marginBottom: '4px', wordBreak: 'break-all' }}>
          {profile.ssid || profile.name}
        </h3>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '18px' }}>
          {t('qrModalSub')}
        </p>

        {profile.qrCodeDataUrl ? (
          <div style={{
            background: '#fff',
            padding: '14px',
            borderRadius: '16px',
            display: 'inline-block',
            boxShadow: '0 0 25px rgba(0, 242, 254, 0.3)',
            marginBottom: '18px',
            maxWidth: '100%'
          }}>
            <img src={profile.qrCodeDataUrl} alt={`Wi-Fi QR Code - ${profile.ssid || profile.name}`} style={{ width: '200px', height: '200px', maxWidth: '100%', objectFit: 'contain', display: 'block' }} />
          </div>
        ) : (
          <div style={{ padding: '16px', color: 'var(--accent-amber)', fontSize: '0.85rem' }}>
            QR Code unavailable for this profile.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
          <button className="btn-primary" onClick={handleDownload} disabled={!profile.qrCodeDataUrl} style={{ width: '100%' }}>
            <Download size={16} aria-hidden="true" />
            <span>{t('downloadQR')}</span>
          </button>
        </div>

      </div>
    </div>
  );
}
