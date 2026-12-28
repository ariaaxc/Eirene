import { api } from './client';
import type { ReceiptItem } from '../components/ReceiptVerification';
export interface ScannedItem { product_id: number | null; raw_name: string; clean_name: string; matched_name: string | null; name: string; price: number; quantity: number; confidence: number }
export async function scanReceipt(file: File): Promise<ScannedItem[]> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post<{ parsed_items?: ScannedItem[]; items?: ScannedItem[] }>('/receipts/scan', form, { headers: { 'Content-Type': undefined }, timeout: 45000 });
  const items = data?.parsed_items ?? data?.items;
  if (!Array.isArray(items) || !items.every(item => item && (item.product_id === null || (typeof item.product_id === 'number' && Number.isFinite(item.product_id))) && typeof item.raw_name === 'string' && typeof item.name === 'string' && (item.matched_name === null || typeof item.matched_name === 'string') && typeof item.price === 'number' && Number.isFinite(item.price) && typeof item.quantity === 'number' && Number.isFinite(item.quantity))) throw new Error('Некорректный ответ распознавания');
  return items;
}
export async function confirmReceipt(storeName: string, items: ReceiptItem[]): Promise<number> {
  const { data } = await api.post<{ receipt_id: number }>('/receipts/confirm', { store_name: storeName, items: items.map(item => ({ product_id: item.product_id, raw_name: item.raw_name || item.name, price: item.price, quantity: item.quantity })) });
  if (typeof data?.receipt_id !== 'number') throw new Error('Сервер не вернул номер сохранённого чека');
  return data.receipt_id;
}
export async function syncReceiptToFridge(id: number): Promise<void> { await api.post(`/receipts/${id}/sync-fridge`); }
