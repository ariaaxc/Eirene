import React, { useEffect, useRef, useState } from 'react';
import { Button } from './ui-kit';
import './receipt-upload.css';

const MAX_RECEIPT_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const ACCEPTED_FILES = 'image/jpeg,image/png,image/webp,application/pdf';

export interface ReceiptUploadProps {
  /** Called with a validated file, or null when the selection is cleared. */
  onFileChange?: (file: File | null) => void;
  disabled?: boolean;
}

export function ReceiptUpload({ onFileChange, disabled = false }: ReceiptUploadProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const clearInputs = () => {
    if (fileInput.current) fileInput.current.value = '';
    if (cameraInput.current) cameraInput.current.value = '';
  };
  const selectFile = (files: FileList | null) => {
    if (disabled) return;
    if (!files?.length) return;
    const next = files[0];
    let message = '';
    if (files.length !== 1) message = 'Выберите один файл с чеком.';
    else if (!ALLOWED_TYPES.includes(next.type)) message = 'Поддерживаются только JPG, PNG, WebP и PDF.';
    else if (next.size === 0) message = 'Файл пуст. Выберите другой чек.';
    else if (next.size > MAX_RECEIPT_SIZE) message = 'Файл слишком большой. Максимальный размер — 10 МБ.';
    clearInputs();
    if (message) { setFile(null); setError(message); onFileChange?.(null); return; }
    setError(''); setFile(next); onFileChange?.(next);
  };
  const clear = () => { clearInputs(); setFile(null); setError(''); onFileChange?.(null); };

  return <section className="receipt-upload" aria-labelledby="receipt-upload-title">
    <div className="receipt-upload__heading"><div><p className="receipt-upload__eyebrow">ДОБАВЛЕНИЕ ПОКУПОК</p><h2 id="receipt-upload-title">Чек из магазина</h2><p>Выберите файл или сфотографируйте чек.</p></div></div>
    <div className={`receipt-upload__dropzone${dragging ? ' receipt-upload__dropzone--active' : ''}`} aria-disabled={disabled}
      onDragEnter={event => { event.preventDefault(); if (!disabled) { dragDepth.current++; setDragging(true); } }}
      onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }}
      onDragLeave={event => { event.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
      onDrop={event => { event.preventDefault(); dragDepth.current = 0; setDragging(false); selectFile(event.dataTransfer.files); }}>
      <span className="receipt-upload__icon" aria-hidden="true">↥</span>
      <p className="receipt-upload__drop-title">Перетащите чек сюда</p>
      <p className="receipt-upload__drop-hint">JPG, PNG, WebP или PDF · до 10 МБ</p>
      <div className="receipt-upload__actions">
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => fileInput.current?.click()}>Выбрать файл</Button>
        <Button type="button" variant="secondary" className="receipt-upload__camera" disabled={disabled} onClick={() => cameraInput.current?.click()}>Сфотографировать</Button>
      </div>
      <input ref={fileInput} className="receipt-upload__input" type="file" accept={ACCEPTED_FILES} tabIndex={-1} aria-hidden="true" onChange={event => selectFile(event.target.files)} />
      <input ref={cameraInput} className="receipt-upload__input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" tabIndex={-1} aria-hidden="true" onChange={event => selectFile(event.target.files)} />
    </div>
    {error && <p className="receipt-upload__error" role="alert">{error}</p>}
    {file && <div className="receipt-upload__file" role="status">
      {preview ? <img className="receipt-upload__preview" src={preview} alt="Предпросмотр чека" /> : <span className="receipt-upload__pdf" aria-hidden="true">PDF</span>}
      <div className="receipt-upload__file-info"><strong>{file.name}</strong><span>{new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(file.size / 1024 / 1024)} МБ · файл выбран</span></div>
      <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={clear} aria-label="Удалить выбранный файл">Удалить</Button>
    </div>}
  </section>;
}
