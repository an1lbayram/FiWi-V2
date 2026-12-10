import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QRModal from './QRModal';
import { LanguageProvider } from '../context/LanguageContext';

function renderModal(profile, onClose = vi.fn()) {
  return {
    onClose,
    ...render(
      <LanguageProvider>
        <QRModal profile={profile} onClose={onClose} />
      </LanguageProvider>
    )
  };
}

describe('QRModal', () => {
  it('renders an accessible dialog with the profile QR image', () => {
    renderModal({ ssid: 'HomeNetwork', qrCodeDataUrl: 'data:image/png;base64,abc' });

    expect(screen.getByRole('dialog', { name: 'HomeNetwork' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Wi-Fi QR Code - HomeNetwork' })).toHaveAttribute(
      'src',
      'data:image/png;base64,abc'
    );
    expect(screen.getByRole('button', { name: 'close' })).toBeInTheDocument();
  });

  it('closes on Escape and from the close button', async () => {
    const onClose = vi.fn();
    renderModal({ name: 'Guest', qrCodeDataUrl: 'data:image/png;base64,abc' }, onClose);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.setup().click(screen.getByRole('button', { name: 'close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows an unavailable state and disables download when no QR image exists', () => {
    renderModal({ ssid: 'OpenNetwork' });

    expect(screen.getByText('QR Code unavailable for this profile.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'QR Resmi İndir' })).toBeDisabled();
  });
});
