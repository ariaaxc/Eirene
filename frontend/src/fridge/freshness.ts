export type Freshness = 'fresh' | 'soon' | 'expired' | 'unknown';
export interface FreshnessInfo { kind: Freshness; label: string; dateLabel?: string }

/** Expiry dates represent calendar days; today remains usable until the end of the day. */
export function getFreshness(value?: string | null, now = new Date()): FreshnessInfo {
  if (typeof value !== 'string') return { kind: 'unknown', label: 'Срок не указан' };
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  if (!match) return { kind: 'unknown', label: 'Срок не указан' };
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const expires = new Date(Date.UTC(year, month - 1, day));
  if (expires.getUTCFullYear() !== year || expires.getUTCMonth() !== month - 1 || expires.getUTCDate() !== day) return { kind: 'unknown', label: 'Срок не указан' };
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((expires.getTime() - today) / 86400000);
  const dateLabel = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(expires);
  if (days < 0) return { kind: 'expired', label: 'Срок истёк', dateLabel };
  if (days === 0) return { kind: 'soon', label: 'Истекает сегодня', dateLabel };
  if (days <= 2) return { kind: 'soon', label: days === 1 ? 'Остался 1 день' : 'Осталось 2 дня', dateLabel };
  return { kind: 'fresh', label: 'Свежий', dateLabel };
}
