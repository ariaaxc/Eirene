export type Period = 'week' | 'month' | 'quarter';

/** Calendar periods use the browser's local date; the upper bound is exclusive. */
export function periodRange(anchor: string, period: Period): { start: Date; end: Date } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(anchor);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;

  if (period === 'week') {
    const start = new Date(year, month, day - (date.getDay() + 6) % 7);
    return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7) };
  }
  const firstMonth = period === 'quarter' ? Math.floor(month / 3) * 3 : month;
  return { start: new Date(year, firstMonth, 1), end: new Date(year, firstMonth + (period === 'quarter' ? 3 : 1), 1) };
}

export function localDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    const year = Number(match[1]), month = Number(match[2]) - 1, day = Number(match[3]);
    const result = new Date(year, month, day);
    return result.getFullYear() === year && result.getMonth() === month && result.getDate() === day ? result : null;
  }
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? new Date(instant.getFullYear(), instant.getMonth(), instant.getDate()) : null;
}

export function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
