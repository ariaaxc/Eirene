import React, { useEffect, useRef, useState } from 'react';
import { Button } from './ui-kit';
import { ReceiptProductPicker } from './ReceiptProductPicker';
import type { VoiceParsedItem } from '../api/voice';
import './voice-verification.css';

interface DraftVoiceItem { key: number; productId: number | null; name: string; grams: string }
interface VoiceVerificationModalProps {
  items: VoiceParsedItem[];
  onConfirm: (items: VoiceParsedItem[]) => void;
  onClose: () => void;
}

export function VoiceVerificationModal({ items, onConfirm, onClose }: VoiceVerificationModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [rows, setRows] = useState<DraftVoiceItem[]>(() => items.map((item, index) => ({ key: index, productId: item.product_id, name: item.name, grams: String(item.grams) })));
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
    onConfirm(rows.map(row => ({ product_id: row.productId!, name: row.name.trim(), grams: Number(row.grams), unit: 'г' })));
  };
  return <dialog ref={dialogRef} className="voice-verification" aria-labelledby="voice-verification-title" aria-describedby="voice-verification-description" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="voice-verification__heading"><div><p className="voice-verification__eyebrow">ГОЛОСОВОЙ ВВОД</p><h2 id="voice-verification-title">Проверьте продукты</h2></div><button ref={closeRef} type="button" className="voice-verification__close" aria-label="Закрыть окно" onClick={onClose}>×</button></div>
    <p id="voice-verification-description" className="voice-verification__description">Проверьте продукты и количество: сервер мог определить их приблизительно.</p>
    <form onSubmit={submit} noValidate>
      {rows.length ? <div className="voice-verification__list">{rows.map((row, index) => <fieldset className="voice-verification__item" key={row.key}><legend>Позиция {index + 1}</legend><div className="voice-verification__fields"><div className="voice-verification__field"><span>Продукт из каталога</span><ReceiptProductPicker index={index + 1} value={row.name} productId={row.productId} invalid={attempted && (row.productId === null || !row.name.trim())} onChange={(name, productId) => { setRows(current => current.map(item => item.key === row.key ? {...item, name, productId} : item)); setError(''); }} /></div><label className="voice-verification__field"><span>Количество, г</span><input className="eirena-input" aria-label={`Количество позиции ${index + 1}, г`} aria-invalid={attempted && !validGrams(row.grams)} type="number" inputMode="decimal" min="0.01" max="999999.99" step="0.01" value={row.grams} onChange={event => { const value = event.target.value; setRows(current => current.map(item => item.key === row.key ? {...item, grams: value} : item)); setError(''); }} /></label></div><div className="voice-verification__item-actions"><Button type="button" variant="ghost" size="sm" aria-label={`Удалить позицию ${index + 1}`} onClick={() => { setRows(current => current.filter(item => item.key !== row.key)); setError(''); }}>Удалить</Button></div></fieldset>)}</div> : <p className="voice-verification__empty">Подходящие продукты не найдены. Вернитесь к тексту и попробуйте изменить его.</p>}
      {error && <p className="voice-verification__error" role="alert">{error}</p>}
      <p className="voice-verification__note">Подтверждение сохраняет результат только на этом экране; продукты не добавляются в дневник.</p>
      <div className="voice-verification__actions">{rows.length > 0 && <Button type="submit">Подтвердить проверку</Button>}<Button type="button" variant="ghost" onClick={onClose}>Вернуться к тексту</Button></div>
    </form>
  </dialog>;
}
