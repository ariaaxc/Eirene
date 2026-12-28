import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button } from '../components';
import { ProgressRing } from '../components/ProgressRing';
import { useAuth } from '../auth/AuthContext';
import { getDailyMeals, type Nutrition } from '../diary/diaryApi';
import { readGoals, writeGoals } from '../ration/goals';
import { generateRation, type NutritionTargets, type RationResult } from '../ration/rationApi';
import './meal-plan.css';

type GoalKey = keyof NutritionTargets;
const measures: { key: GoalKey; actual: keyof Nutrition; label: string; unit: string; color: string }[] = [
  {key:'target_calories', actual:'calories', label:'Калории', unit:'ккал', color:'#059669'},
  {key:'target_proteins', actual:'proteins', label:'Белки', unit:'г', color:'#6366f1'},
  {key:'target_fats', actual:'fats', label:'Жиры', unit:'г', color:'#e99a16'},
  {key:'target_carbs', actual:'carbs', label:'Углеводы', unit:'г', color:'#3b82f6'},
];
const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
function parseGoal(value: string): number | null { const n = Number(value); return value.trim() && Number.isFinite(n) && n > 0 ? n : null; }
type DraftGoals = Record<GoalKey, string>;
function draftFrom(userId: number): DraftGoals { const saved = readGoals(userId); return { target_calories: saved.target_calories?.toString() ?? '', target_proteins: saved.target_proteins?.toString() ?? '', target_fats: saved.target_fats?.toString() ?? '', target_carbs: saved.target_carbs?.toString() ?? '' }; }

