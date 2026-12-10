import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

const storage = new Map();
const fallbackStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear()
};
let testStorage;
try {
  testStorage = window.localStorage;
} catch {
  testStorage = undefined;
}

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: testStorage || fallbackStorage
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom does not implement matchMedia; ThemeContext reads it on first render
// to pick a default light/dark theme.
if (!window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }));
}

// jsdom does not implement clipboard; PasswordsTab copies passwords via it.
if (!navigator.clipboard) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    writable: true,
    configurable: true
  });
}
