import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button } from '../components';
import { deleteMeal, getDailyMeals, type DailyMeals, type Nutrition } from '../diary/diaryApi';
import { useAuth } from '../auth/AuthContext';
import { readGoals, writeGoals } from '../ration/goals';
import { AlternativesModal } from './AlternativesModal';
import { AddMeal, mealTypeLabels } from './AddMeal';
import { getProducts } from '../fridge/productsApi';
import './diary.css';

const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function Calories({ calories, goal }: { calories: number; goal: number | null }) {
  const percent = goal ? calories / goal * 100 : null;
  return <section className="diary-calories" aria-labelledby="diary-calories-title">
    <div className="diary-calories__header"><div><p className="diary-kicker">ВАШ ДЕНЬ</p><h2 id="diary-calories-title">Калории</h2></div><span className="diary-calories__icon" aria-hidden="true">✳</span></div>
    <div className="diary-calories__value"><strong>{format.format(calories)}</strong><span>ккал съедено</span></div>
    {goal && percent !== null ? <>
      <div className="diary-progress" role="progressbar" aria-label="Калории за день относительно цели" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(percent))} aria-valuetext={`${format.format(calories)} из ${format.format(goal)} ккал, ${format.format(percent)}%`}><span style={{width: `${Math.min(100, percent)}%`}} /></div>
      <div className="diary-calories__caption"><span>{format.format(calories)} из {format.format(goal)} ккал</span><strong>{percent > 100 ? `Выше цели на ${format.format(calories - goal)} ккал` : `Осталось ${format.format(goal - calories)} ккал`}</strong></div>
    </> : <p className="diary-calories__hint">Укажите свою дневную цель ниже, чтобы увидеть прогресс.</p>}
  </section>;
}
function Macros({ summary }: { summary: Nutrition }) {
  return <section className="diary-macros" aria-label="Белки, жиры и углеводы за день">
    <div className="diary-macro diary-macro--protein"><span>Белки</span><strong>{format.format(summary.proteins)} <small>г</small></strong><i aria-hidden="true" /></div>
    <div className="diary-macro diary-macro--fat"><span>Жиры</span><strong>{format.format(summary.fats)} <small>г</small></strong><i aria-hidden="true" /></div>
    <div className="diary-macro diary-macro--carbs"><span>Углеводы</span><strong>{format.format(summary.carbs)} <small>г</small></strong><i aria-hidden="true" /></div>
  </section>;
}
function GoalEditor({ goal, onChange, userId }: { goal: number | null; onChange: (value: number | null) => void; userId: number }) {
  const [value, setValue] = useState(goal === null ? '' : String(goal));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) { setError('Введите цель больше нуля.'); return; }
    try { writeGoals(userId, { ...readGoals(userId), target_calories: amount }); onChange(amount); setError(''); setSaved(true); }
    catch { setError('Не удалось сохранить цель в браузере.'); }
  };
  const clear = () => {
    try { const goals = readGoals(userId); delete goals.target_calories; writeGoals(userId, goals); onChange(null); setValue(''); setError(''); setSaved(false); }
    catch { setError('Не удалось удалить цель из браузера.'); }
  };
  return <section className="diary-goal" aria-labelledby="diary-goal-title"><div><p className="diary-kicker">ЛИЧНЫЙ ОРИЕНТИР</p><h2 id="diary-goal-title">Дневная цель</h2><p className="diary-goal__hint">Сохраняется только в этом браузере.</p></div>
    <form className="diary-goal__form" onSubmit={submit}><label className="diary-goal__label" htmlFor="calorie-goal">Цель, ккал</label><div className="diary-goal__controls"><input className="eirena-input" id="calorie-goal" type="number" min="1" step="1" inputMode="numeric" placeholder="Укажите цель" value={value} onChange={event => { setValue(event.target.value); setSaved(false); setError(''); }} required /><Button type="submit">Сохранить</Button>{goal !== null && <Button type="button" variant="ghost" onClick={clear}>Очистить</Button>}</div>{error && <p className="diary-goal__error" role="alert">{error}</p>}{saved && <p className="diary-goal__saved" role="status">Цель сохранена</p>}</form>
  </section>;
}

