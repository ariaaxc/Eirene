import React, { useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import { Button, Input } from '../components';
import { addFridgeProduct } from '../fridge/fridgeApi';
import { getProducts, type CatalogProduct } from '../fridge/productsApi';
import { PRODUCT_UNITS, productUnit, type ProductUnit } from '../fridge/units';
import './add-fridge-product.css';

interface Props { onCancel: () => void; onAdded: () => void }

export function AddFridgeProduct({ onCancel, onAdded }: Props) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [catalogueState, setCatalogueState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<CatalogProduct | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<ProductUnit>('г');
  const [expiresAt, setExpiresAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const inputId = useId();
  const listId = useId();
  const filtered = products;

  useEffect(() => {
    if (selected) return;
    const controller = new AbortController();
    setCatalogueState('loading');
    const timer = window.setTimeout(() => {
      getProducts(query.trim(), controller.signal).then(result => { setProducts(result); setCatalogueState('ready'); }).catch(err => {
        if (!controller.signal.aborted && !axios.isCancel(err)) setCatalogueState('error');
      });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [attempt, query, selected]);

  const choose = (product: CatalogProduct) => {
    setSelected(product); setQuery(product.name); setOpen(false); setActive(-1); setError('');
  };
  const keyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') { setOpen(false); setActive(-1); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); setOpen(true);
      if (filtered.length) setActive(index => event.key === 'ArrowDown' ? Math.min(index + 1, filtered.length - 1) : index <= 0 ? filtered.length - 1 : index - 1);
    } else if (event.key === 'Enter' && open && active >= 0 && filtered[active]) {
      event.preventDefault(); choose(filtered[active]);
    }
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending.current) return;
    if (!selected) { setError('Выберите продукт из списка.'); return; }
    const amount = Number(quantity);
    if (!Number.isFinite(amount) || amount <= 0) { setError('Укажите количество больше нуля.'); return; }
    setError(''); pending.current = true; setSubmitting(true);
    try {
      await addFridgeProduct({ product_id: selected.id, quantity: amount, unit, ...(expiresAt ? { expiration_date: expiresAt } : {}) });
      onAdded();
    } catch (err) {
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setError(typeof detail === 'string' ? detail : 'Не удалось добавить продукт. Проверьте соединение с сервером и попробуйте снова.');
    } finally { pending.current = false; setSubmitting(false); }
  };

  return <section className="add-fridge" aria-labelledby="add-fridge-title">
    <div className="add-fridge__heading"><div><p className="fridge-kicker">НОВЫЙ ПРОДУКТ</p><h2 id="add-fridge-title">Добавить в холодильник</h2><p>Выберите продукт из каталога и укажите детали.</p></div></div>
    <form onSubmit={submit} className="add-fridge__form">
      <div className="eirena-field add-fridge__autocomplete">
        <label className="eirena-field__label" htmlFor={inputId}>Продукт <span className="eirena-field__required" aria-hidden="true">*</span></label>
        <input id={inputId} className="eirena-input" role="combobox" aria-autocomplete="list" aria-expanded={open && catalogueState === 'ready'} aria-controls={listId} aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined} aria-busy={catalogueState === 'loading'} autoComplete="off" placeholder="Начните вводить название" value={query} disabled={submitting} onFocus={() => { if (!selected) setOpen(true); }} onBlur={() => { setOpen(false); setActive(-1); }} onChange={event => { setQuery(event.target.value); setSelected(null); setActive(-1); setOpen(true); setError(''); }} onKeyDown={keyDown} />
        {catalogueState === 'loading' && <span className="eirena-field__hint" role="status">Загружаем каталог…</span>}
        {catalogueState === 'error' && <div className="add-fridge__catalogue-error" role="alert">Не удалось загрузить каталог. <button type="button" onClick={() => setAttempt(value => value + 1)}>Повторить</button></div>}
        {catalogueState === 'ready' && open && <div className="add-fridge__dropdown">{filtered.length ? <ul role="listbox" id={listId} className="add-fridge__list">{filtered.map((product, index) => <li key={product.id} id={`${listId}-${index}`} role="option" aria-selected={index === active} className={index === active ? 'add-fridge__option add-fridge__option--active' : 'add-fridge__option'} onMouseDown={event => event.preventDefault()} onClick={() => choose(product)} onMouseMove={() => setActive(index)}>{product.name}</li>)}</ul> : <p className="add-fridge__no-results" role="status">Продукты не найдены</p>}</div>}
      </div>
      <div className="add-fridge__row">
        <Input label="Количество" type="number" min="0.01" step="0.01" inputMode="decimal" value={quantity} onChange={event => setQuantity(event.target.value)} disabled={submitting} required />
        <label className="eirena-field"><span className="eirena-field__label">Единица измерения</span><select className="eirena-input add-fridge__select" value={unit} onChange={event => setUnit(productUnit(event.target.value))} disabled={submitting}>{PRODUCT_UNITS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      </div>
      <Input label="Годен до" type="date" value={expiresAt} onChange={event => setExpiresAt(event.target.value)} disabled={submitting} hint="Необязательно" />
      {error && <p className="add-fridge__error" role="alert">{error}</p>}
      <div className="add-fridge__actions"><Button type="submit" loading={submitting} disabled={catalogueState !== 'ready'}>Добавить продукт</Button><Button type="button" variant="ghost" disabled={submitting} onClick={onCancel}>Отмена</Button></div>
    </form>
  </section>;
}
