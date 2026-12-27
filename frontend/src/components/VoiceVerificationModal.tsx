import React, { useEffect, useRef, useState } from 'react';
import { Button } from './ui-kit';
import { ReceiptProductPicker } from './ReceiptProductPicker';
import type { VoiceParsedItem } from '../api/voice';
import { PRODUCT_UNITS, productUnit, type ProductUnit } from '../fridge/units';
import './voice-verification.css';

interface DraftVoiceItem { key: number; productId: number | null; name: string; grams: string; unit: ProductUnit; expirationDate: string }
interface VoiceVerificationModalProps {
  items: VoiceParsedItem[];
  onConfirm: (items: VoiceParsedItem[]) => void;
  onClose: () => void;
  isSubmitting?: boolean;
  submitError?: string;
}

export function VoiceVerificationModal({ items, onConfirm, onClose, isSubmitting = false, submitError = '' }: VoiceVerificationModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [rows, setRows] = useState<DraftVoiceItem[]>(() => items.map((item, index) => ({ key: index, productId: item.product_id, name: item.name, grams: String(item.grams), unit: productUnit(item.unit), expirationDate: item.expiration_date ?? '' })));
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const dialog = dialogRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal(); closeRef.current?.focus();
    return () => { if (dialog?.open) dialog.close(); previous?.focus(); };
  }, []);
  const validGrams = (value: string) => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= 999999.99 && /^\d+(?:\.\d{1,2})?$/.test(value);
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAttempted(true);
    if (!rows.length) { setError('Нет продуктов для проверки.'); return; }
    if (rows.some(row => row.productId === null || !row.name.trim() || !validGrams(row.grams))) { setError('Выберите продукт из каталога и укажите корректное количество для каждой позиции.'); return; }
    if (isSubmitting) return;
    onConfirm(rows.map(row => ({ product_id: row.productId!, name: row.name.trim(), grams: Number(row.grams), unit: row.unit, expiration_date: row.expirationDate || null })));
  };
  return <dialog ref={dialogRef} className="voice-verification" aria-labelledby="voice-verification-title" aria-describedby="voice-verification-description" onCancel={event => { event.preventDefault(); if (!isSubmitting) onClose(); }}>
    <div className="voice-verification__heading"><div><p className="voice-verification__eyebrow">ГОЛОСОВОЙ ВВОД</p><h2 id="voice-verification-title">Проверьте продукты</h2></div><button ref={closeRef} type="button" className="voice-verification__close" aria-label="Закрыть окно" disabled={isSubmitting} onClick={onClose}>×</button></div>
    <p id="voice-verification-description" className="voice-verification__description">Проверьте продукты и количество: сервер мог определить их приблизительно.</p>
    <form onSubmit={submit} noValidate aria-busy={isSubmitting}>
      <fieldset disabled={isSubmitting} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      {rows.length ? <div className="voice-verification__list">{rows.map((row, index) => <fieldset className="voice-verification__item" key={row.key}><legend>Позиция {index + 1}</legend><div className="voice-verification__fields"><div className="voice-verification__field"><span>Продукт из каталога</span><ReceiptProductPicker index={index + 1} value={row.name} productId={row.productId} invalid={attempted && (row.productId === null || !row.name.trim())} onChange={(name, productId) => { setRows(current => current.map(item => item.key === row.key ? {...item, name, productId} : item)); setError(''); }} /></div><label className="voice-verification__field"><span>Количество</span><input className="eirena-input" aria-label={`Количество позиции ${index + 1}`} aria-invalid={attempted && !validGrams(row.grams)} type="number" inputMode="decimal" min="0.01" max="999999.99" step="0.01" value={row.grams} onChange={event => { const value = event.target.value; setRows(current => current.map(item => item.key === row.key ? {...item, grams: value} : item)); setError(''); }} /></label><label className="voice-verification__field"><span>Единица измерения</span><select className="eirena-input" aria-label={`Единица измерения позиции ${index + 1}`} value={row.unit} onChange={event => { const unit = productUnit(event.target.value); setRows(current => current.map(item => item.key === row.key ? { ...item, unit } : item)); }}>{PRODUCT_UNITS.map(value => <option key={value} value={value}>{value}</option>)}</select></label><label className="voice-verification__field"><span>Годен до (необязательно)</span><input className="eirena-input" aria-label={`Годен до: позиция ${index + 1} (необязательно)`} type="date" value={row.expirationDate} onChange={event => { const value = event.target.value; setRows(current => current.map(item => item.key === row.key ? { ...item, expirationDate: value } : item)); }} /></label></div><div className="voice-verification__item-actions"><Button type="button" variant="ghost" size="sm" aria-label={`Удалить позицию ${index + 1}`} onClick={() => { setRows(current => current.filter(item => item.key !== row.key)); setError(''); }}>Удалить</Button></div></fieldset>)}</div> : <p className="voice-verification__empty">Подходящие продукты не найдены. Вернитесь к тексту и попробуйте изменить его.</p>}
      {error && <p className="voice-verification__error" role="alert">{error}</p>}

      {submitError && <p className="voice-verification__error" role="alert">{submitError}</p>}
      <div className="voice-verification__actions">{rows.length > 0 && <Button type="submit" loading={isSubmitting}>Подтвердить проверку</Button>}<Button type="button" variant="ghost" onClick={onClose}>Вернуться к тексту</Button></div>
      </fieldset>
    </form>
  </dialog>;
}
