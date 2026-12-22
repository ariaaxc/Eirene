import React, { forwardRef, useId, useMemo, useState } from 'react';
import './styles.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  iconOnly?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  variant = 'primary', size = 'md', loading = false, fullWidth = false, iconOnly = false,
  children, disabled, className = '', ...props
}, ref) {
  return <button ref={ref} className={`eirena-button eirena-button--${variant} eirena-button--${size}${fullWidth ? ' eirena-button--full' : ''}${iconOnly ? ' eirena-button--icon' : ''} ${className}`} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
    {loading && <span className="eirena-button__spinner" aria-hidden="true" />}
    {children}
  </button>;
});

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: string;
  error?: string;
  startAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
}
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, required, id, startAdornment, endAdornment, className = '', ...props }, ref) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return <div className="eirena-field">
    {label && <label className="eirena-field__label" htmlFor={inputId}>{label}{required && <span className="eirena-field__required" aria-hidden="true">*</span>}</label>}
    <div className="eirena-input-wrap">
      {startAdornment && <span className="eirena-input__affix eirena-input__affix--start" aria-hidden="true">{startAdornment}</span>}
      <input ref={ref} id={inputId} required={required} className={`eirena-input${startAdornment ? ' eirena-input--with-start' : ''}${endAdornment ? ' eirena-input--with-end' : ''}${error ? ' eirena-input--error' : ''} ${className}`} aria-invalid={Boolean(error)} aria-describedby={errorId || hintId} {...props} />
      {endAdornment && <span className="eirena-input__affix eirena-input__affix--end" aria-hidden="true">{endAdornment}</span>}
    </div>
    {error ? <span id={errorId} className="eirena-field__error" role="alert">{error}</span> : hint ? <span id={hintId} className="eirena-field__hint">{hint}</span> : null}
  </div>;
});

export interface ProductCardProps {
  name: string;
  price: number | string;
  unit?: string;
  imageUrl?: string;
  imageAlt?: string;
  category?: string;
  quantity?: number;
  onQuantityChange?: (quantity: number) => void;
  onAdd?: () => void;
  addLabel?: string;
  children?: React.ReactNode;
}
export function ProductCard({ name, price, unit, imageUrl, imageAlt = '', category, quantity = 0, onQuantityChange, onAdd, addLabel = 'Добавить', children }: ProductCardProps) {
  const changeQuantity = (next: number) => onQuantityChange?.(Math.max(0, next));
  return <article className="eirena-card eirena-product-card">
    {imageUrl ? <img className="eirena-product-card__image" src={imageUrl} alt={imageAlt || name} /> : <div className="eirena-product-card__image" aria-hidden="true" />}
    <div className="eirena-product-card__body">
      {category && <span className="eirena-product-card__badge">{category}</span>}
      <h3 className="eirena-product-card__title">{name}</h3>
      {children}
      <div className="eirena-product-card__footer">
        <div><span className="eirena-product-card__price">{price}</span>{unit && <span className="eirena-product-card__unit"> / {unit}</span>}</div>
        {onQuantityChange ? <div className="eirena-stepper" aria-label={`Количество: ${quantity}`}>
          <Button variant="secondary" size="sm" iconOnly aria-label="Уменьшить количество" onClick={() => changeQuantity(quantity - 1)} disabled={quantity <= 0}>−</Button>
          <span className="eirena-stepper__value" aria-live="polite">{quantity}</span>
          <Button variant="secondary" size="sm" iconOnly aria-label="Увеличить количество" onClick={() => changeQuantity(quantity + 1)}>+</Button>
        </div> : onAdd ? <Button size="sm" onClick={onAdd}>{addLabel}</Button> : null}
      </div>
    </div>
  </article>;
}

export interface TableColumn<T> { key: string; header: React.ReactNode; render?: (row: T, index: number) => React.ReactNode; sortable?: boolean; }
export interface DataTableProps<T> { columns: TableColumn<T>[]; rows: T[]; rowKey?: (row: T, index: number) => React.Key; emptyMessage?: string; selectable?: boolean; selectedKeys?: React.Key[]; onSelectionChange?: (keys: React.Key[]) => void; }
export function DataTable<T>({ columns, rows, rowKey = (_, index) => index, emptyMessage = 'Нет данных', selectable = false, selectedKeys = [], onSelectionChange }: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find(item => item.key === sort.key);
    if (!column || !column.sortable) return rows;
    return [...rows].sort((a, b) => String((a as Record<string, unknown>)[sort.key] ?? '').localeCompare(String((b as Record<string, unknown>)[sort.key] ?? ''), undefined, { numeric: true }) * (sort.direction === 'asc' ? 1 : -1));
  }, [columns, rows, sort]);
  const toggleSort = (key: string) => setSort(current => current?.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' });
  const toggleSelection = (key: React.Key) => onSelectionChange?.(selectedKeys.includes(key) ? selectedKeys.filter(item => item !== key) : [...selectedKeys, key]);
  const allSelected = rows.length > 0 && rows.every((row, index) => selectedKeys.includes(rowKey(row, index)));
  const toggleAll = () => onSelectionChange?.(allSelected ? [] : rows.map(rowKey));
  return <div className="eirena-table-wrap"><table className="eirena-table"><thead><tr>
    {selectable && <th><input className="eirena-checkbox" type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Выбрать все строки" /></th>}
    {columns.map(column => <th key={column.key}>{column.sortable ? <button className="eirena-table__sort" type="button" onClick={() => toggleSort(column.key)}>{column.header}<span className="eirena-table__sort-icon" aria-hidden="true">{sort?.key === column.key ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}</span></button> : column.header}</th>)}
  </tr></thead><tbody>{sortedRows.length ? sortedRows.map((row, index) => { const key = rowKey(row, index); return <tr key={key}>{selectable && <td><input className="eirena-checkbox" type="checkbox" checked={selectedKeys.includes(key)} onChange={() => toggleSelection(key)} aria-label="Выбрать строку" /></td>}{columns.map(column => <td key={column.key}>{column.render ? column.render(row, index) : String((row as Record<string, unknown>)[column.key] ?? '—')}</td>)}</tr>; }) : <tr><td className="eirena-table__empty" colSpan={columns.length + (selectable ? 1 : 0)}>{emptyMessage}</td></tr>}</tbody></table></div>;
}

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> { padding?: 'none' | 'sm' | 'md' | 'lg'; }
export function Card({ padding = 'md', className = '', ...props }: CardProps) {
  return <div className={`eirena-card eirena-card--padding-${padding} ${className}`} {...props} />;
}

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> { caption?: string; }
export function Table({ caption, className = '', children, ...props }: TableProps) {
  return <div className="eirena-table-wrap"><table className={`eirena-table ${className}`} {...props}>{caption && <caption className="eirena-sr-only">{caption}</caption>}{children}</table></div>;
}
export const TableHead = (props: React.HTMLAttributes<HTMLTableSectionElement>) => <thead {...props} />;
export const TableBody = (props: React.HTMLAttributes<HTMLTableSectionElement>) => <tbody {...props} />;
export const TableRow = (props: React.HTMLAttributes<HTMLTableRowElement>) => <tr {...props} />;
export const TableHeader = (props: React.ThHTMLAttributes<HTMLTableCellElement>) => <th {...props} />;
export const TableCell = (props: React.TdHTMLAttributes<HTMLTableCellElement>) => <td {...props} />;
