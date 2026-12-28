import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button } from '../components';
import { getAlternatives, type AlternativesResponse } from '../diary/alternativesApi';
import './alternatives-modal.css';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

export function AlternativesModal({ productId, onClose }: { productId: number; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [data, setData] = useState<AlternativesResponse | null>(null);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    closeRef.current?.focus();
    return () => { if (dialog?.open) dialog.close(); previous?.focus(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setState('loading'); setData(null); setMessage('');
    getAlternatives(productId, controller.signal).then(result => { setData(result); setState('ready'); }).catch(error => {
      if (controller.signal.aborted || axios.isCancel(error)) return;
      setMessage(axios.isAxiosError(error) && error.response?.status === 404 ? 'Продукт не найден в каталоге.' : 'Не удалось загрузить варианты. Проверьте соединение и попробуйте ещё раз.');
      setState('error');
    });
    return () => controller.abort();
  }, [productId, attempt]);

  return <dialog ref={dialogRef} className="alternatives-modal" aria-labelledby="alternatives-title" aria-describedby="alternatives-description" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }}>
    <div className="alternatives-modal__header"><div><p className="alternatives-modal__eyebrow">ИДЕИ ДЛЯ СРАВНЕНИЯ</p><h2 id="alternatives-title">Возможные альтернативы</h2></div><button ref={closeRef} type="button" className="alternatives-modal__close" aria-label="Закрыть окно" onClick={onClose}>×</button></div>
    <p id="alternatives-description" className="alternatives-modal__description">Сравните варианты из той же категории. Сервер выбирает продукты с меньшей калорийностью или более высокой оценкой в базе.</p>
    {state === 'loading' ? <div className="alternatives-modal__state" role="status">Ищем альтернативы…</div> : state === 'error' ? <div className="alternatives-modal__state" role="alert"><p>{message}</p><Button type="button" variant="secondary" size="sm" onClick={() => setAttempt(value => value + 1)}>Повторить</Button></div> : data && <>
      <div className="alternatives-modal__original"><span>Исходный продукт</span><strong>{data.original_product}</strong><small>{data.category}</small></div>
      {data.alternatives.length ? <ul className="alternatives-modal__list">{data.alternatives.map(product => <li key={product.id}><span className="alternatives-modal__icon" aria-hidden="true">✳</span><strong>{product.name}</strong><span className="alternatives-modal__calories">{number.format(product.calories)} ккал / 100 г</span></li>)}</ul> : <div className="alternatives-modal__state"><p>В этой категории пока нет подходящих альтернатив.</p></div>}
      <p className="alternatives-modal__note">Это варианты для сравнения. Запись дневника не меняется автоматически.</p>
    </>}
  </dialog>;
}
