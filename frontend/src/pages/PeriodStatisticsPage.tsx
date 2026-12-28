import { useEffect, useMemo, useRef, useState } from 'react';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { Button, Card } from '../components';
import { getPurchaseHistory, type PurchaseReceipt } from '../history/historyApi';
import { dateInputValue, localDay, periodRange, type Period } from '../statistics/period';
import './period-statistics.css';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);
const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });

type LoadState = { status: 'loading' | 'error' } | { status: 'ready'; receipts: PurchaseReceipt[] };
interface DayTotal { date: Date; cents: number; count: number }

function calculate(receipts: PurchaseReceipt[], start: Date, end: Date) {
  const buckets = new Map<string, DayTotal>();
  let skipped = 0;
  for (const receipt of receipts) {
    const day = localDay(receipt.purchased_at);
    if (!day || receipt.total == null) { skipped++; continue; }
    if (day < start || day >= end) continue;
    const key = dateInputValue(day);
    const item = buckets.get(key) ?? { date: day, cents: 0, count: 0 };
    item.cents += Math.round(receipt.total * 100);
    item.count++;
    buckets.set(key, item);
  }
  const days = [...buckets.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
  return { days, skipped, count: days.reduce((sum, day) => sum + day.count, 0), cents: days.reduce((sum, day) => sum + day.cents, 0) };
}

function SpendingChart({ days }: { days: DayTotal[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: { labels: days.map(day => shortDate.format(day.date)), datasets: [{ label: 'Расходы', data: days.map(day => day.cents / 100), backgroundColor: '#047857', borderRadius: 5, maxBarThickness: 42 }] },
      options: { animation: false, responsive: true, maintainAspectRatio: false, scales: { x: { grid: { display: false }, ticks: { autoSkip: true, maxRotation: 0, maxTicksLimit: 8 } }, y: { beginAtZero: true, ticks: { callback: value => `${value} ₽` } } }, plugins: { tooltip: { callbacks: { label: point => currency.format(point.parsed.y ?? 0) } } } },
    });
    return () => chart.destroy();
  }, [days]);
  return <div className="period-statistics__chart"><canvas ref={canvas} role="img" aria-label="Расходы по дням выбранного периода" /></div>;
}

export function PeriodStatisticsPage({ view }: { view: 'statistics' | 'summary' }) {
  const [period, setPeriod] = useState<Period>('month');
  const [anchor, setAnchor] = useState(() => dateInputValue(new Date()));
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const range = useMemo(() => periodRange(anchor, period), [anchor, period]);
  const stats = useMemo(() => state.status === 'ready' && range ? calculate(state.receipts, range.start, range.end) : null, [state, range]);
  useEffect(() => {
    const controller = new AbortController();
    getPurchaseHistory(controller.signal).then(receipts => { if (!controller.signal.aborted) setState({ status: 'ready', receipts }); }).catch(() => { if (!controller.signal.aborted) setState({ status: 'error' }); });
    return () => controller.abort();
  }, [attempt]);
  const lastDay = range && new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate() - 1);
  return <div className="period-statistics"><header><h1>{view === 'statistics' ? 'Статистика' : 'Итоги месяца'}</h1><p>Покупки за выбранный календарный период</p></header>
    <Card className="period-statistics__filters"><div className="period-statistics__choices" role="group" aria-label="Период">{([{ value: 'week', label: 'Неделя' }, { value: 'month', label: 'Месяц' }, { value: 'quarter', label: 'Квартал' }] as const).map(option => <Button key={option.value} type="button" variant={period === option.value ? 'primary' : 'secondary'} aria-pressed={period === option.value} onClick={() => setPeriod(option.value)}>{option.label}</Button>)}</div><label>Дата внутри периода<input className="eirena-input" type="date" value={anchor} onChange={event => setAnchor(event.target.value)} /></label>{range && lastDay ? <p>{dateFormat.format(range.start)} — {dateFormat.format(lastDay)}</p> : <p role="alert">Укажите корректную дату.</p>}</Card>
    {state.status === 'loading' && <Card><p role="status">Загружаем покупки…</p></Card>}
    {state.status === 'error' && <Card><p role="alert">Не удалось загрузить историю покупок.</p><Button type="button" variant="secondary" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1); }}>Повторить</Button></Card>}
    {stats && <><div className="period-statistics__metrics"><Card><span>Расходы за период</span><strong>{currency.format(stats.cents / 100)}</strong></Card><Card><span>Чеков</span><strong>{stats.count}</strong></Card><Card><span>Средний чек</span><strong>{stats.count ? currency.format(stats.cents / 100 / stats.count) : '—'}</strong></Card></div>
      <Card><h2>Расходы по дням</h2>{stats.days.length ? <><SpendingChart days={stats.days} /><details><summary>Показать данные таблицей</summary><div className="period-statistics__table"><table><thead><tr><th scope="col">Дата</th><th scope="col">Чеков</th><th scope="col">Сумма</th></tr></thead><tbody>{stats.days.map(day => <tr key={dateInputValue(day.date)}><th scope="row">{dateFormat.format(day.date)}</th><td>{day.count}</td><td>{currency.format(day.cents / 100)}</td></tr>)}</tbody></table></div></details></> : <p>За выбранный период покупок нет.</p>}{stats.skipped > 0 && <p className="period-statistics__hint">Чеков без корректной даты или суммы не учтено: {stats.skipped}.</p>}</Card>
      {view === 'statistics' && <Card><h2>Питание за период</h2><p>Бэкенд пока возвращает КБЖУ только за сегодня. Данные за неделю, месяц и квартал ещё недоступны.</p></Card>}</>}
  </div>;
}
