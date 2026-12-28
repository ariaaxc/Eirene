import { api } from '../api';

export interface AlternativeProduct { id: number; name: string; calories: number; health_score: number | null }
export interface AlternativesResponse { original_product: string; category: string; alternatives: AlternativeProduct[] }

export async function getAlternatives(productId: number, signal?: AbortSignal): Promise<AlternativesResponse> {
  const { data } = await api.get<unknown>(`/products/${productId}/alternatives`, { signal });
  if (!data || typeof data !== 'object') throw new Error('Некорректный ответ сервера');
  const result = data as AlternativesResponse;
  if (typeof result.original_product !== 'string' || typeof result.category !== 'string' || !Array.isArray(result.alternatives) || !result.alternatives.every(item => item && typeof item.id === 'number' && typeof item.name === 'string' && typeof item.calories === 'number' && Number.isFinite(item.calories) && item.calories >= 0)) throw new Error('Некорректный ответ сервера');
  return result;
}
