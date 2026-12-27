import React, { useEffect, useId, useState } from 'react';
import axios from 'axios';
import { getProducts, type CatalogProduct } from '../fridge/productsApi';
import './receipt-verification.css';

interface Props { value: string; productId: number | null; onChange: (name: string, id: number | null) => void; disabled?: boolean; invalid?: boolean; index: number; label?: string }
export function ReceiptProductPicker({ value, productId, onChange, disabled, invalid, index, label }: Props) {
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  useEffect(() => {
    if (!open || productId !== null) return;
    const controller = new AbortController();
    setLoading(true); setError(false);
    const timer = window.setTimeout(() => getProducts(value.trim(), controller.signal).then(setItems).catch(err => { if (!controller.signal.aborted && !axios.isCancel(err)) setError(true); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }), 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [value, open, productId]);
  const select = (product: CatalogProduct) => { onChange(product.name, product.id); setOpen(false); setActive(-1); };
  return <div className="receipt-picker">
    <input className="eirena-input" aria-label={label ?? `Название позиции ${index}`} role="combobox" aria-autocomplete="list" aria-expanded={open && productId === null} aria-controls={listId} aria-activedescendant={open && active >= 0 && items[active] ? `${listId}-${active}` : undefined} aria-invalid={invalid} aria-busy={loading} autoComplete="off" value={value} disabled={disabled} placeholder="Найдите продукт" onFocus={() => { if (productId === null) setOpen(true); }} onBlur={() => { setOpen(false); setActive(-1); }} onChange={event => { onChange(event.target.value, null); setItems([]); setActive(-1); setOpen(true); }} onKeyDown={event => { if (event.key === 'Escape') { if (open) { event.preventDefault(); event.stopPropagation(); } setOpen(false); setActive(-1); } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); if (items.length) setActive(i => event.key === 'ArrowDown' ? Math.min(i + 1, items.length - 1) : i <= 0 ? items.length - 1 : i - 1); } else if (event.key === 'Enter' && open && active >= 0 && items[active]) { event.preventDefault(); select(items[active]); } }} />
    {productId !== null && <small className="receipt-picker__selected">Выбран из каталога</small>}
    {open && productId === null && <div className="receipt-picker__dropdown"><ul id={listId} role="listbox">{items.map((product, i) => <li id={`${listId}-${i}`} role="option" aria-selected={active === i} className={active === i ? 'receipt-picker__active' : ''} key={product.id} onMouseDown={event => event.preventDefault()} onClick={() => select(product)} onMouseMove={() => setActive(i)}>{product.name}</li>)}</ul>{loading ? <p role="status">Ищем продукты…</p> : error ? <p role="status">Не удалось загрузить каталог. Измените запрос.</p> : !items.length ? <p role="status">Продукты не найдены</p> : null}</div>}
  </div>;
}

