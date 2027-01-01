import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { LanguageProvider, useLanguage } from '../context/LanguageContext';
import { CELEBRATION_ENDS_AT, STORE_URL, nextCelebrationCheck } from '../celebration';
import StoreCelebration from './StoreCelebration';

const DAY = 24 * 60 * 60 * 1000;

function LanguageButton() {
  const { toggleLanguage } = useLanguage();
  return <button onClick={toggleLanguage}>lang</button>;
}

const renderPoster = () => render(
  <LanguageProvider>
    <StoreCelebration />
    <LanguageButton />
  </LanguageProvider>
);

const poster = () => screen.queryByTestId('store-celebration');

describe('StoreCelebration', () => {
  beforeEach(() => { vi.useFakeTimers({ now: CELEBRATION_ENDS_AT - 31 * DAY }); });
  afterEach(() => { vi.useRealTimers(); });

  it('announces the Store app in Turkish and English and links to its Store page', () => {
    renderPoster();
    expect(screen.getByRole('region', { name: 'FiWi Microsoft Store’da!' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Store’da aç' })).toHaveAttribute('href', STORE_URL);

    act(() => screen.getByRole('button', { name: 'lang' }).click());
    expect(screen.getByRole('region', { name: 'FiWi is on the Microsoft Store!' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Store' })).toHaveAttribute('href', STORE_URL);
  });

  it('stays on an open page for the whole month and then goes away by itself', () => {
    renderPoster();
    act(() => vi.advanceTimersByTime(30 * DAY));
    expect(poster()).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(DAY - 1));
    expect(poster()).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(poster()).toBeNull();
  });

  it('is not rendered at all after the end', () => {
    vi.setSystemTime(CELEBRATION_ENDS_AT);
    renderPoster();
    expect(poster()).toBeNull();
  });

  it('ends on Feb 1, 2027 in Turkey and never waits longer than a browser timer can', () => {
    expect(new Date(CELEBRATION_ENDS_AT).toISOString()).toBe('2027-02-01T20:59:59.000Z');
    expect(nextCelebrationCheck(CELEBRATION_ENDS_AT - 31 * DAY)).toBeLessThan(2 ** 31);
  });
});
