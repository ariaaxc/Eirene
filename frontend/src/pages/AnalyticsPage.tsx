import { useEffect, useRef, useState } from 'react';
import { Chart, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import { Button, Card } from '../components';
import { getDailyMeals, type Meal, type Nutrition } from '../diary/diaryApi';
import { ReceiptSpending } from './ReceiptSpending';
import './analytics.css';

Chart.register(LinearScale, LineController, LineElement, PointElement, Tooltip);

interface NutritionPoint extends Nutrition { time: number }
interface Metric { key: keyof Nutrition; label: string; color: string }

const calories: Metric[] = [{ key: 'calories', label: 'Калории', color: '#047857' }];
const macros: Metric[] = [
  { key: 'proteins', label: 'Белки', color: '#4338ca' },
  { key: 'fats', label: 'Жиры', color: '#b45309' },
  { key: 'carbs', label: 'Углеводы', color: '#0369a1' },
];
const clock = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function buildSeries(meals: Meal[]) {
  const timedMeals = meals.flatMap(meal => {
    const time = meal.eatenAt ? Date.parse(meal.eatenAt) : NaN;
    return Number.isFinite(time) ? [{ meal, time }] : [];
  }).sort((a, b) => a.time - b.time);

  const totals: Nutrition = { calories: 0, proteins: 0, fats: 0, carbs: 0 };
  const points: NutritionPoint[] = [];
  for (const { meal, time } of timedMeals) {
    totals.calories += meal.calories;
    totals.proteins += meal.proteins;
    totals.fats += meal.fats;
    totals.carbs += meal.carbs;
    const point = { time, ...totals };
    if (points[points.length - 1]?.time === time) points[points.length - 1] = point;
    else points.push(point);
  }
  return { points, undated: meals.length - timedMeals.length };
}

function NutritionChart({ title, unit, metrics, points }: {
  title: string; unit: string; metrics: Metric[]; points: NutritionPoint[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const halfHour = 30 * 60 * 1000;
    const timeRange = points.length === 1 ? { min: points[0].time - halfHour, max: points[0].time + halfHour } : {};
    const chart = new Chart(canvas.current, {
      type: 'line',
      data: { datasets: metrics.map(metric => ({
        label: metric.label,
        data: points.map(point => ({ x: point.time, y: point[metric.key] })),
        borderColor: metric.color,
        backgroundColor: metric.color,
        borderWidth: 2,
        pointRadius: 3,
      })) },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { type: 'linear', ...timeRange, ticks: { maxTicksLimit: 6, callback: value => clock.format(Number(value)) } },
          y: { beginAtZero: true, title: { display: true, text: unit } },
        },
        plugins: { tooltip: { callbacks: {
          title: ([point]) => point?.parsed.x == null ? '' : clock.format(point.parsed.x),
          label: point => `${point.dataset.label}: ${number.format(point.parsed.y ?? 0)} ${unit}`,
        } } },
      },
    });
    return () => chart.destroy();
  }, [metrics, points, unit]);

  return (
    <Card className="analytics__card">
      <h2>{title}</h2>
      <ul className="analytics__legend" aria-label="Линии графика">
        {metrics.map(metric => <li key={metric.key}>
          <span style={{ backgroundColor: metric.color }} aria-hidden="true" />{metric.label}
        </li>)}
      </ul>
      <div className="analytics__chart"><canvas ref={canvas} role="img" aria-label={`${title} за сегодня по времени приёма пищи`} /></div>
    </Card>
  );
}

type State = { status: 'loading' | 'error' } | ({ status: 'ready' } & ReturnType<typeof buildSeries>);

export function AnalyticsPage() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getDailyMeals(controller.signal).then(({ meals }) => {
      if (!controller.signal.aborted) setState({ status: 'ready', ...buildSeries(meals) });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' });
    });
    return () => controller.abort();
  }, [attempt]);

  return <div className="analytics">
    <header><h1>Аналитика питания</h1><p>Как менялись суммарные КБЖУ после приёмов пищи сегодня.</p></header>
    {state.status === 'loading' && <Card><p role="status">Загружаем данные дневника…</p></Card>}
    {state.status === 'error' && <Card>
      <p role="alert">Не удалось загрузить данные дневника.</p>
      <Button type="button" variant="secondary" onClick={() => {
        setState({ status: 'loading' });
        setAttempt(value => value + 1);
      }}>Повторить</Button>
    </Card>}
    {state.status === 'ready' && <>
      {state.points.length ? <>
        <NutritionChart title="Калории" unit="ккал" metrics={calories} points={state.points} />
        <NutritionChart title="Белки, жиры и углеводы" unit="г" metrics={macros} points={state.points} />
        <Card><details>
          <summary>Данные графиков в таблице</summary>
          <div className="analytics__table"><table>
            <thead><tr><th scope="col">Время</th><th scope="col">Калории, ккал</th><th scope="col">Белки, г</th><th scope="col">Жиры, г</th><th scope="col">Углеводы, г</th></tr></thead>
            <tbody>{state.points.map(point => <tr key={point.time}>
              <th scope="row">{clock.format(point.time)}</th>
              {[...calories, ...macros].map(metric => <td key={metric.key}>{number.format(point[metric.key])}</td>)}
            </tr>)}</tbody>
          </table></div>
        </details></Card>
      </> : <Card><p>{state.undated ? 'В записях нет времени приёма пищи, поэтому график пока недоступен.' : 'За сегодня пока нет записей в дневнике.'}</p></Card>}
      {state.points.length > 0 && state.undated > 0 && <p>Записей без времени приёма пищи вне графика: {state.undated}.</p>}
    </>}
    <ReceiptSpending />
  </div>;
}
