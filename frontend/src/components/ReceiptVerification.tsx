import React, { useRef, useState } from 'react';
import { Button } from './ui-kit';
import { ReceiptProductPicker } from './ReceiptProductPicker';
import './receipt-verification.css';

/** Price is per unit, in rubles; quantity may be fractional. */
export interface ReceiptItem { name: string; product_id: number; price: number; quantity: number; raw_name?: string }
export type ReceiptDraftItem = Omit<ReceiptItem, 'product_id'> & { product_id: number | null };
export interface ReceiptVerificationProps {
  initialItems?: ReceiptDraftItem[];
  onConfirm?: (storeName: string, items: ReceiptItem[]) => void;
  onEdit?: () => void;
  isSubmitting?: boolean;
  confirmed?: boolean;
}
interface DraftItem { key: number; name: string; productId: number | null; rawName?: string; price: string; quantity: string }
const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });

function numberFrom(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function validPrice(value: string): boolean {
  const parsed = numberFrom(value);
  return parsed !== null && parsed >= 0 && /^\d+(?:[.,]\d{1,2})?$/.test(value);
}
function validQuantity(value: string): boolean {
  const parsed = numberFrom(value);
  return parsed !== null && parsed > 0 && /^\d+(?:[.,]\d{1,2})?$/.test(value);
}

export function ReceiptVerification({ initialItems = [], onConfirm, onEdit, isSubmitting = false, confirmed = false }: ReceiptVerificationProps) {
  const nextKey = useRef(initialItems.length);
  const [items, setItems] = useState<DraftItem[]>(() => initialItems.map((item, index) => ({ key: index, name: item.name, productId: item.product_id, rawName: item.raw_name, price: String(item.price), quantity: String(item.quantity) })));
  const [storeName, setStoreName] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState('');
  const update = (key: number, field: 'name' | 'price' | 'quantity', value: string) => {
    setItems(current => current.map(item => item.key === key ? { ...item, [field]: value } : item));
    setError(''); onEdit?.();
  };
  const updateProduct = (key: number, name: string, productId: number | null) => { setItems(current => current.map(item => item.key === key ? { ...item, name, productId } : item)); setError(''); onEdit?.(); };
  const add = () => { setItems(current => [...current, { key: nextKey.current++, name: '', productId: null, price: '', quantity: '1' }]); setError(''); onEdit?.(); };
  const remove = (key: number) => { setItems(current => current.filter(item => item.key !== key)); setError(''); onEdit?.(); };
  const amountsValid = items.every(item => validPrice(item.price) && validQuantity(item.quantity));
  const total = amountsValid ? items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0) : null;
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAttempted(true);
    if (isSubmitting || confirmed) return;
    if (!storeName.trim()) { setError('Укажите название магазина.'); return; }
    if (!items.length) { setError('Добавьте хотя бы одну позицию.'); return; }
    if (items.some(item => !item.name.trim() || item.productId === null || !validPrice(item.price) || !validQuantity(item.quantity))) {
      setError('Выберите все продукты из каталога и проверьте цены и количество.'); return;
    }
    setError('');
    onConfirm?.(storeName.trim(), items.map(item => ({ name: item.name.trim(), product_id: item.productId!, raw_name: item.rawName || item.name.trim(), price: Number(item.price), quantity: Number(item.quantity) })));
  };
  return <section className="receipt-review" aria-labelledby="receipt-review-title">
    <div className="receipt-review__heading"><div><p className="receipt-review__eyebrow">ПРОВЕРКА ПОКУПОК</p><h2 id="receipt-review-title">Проверьте чек</h2><p>Проверьте названия, цены за единицу и количество.</p></div><span className="receipt-review__count">{items.length} поз.</span></div>
    <form onSubmit={submit} noValidate aria-busy={isSubmitting}>
      <label className="receipt-review__field receipt-review__store"><span>Магазин</span><input className="eirena-input" aria-label="Магазин" maxLength={150} value={storeName} onChange={event => { setStoreName(event.target.value); setError(''); onEdit?.(); }} disabled={isSubmitting || confirmed} aria-invalid={attempted && !storeName.trim()} placeholder="Название магазина" /></label>
      {!items.length ? <div className="receipt-review__empty"><span aria-hidden="true">≡</span><h3>Позиций пока нет</h3><p>Добавьте продукты вручную.</p></div> : <div className="receipt-review__list">{items.map((item, index) => {
        const priceInvalid = !validPrice(item.price);
        const quantityInvalid = !validQuantity(item.quantity);
        const lineTotal = priceInvalid || quantityInvalid ? null : Number(item.price) * Number(item.quantity);
        return <fieldset className="receipt-review__item" key={item.key} disabled={isSubmitting || confirmed}><legend>Позиция {index + 1}</legend>
          {item.rawName && <p className="receipt-review__raw">В чеке: {item.rawName}</p>}
          <div className="receipt-review__fields"><div className="receipt-review__field receipt-review__field--name"><span>Продукт из каталога</span><ReceiptProductPicker index={index + 1} value={item.name} productId={item.productId} invalid={attempted && (!item.name.trim() || item.productId === null)} disabled={isSubmitting || confirmed} onChange={(name, productId) => updateProduct(item.key, name, productId)} /></div>
            <label className="receipt-review__field"><span>Цена за единицу, ₽</span><input className="eirena-input" aria-label={`Цена позиции ${index + 1}`} aria-invalid={attempted && priceInvalid} type="number" min="0" step="0.01" inputMode="decimal" value={item.price} onChange={event => update(item.key, 'price', event.target.value)} placeholder="0,00" /></label>
            <label className="receipt-review__field"><span>Количество</span><input className="eirena-input" aria-label={`Количество позиции ${index + 1}`} aria-invalid={attempted && quantityInvalid} type="number" min="0.01" step="0.01" inputMode="decimal" value={item.quantity} onChange={event => update(item.key, 'quantity', event.target.value)} /></label></div>
          <div className="receipt-review__item-bottom"><span>Сумма: <strong>{lineTotal === null ? '—' : currency.format(lineTotal)}</strong></span><Button type="button" variant="ghost" size="sm" aria-label={`Удалить позицию ${index + 1}`} onClick={() => remove(item.key)}>Удалить</Button></div>
        </fieldset>;
      })}</div>}
      <Button type="button" variant="secondary" className="receipt-review__add" onClick={add} disabled={isSubmitting || confirmed}>+ Добавить позицию</Button>
      <div className="receipt-review__total"><div><span>Итого</span><small>{amountsValid ? 'Цена × количество' : 'Укажите цены и количество'}</small></div><strong aria-live="polite">{total === null ? '—' : currency.format(total)}</strong></div>
      {error && <p className="receipt-review__error" role="alert">{error}</p>}
      <Button type="submit" loading={isSubmitting} disabled={confirmed}>{confirmed ? 'Чек подтверждён' : 'Подтвердить чек'}</Button>
    </form>
  </section>;
}
