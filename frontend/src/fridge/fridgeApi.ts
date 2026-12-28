import { api } from '../api';
import type { ProductUnit } from './units';

export interface FridgeProduct { id: number; name: string; quantity: number; unit: string; expires_at?: string | null }
export interface FridgeData { products: FridgeProduct[]; total_weight?: number; fill_percentage?: number }
interface ServerFridgeItem { id: number; quantity: number; unit?: string | null; expiration_date: string | null; product: { name: string } | null }

export async function getFridge(signal?: AbortSignal): Promise<FridgeData> {
  const { data } = await api.get<unknown>('/fridge', { signal });
  if (!Array.isArray(data) || !data.every((item: ServerFridgeItem) => item && typeof item.id === 'number' && typeof item.quantity === 'number' && (item.product === null || typeof item.product?.name === 'string'))) throw new Error('Неожиданный формат холодильника');
  const products: FridgeProduct[] = (data as ServerFridgeItem[]).map(item => ({ id: item.id, name: item.product?.name ?? 'Неизвестный продукт', quantity: item.quantity, unit: typeof item.unit === 'string' && item.unit.trim() ? item.unit : 'г', expires_at: item.expiration_date }));
  try {
    const volume = await api.get<{ total_weight: number; fill_percentage: number }>('/fridge/volume', { signal });
    return { products, total_weight: volume.data.total_weight, fill_percentage: volume.data.fill_percentage };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { products };
  }
}
export interface AddFridgeProduct { product_id: number; quantity: number; unit: ProductUnit; expiration_date?: string }
export async function addFridgeProduct(product: AddFridgeProduct): Promise<void> { await api.post('/fridge', product); }
export async function deleteFridgeProduct(id: number): Promise<void> { await api.delete(`/fridge/${id}`); }
export async function clearFridge(): Promise<void> { await api.delete('/fridge'); }
