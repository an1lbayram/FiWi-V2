import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AuditTab from './AuditTab';
import { LanguageProvider } from '../context/LanguageContext';

function renderAudit(auditData) {
  return render(
    <LanguageProvider>
      <AuditTab auditData={auditData} />
    </LanguageProvider>
  );
}

describe('AuditTab', () => {
  it('uses a safe healthy default when audit data is missing', () => {
    renderAudit();

    expect(screen.getByRole('img', { name: 'Ağ Güvenlik Skoru: 100/100, Grade A+' })).toBeInTheDocument();
    expect(screen.getByText(/Tebrikler!/)).toBeInTheDocument();
  });

  it('renders audit issues and recommendations from the report', () => {
    renderAudit({
      score: 55,
      grade: 'D',
      issues: [{ severity: 'HIGH', issue: 'Open network', profile: 'Guest', detail: 'No password set.' }],
      recommendations: ['Enable WPA2 security.']
    });

    expect(screen.getByRole('img', { name: 'Ağ Güvenlik Skoru: 55/100, Grade D' })).toBeInTheDocument();
    expect(screen.getByText('[HIGH] Open network')).toBeInTheDocument();
    expect(screen.getByText('No password set.')).toBeInTheDocument();
    expect(screen.getByText('Enable WPA2 security.')).toBeInTheDocument();
  });
});
