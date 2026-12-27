import { api } from '../api';
export interface CatalogProduct { id: number; name: string }
export async function getProducts(query = '', signal?: AbortSignal, limit = 20): Promise<CatalogProduct[]> {
  const { data } = await api.get<unknown>('/products', { params: { query, limit }, signal });
  if (!Array.isArray(data) || !data.every(item => item && typeof item.id === 'number' && typeof item.name === 'string')) throw new Error('Неожиданный формат каталога продуктов');
  return data;
}