export function MealPlanPage() {
  const { user } = useAuth();
  const userId = user!.id;
  const [draft, setDraft] = useState<DraftGoals>(() => draftFrom(userId));
  const [summary, setSummary] = useState<Nutrition | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [generation, setGeneration] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle');
  const [result, setResult] = useState<RationResult | null>(null);
  const [formError, setFormError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const pending = useRef(false);
  useEffect(() => { const controller = new AbortController(); setLoadState('loading'); getDailyMeals(controller.signal).then(data => { setSummary(data.summary_kbzhu); setLoadState('ready'); }).catch(error => { if (!controller.signal.aborted && !axios.isCancel(error)) { setSummary(null); setLoadState('error'); } }); return () => controller.abort(); }, [attempt]);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (pending.current) return;
    const values = measures.map(measure => parseGoal(draft[measure.key]));
    if (values.some(value => value === null)) { setFormError('Укажите все четыре цели числами больше нуля.'); return; }
    const targets: NutritionTargets = { target_calories: values[0]!, target_proteins: values[1]!, target_fats: values[2]!, target_carbs: values[3]! };
    try { writeGoals(userId, targets); setSaveNotice('Цели сохранены в этом браузере.'); } catch { setSaveNotice('Не удалось сохранить цели в браузере; генерация всё равно возможна.'); }
    setFormError(''); setResult(null); setGeneration('loading'); pending.current = true;
    try { setResult(await generateRation(targets)); setGeneration('ready'); }
    catch (error) { if (axios.isAxiosError(error) && typeof error.response?.data?.detail === 'string') setFormError(error.response.data.detail); else setFormError('Не удалось сгенерировать рацион. Проверьте соединение и попробуйте ещё раз.'); setGeneration('error'); }
    finally { pending.current = false; }
  };
  return <div className="meal-plan"><header className="meal-plan__heading"><div><p className="meal-plan__eyebrow">ПИТАНИЕ И ПРИВЫЧКИ</p><h1>План питания на день</h1><p>Ваши цели, прогресс и идеи для оставшихся приёмов пищи</p></div><span className="meal-plan__mark" aria-hidden="true">✳</span></header>
    <section className="meal-plan__card" aria-labelledby="plan-progress-title"><div className="meal-plan__section-heading"><div><p className="meal-plan__eyebrow">СЕГОДНЯ</p><h2 id="plan-progress-title">Выполнение целей</h2></div><span className="meal-plan__label">По данным дневника</span></div>
      {loadState === 'loading' && <p className="meal-plan__state" role="status">Загружаем данные дневника…</p>}
      {loadState === 'error' && <div className="meal-plan__state" role="alert">
        <p>Не удалось загрузить данные дневника.</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => setAttempt(n => n + 1)}>Повторить</Button>
      </div>}
      {loadState === 'ready' && summary && <div className="meal-plan__charts">
        {measures.map(measure => {
          const goal = parseGoal(draft[measure.key]);
          const eaten = summary[measure.actual];
          const percent = goal === null ? null : eaten / goal * 100;
          const displayText = percent === null ? '—' : `${format.format(percent)}%`;
          const valueText = goal === null ? undefined : `${format.format(eaten)} из ${format.format(goal)} ${measure.unit}, ${displayText}`;

          return <div className="meal-plan__metric" key={measure.key}>
            <ProgressRing percent={percent} color={measure.color} label={`Выполнение цели: ${measure.label}`}
              valueText={valueText} displayText={displayText} />
            <strong className="meal-plan__metric-name">{measure.label}</strong>
            <span>{format.format(eaten)} {goal === null ? '' : `/ ${format.format(goal)}`} {measure.unit}</span>
          </div>;
        })}
      </div>}
      <p className="meal-plan__footnote">Диаграммы показывают съеденное из дневника. Укажите цели ниже, чтобы увидеть процент выполнения.</p>
    </section>
    <section className="meal-plan__card" aria-labelledby="plan-goals-title"><div className="meal-plan__section-heading"><div><p className="meal-plan__eyebrow">ВАШИ ОРИЕНТИРЫ</p><h2 id="plan-goals-title">Дневные цели</h2></div></div><p className="meal-plan__description">Введите свои цели. Они сохраняются только в этом браузере.</p>
      <form onSubmit={submit} noValidate><div className="meal-plan__fields">{measures.map(measure => <label className="meal-plan__field" key={measure.key}><span>{measure.label}, {measure.unit}</span><input className="eirena-input" type="number" inputMode="decimal" min="0.01" step="any" value={draft[measure.key]} disabled={generation === 'loading'} aria-invalid={Boolean(formError && parseGoal(draft[measure.key]) === null)} onChange={event => { setDraft(current => ({...current, [measure.key]:event.target.value})); setFormError(''); setSaveNotice(''); setResult(null); setGeneration('idle'); }} placeholder="Укажите цель" /></label>)}</div>
        <p className="meal-plan__notice">Сейчас сервер подбирает рецепты только по калориям. Цели по белкам, жирам и углеводам в подборе пока не учитываются.</p>
        {formError && <p className="meal-plan__error" role="alert">{formError}</p>}{saveNotice && <p className="meal-plan__save" role="status">{saveNotice}</p>}
        <Button type="submit" size="lg" loading={generation === 'loading'}>Сгенерировать рацион</Button>
      </form>
    </section>
    {generation === 'ready' && result && <section className="meal-plan__card" aria-labelledby="plan-result-title"><div className="meal-plan__section-heading"><div><p className="meal-plan__eyebrow">ПРЕДЛОЖЕНИЕ НА СЕГОДНЯ</p><h2 id="plan-result-title">Ваш рацион</h2></div><span className="meal-plan__label">{format.format(result.ration_calories)} ккал</span></div><p className="meal-plan__description">Съедено: {format.format(result.eaten_today)} ккал · До цели оставалось: {format.format(result.remaining_deficit)} ккал.</p>{result.recipes.length ? <ul className="meal-plan__recipes">{result.recipes.map((recipe, index) => <li key={`${recipe}-${index}`}><span aria-hidden="true">✳</span><strong>{recipe}</strong></li>)}</ul> : <p className="meal-plan__empty">Сервер не предложил подходящих рецептов.</p>}<p className="meal-plan__footnote">Подобранные блюда не добавляются в дневник автоматически.</p></section>}
  </div>;
}
