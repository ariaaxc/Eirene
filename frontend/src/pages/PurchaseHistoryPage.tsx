import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button } from '../components';
import { clearPurchaseHistory, deleteReceipt, getPurchaseHistory, type PurchaseReceipt } from '../history/historyApi';
import './purchase-history.css';

const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
const quantity = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });

function formatDate(value?: string | null): string {
  if (!value) return 'Дата не указана';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Дата не указана';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', ...( /^\d{4}-\d{2}-\d{2}$/.test(value) ? { timeZone: 'UTC' } : {}) }).format(date);
}

function ReceiptCard({ receipt, disabled, onDelete }: { receipt: PurchaseReceipt; disabled: boolean; onDelete: (id: number) => void }) {
  const total = receipt.total ?? (receipt.items.length ? receipt.items.reduce((sum, item) => sum + item.price * item.quantity, 0) : null);
  return <details className="history-card">
    <summary className="history-card__summary"><span className="history-card__icon" aria-hidden="true">▤</span><span className="history-card__description"><strong>{receipt.store_name?.trim() || 'Покупка'}</strong><span>{formatDate(receipt.purchased_at)} · {receipt.items.length} поз.</span></span><span className="history-card__total">{total === null ? '—' : currency.format(total)}</span><span className="history-card__arrow" aria-hidden="true">⌄</span></summary>
    <div className="history-card__content">
      {receipt.items.length ? <ul className="history-card__items">{receipt.items.map((item, index) => <li key={index}><div><strong>{item.name}</strong><span>{quantity.format(item.quantity)} × {currency.format(item.price)}</span></div><strong>{currency.format(item.price * item.quantity)}</strong></li>)}</ul> : <p className="history-card__empty">В чеке нет позиций.</p>}
      <div className="history-card__footer"><span>Итого по чеку</span><strong>{total === null ? '—' : currency.format(total)}</strong></div>
      <div className="history-card__actions"><Button type="button" size="sm" variant="danger" disabled={disabled} aria-label={`Удалить чек ${receipt.store_name?.trim() || 'Покупка'} №${receipt.id}`} onClick={() => onDelete(receipt.id)}>Удалить чек</Button></div>
    </div>
  </details>;
}

export function PurchaseHistoryPage() {
  const [receipts, setReceipts] = useState<PurchaseReceipt[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const pending = useRef(false);
  const remove = async (id?: number) => {
    if (pending.current) return;
    pending.current = true; setDeleting(true); setDeleteError(''); setConfirmClear(false);
    try {
      if (id === undefined) await clearPurchaseHistory();
      else await deleteReceipt(id);
    } catch {
      setDeleteError('Не удалось удалить чек. Проверьте соединение и попробуйте снова.');
      pending.current = false; setDeleting(false); return;
    }
    try { setReceipts(await getPurchaseHistory()); }
    catch { setState('error'); }
    finally { pending.current = false; setDeleting(false); }
  };
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    getPurchaseHistory(controller.signal).then(data => { setReceipts(data); setState('ready'); }).catch(error => { if (!controller.signal.aborted && !axios.isCancel(error)) setState('error'); });
    return () => controller.abort();
  }, [attempt]);
  return <div className="history-page"><div className="history-heading"><div><p className="history-kicker">ВАШИ ПОКУПКИ</p><h1>История покупок</h1><p>Чеки и продукты, которые вы добавили</p></div><span className="history-heading__mark" aria-hidden="true">▤</span></div>
    {state === 'loading' ? <section className="history-message" role="status">Загружаем историю покупок…</section> : state === 'error' ? <section className="history-message" role="alert"><span className="history-message__icon" aria-hidden="true">!</span><h2>Не удалось загрузить историю</h2><p>Проверьте соединение с сервером и попробуйте ещё раз.</p><Button type="button" variant="secondary" onClick={() => setAttempt(value => value + 1)}>Повторить</Button></section> : receipts.length === 0 ? <section className="history-message"><span className="history-message__empty" aria-hidden="true">▤</span><h2>Пока нет чеков</h2><p>Когда появятся покупки, они отобразятся здесь.</p></section> : <section aria-labelledby="history-list-title"><div className="history-list-heading"><div><p className="history-kicker">ВАШИ ЧЕКИ</p><h2 id="history-list-title">История чеков</h2></div><div className="history-list-actions"><span>{receipts.length} шт.</span><Button type="button" variant="danger" size="sm" disabled={deleting} onClick={() => setConfirmClear(true)}>Очистить всё</Button></div></div>{confirmClear && <section className="history-confirm" aria-labelledby="history-confirm-title"><h3 id="history-confirm-title">Удалить всю историю чеков?</h3><p>Это действие нельзя отменить.</p><div><Button type="button" variant="danger" disabled={deleting} onClick={() => void remove()}>Удалить все</Button><Button type="button" variant="ghost" disabled={deleting} onClick={() => setConfirmClear(false)}>Отмена</Button></div></section>}{deleteError && <p role="alert" className="history-delete-error">{deleteError}</p>}<div className="history-list">{receipts.map(receipt => <ReceiptCard key={receipt.id} receipt={receipt} disabled={deleting} onDelete={id => void remove(id)} />)}</div></section>}
  </div>;
}
