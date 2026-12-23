import { api } from './client';
import type { ReceiptItem } from '../components/ReceiptVerification';
export interface ScannedItem { product_id: number; raw_name: string; matched_name: string; price: number }
export async function scanReceipt(file: File): Promise<ScannedItem[]> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post<{ parsed_items: ScannedItem[] }>('/receipts/scan', form, { headers: { 'Content-Type': undefined }, timeout: 45000 });
  if (!Array.isArray(data?.parsed_items) || !data.parsed_items.every(item => typeof item.product_id === 'number' && typeof item.matched_name === 'string' && typeof item.raw_name === 'string' && typeof item.price === 'number' && Number.isFinite(item.price))) throw new Error('Некорректный ответ распознавания');
  return data.parsed_items;
}
export async function confirmReceipt(storeName: string, items: ReceiptItem[]): Promise<number> {
  const { data } = await api.post<{ receipt_id: number }>('/receipts/confirm', { store_name: storeName, items: items.map(item => ({ product_id: item.product_id, raw_name: item.raw_name || item.name, price: item.price, quantity: item.quantity })) });
  if (typeof data?.receipt_id !== 'number') throw new Error('Сервер не вернул номер сохранённого чека');
  return data.receipt_id;
}
export async function syncReceiptToFridge(id: number): Promise<void> { await api.post(`/receipts/${id}/sync-fridge`); }
