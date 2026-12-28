import React, { useRef, useState } from 'react';
import { Button } from '../components';
import { ReceiptProductPicker } from '../components/ReceiptProductPicker';
import { addMeal, type MealType } from '../diary/diaryApi';
import { PRODUCT_UNITS, productUnit, type ProductUnit } from '../fridge/units';

const mealTypes: { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Завтрак' }, { value: 'lunch', label: 'Обед' },
  { value: 'dinner', label: 'Ужин' }, { value: 'snack', label: 'Перекус' },
];
export const mealTypeLabels: Record<string, string> = Object.fromEntries(mealTypes.map(type => [type.value, type.label]));

export function AddMeal({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState('');
  const [productId, setProductId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<ProductUnit>('г');
  const [mealType, setMealType] = useState<MealType>('breakfast');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Number(quantity);
    if (lock.current) return;
    if (productId === null || !quantity.trim() || !Number.isFinite(amount) || amount <= 0) { setError('Выберите продукт и укажите количество больше нуля.'); return; }
    lock.current = true; setPending(true); setError('');
    try { await addMeal(productId, amount, mealType, unit); onAdded(); }
    catch { setError('Не удалось добавить приём пищи. Проверьте соединение и попробуйте снова.'); }
    finally { lock.current = false; setPending(false); }
  };
  return <section className="diary-add" aria-labelledby="diary-add-title">
    <h2 id="diary-add-title">Добавить приём пищи</h2>
    <form onSubmit={submit} className="diary-add__form" noValidate>
      <div className="diary-add__field"><span>Продукт</span><ReceiptProductPicker label="Продукт" index={1} value={name} productId={productId} disabled={pending} onChange={(value, id) => { setName(value); setProductId(id); setError(''); }} /></div>
      <label className="diary-add__field"><span>Количество</span><input className="eirena-input" type="number" min="0.01" step="any" inputMode="decimal" value={quantity} disabled={pending} onChange={event => { setQuantity(event.target.value); setError(''); }} /></label>
      <label className="diary-add__field"><span>Единица измерения</span><select className="eirena-input" value={unit} disabled={pending} onChange={event => setUnit(productUnit(event.target.value))}>{PRODUCT_UNITS.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      {unit === 'шт' && <p className="diary-add__unit-hint">Сервер рассчитывает одну штуку как 100 г.</p>}
      <label className="diary-add__field"><span>Приём пищи</span><select className="eirena-input" value={mealType} disabled={pending} onChange={event => setMealType(event.target.value as MealType)}>{mealTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
      {error && <p className="diary-add__error" role="alert">{error}</p>}
      <Button type="submit" loading={pending}>Добавить</Button>
    </form>
  </section>;
}
