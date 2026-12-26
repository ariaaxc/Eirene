import { describe, expect, it } from 'vitest';
import { getFreshness } from '../fridge/freshness';

describe('срок годности', () => {
  const today = new Date(2026, 0, 15, 12);
  it.each([
    ['2026-01-14', 'expired'],
    ['2026-01-15', 'soon'],
    ['2026-01-17', 'soon'],
    ['2026-01-18', 'fresh'],
    ['2026-02-30', 'unknown'],
    [null, 'unknown'],
  ] as const)('определяет состояние для %s', (date, expected) => {
    expect(getFreshness(date, today).kind).toBe(expected);
  });
});
