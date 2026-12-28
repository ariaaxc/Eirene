import { api } from './client';

export interface VoiceParsedItem { product_id: number; name: string; grams: number; unit: string; expiration_date?: string | null }
export interface VoiceParseResponse { user_id: number; raw_text: string; items: VoiceParsedItem[] }

export async function confirmVoice(items: VoiceParsedItem[]): Promise<void> {
  await api.post('/voice/confirm', { items });
}

export async function parseVoice(text: string, signal?: AbortSignal): Promise<VoiceParseResponse> {
  const { data } = await api.post<unknown>('/voice/parse', { text }, { signal });
  if (!data || typeof data !== 'object') throw new Error('Некорректный ответ сервера');
  const result = data as VoiceParseResponse;
  if (typeof result.user_id !== 'number' || typeof result.raw_text !== 'string' || !Array.isArray(result.items) || !result.items.every(item => item && typeof item.product_id === 'number' && typeof item.name === 'string' && typeof item.grams === 'number' && Number.isFinite(item.grams) && item.grams >= 0 && typeof item.unit === 'string')) throw new Error('Некорректный ответ сервера');
  return result;
}