export function DiaryPage() {
  const { user } = useAuth();
  const userId = user!.id;
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [data, setData] = useState<DailyMeals | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [productNames, setProductNames] = useState<Record<number, string>>({});
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const deleteLock = useRef(false);
  const [selectedProduct, setSelectedProduct] = useState<number | null>(null);
  const [goal, setGoal] = useState<number | null>(() => readGoals(userId).target_calories ?? null);
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    getDailyMeals(controller.signal).then(result => { setData(result); setState('ready'); }).catch(error => { if (!controller.signal.aborted && !axios.isCancel(error)) setState('error'); });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    const controller = new AbortController();
    getProducts('', controller.signal, 1000).then(products => {
      if (!controller.signal.aborted) setProductNames(Object.fromEntries(products.map(product => [product.id, product.name])));
    }).catch(() => {});
    return () => controller.abort();
  }, [attempt]);
  const removeMeal = async (id: number) => {
    if (deleteLock.current) return;
    deleteLock.current = true; setDeleting(true); setDeleteError('');
    try { await deleteMeal(id); setAttempt(value => value + 1); }
    catch { setDeleteError('Не удалось удалить запись. Проверьте соединение и попробуйте снова.'); }
    finally { deleteLock.current = false; setDeleting(false); }
  };
  return <div className="diary-page"><div className="diary-heading"><div><p className="diary-kicker">ПИТАНИЕ И ПРИВЫЧКИ</p><h1>Дневник питания</h1><p>Всё, что вы съели за день</p></div><span className="diary-heading__mark" aria-hidden="true">✳</span></div>
    {state === 'loading' ? <section className="diary-message" role="status">Загружаем дневник…</section> : state === 'error' ? <section className="diary-message" role="alert"><span className="diary-message__icon" aria-hidden="true">!</span><h2>Не удалось загрузить дневник</h2><p>Проверьте соединение с сервером и попробуйте ещё раз.</p><Button type="button" variant="secondary" onClick={() => setAttempt(value => value + 1)}>Повторить</Button></section> : data && <>
      <Calories calories={data.summary_kbzhu.calories} goal={goal} />
      <Macros summary={data.summary_kbzhu} />
      <GoalEditor goal={goal} onChange={setGoal} userId={userId} />
      <AddMeal onAdded={() => setAttempt(value => value + 1)} />
      {deleteError && <p className="diary-add__error" role="alert">{deleteError}</p>}
      <section className="diary-meals" aria-labelledby="diary-meals-title"><div className="diary-meals__heading"><div><p className="diary-kicker">ВАШИ ЗАПИСИ</p><h2 id="diary-meals-title">Съедено за день</h2></div><span className="diary-meals__count">{data.meals.length} записей</span></div>
        {data.meals.length ? <div className="diary-meals__list">{data.meals.map((original, index) => { const meal = { ...original, name: productNames[original.productId] ?? original.name }; return <article className="diary-meal" key={meal.id ?? `${meal.productId}-${index}`}><div className="diary-meal__main"><div><h3><button type="button" className="diary-meal__product" aria-haspopup="dialog" onClick={() => setSelectedProduct(meal.productId)}>{meal.name}</button></h3><p>{mealTypeLabels[meal.mealType] || meal.mealType || "Приём пищи"}{meal.quantity !== null ? ` · ${format.format(meal.quantity)} г` : ""}</p><p>Б {format.format(meal.proteins)} г · Ж {format.format(meal.fats)} г · У {format.format(meal.carbs)} г</p></div><strong>{format.format(meal.calories)} <small>ккал</small></strong></div>{goal !== null && <div className="diary-meal__progress"><div className="diary-progress diary-progress--small" role="progressbar" aria-label={`${meal.name}: доля дневной цели калорий`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(meal.calories / goal * 100))} aria-valuetext={`${format.format(meal.calories)} из ${format.format(goal)} ккал`}><span style={{width:`${Math.min(100, meal.calories / goal * 100)}%`}} /></div><span>{format.format(meal.calories / goal * 100)}% цели</span></div>}<Button type="button" size="sm" variant="secondary" className="diary-meal__alternatives" aria-haspopup="dialog" aria-label={`Посмотреть альтернативы: ${meal.name}`} onClick={() => setSelectedProduct(meal.productId)}>Посмотреть альтернативы</Button>{meal.id !== null && <Button type="button" size="sm" variant="danger" className="diary-meal__alternatives" disabled={deleting} aria-label={`Удалить запись: ${meal.name}`} onClick={() => void removeMeal(meal.id!)}>Удалить</Button>}</article>; })}</div> : <div className="diary-empty"><span aria-hidden="true">◌</span><h3>Записей пока нет</h3><p>Съеденные блюда появятся здесь.</p></div>}
      </section>
    </>}
    {selectedProduct !== null && <AlternativesModal productId={selectedProduct} onClose={() => setSelectedProduct(null)} />}
  </div>;
}

