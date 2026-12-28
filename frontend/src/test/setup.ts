import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Node 26 exposes an uninitialised localStorage; use an isolated Storage for jsdom.
const values = new Map<string, string>();
const storage: Storage = {
  get length() { return values.size; },
  clear: () => values.clear(),
  getItem: key => values.get(String(key)) ?? null,
  key: index => [...values.keys()][index] ?? null,
  removeItem: key => { values.delete(String(key)); },
  setItem: (key, value) => { values.set(String(key), String(value)); },
};
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });

afterEach(() => {
  cleanup();
  storage.clear();
  vi.restoreAllMocks();
});
