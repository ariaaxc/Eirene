import { api } from '../api';
export interface PurchaseItem { name: string; price: number; quantity: number }
export interface PurchaseReceipt { id: number; purchased_at?: string | null; store_name?: string | null; total?: number | null; items: PurchaseItem[] }
interface ServerReceipt { id: number; purchased_at: string; store_name: string | null; total_amount: number; items: { raw_name: string; price: number; quantity: number }[] }
function isNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
export async function getPurchaseHistory(signal?: AbortSignal): Promise<PurchaseReceipt[]> {
  const { data } = await api.get<unknown>('/receipts', { signal });
  if (!Array.isArray(data) || !data.every((receipt: ServerReceipt) => receipt && typeof receipt.id === 'number' && isNumber(receipt.total_amount) && Array.isArray(receipt.items) && receipt.items.every(item => typeof item.raw_name === 'string' && isNumber(item.price) && isNumber(item.quantity)))) throw new Error('Неожиданный формат истории покупок');
  return (data as ServerReceipt[]).map(receipt => ({ id: receipt.id, purchased_at: receipt.purchased_at, store_name: receipt.store_name, total: receipt.total_amount, items: receipt.items.map(item => ({ name: item.raw_name, price: item.price, quantity: item.quantity })) }));
}
export async function deleteReceipt(id: number): Promise<void> { await api.delete(`/receipts/${id}`); }
export async function clearPurchaseHistory(): Promise<void> { await api.delete('/receipts'); }
