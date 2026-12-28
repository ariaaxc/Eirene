import { useEffect, useMemo, useRef, useState } from 'react';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { Button, Card } from '../components';
import { getPurchaseHistory, type PurchaseReceipt } from '../history/historyApi';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

type Grouping = 'day' | 'month';
type LoadState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; receipts: PurchaseReceipt[] };

const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
const axisNumber = new Intl.NumberFormat('ru-RU');
const dayLabel = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('ru-RU', { year: 'numeric', month: 'long', timeZone: 'UTC' });

function purchaseDay(value: PurchaseReceipt['purchased_at']): string | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return date.toISOString().slice(0, 10) === value ? value : null;
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function groupSpending(receipts: PurchaseReceipt[], grouping: Grouping) {
  const buckets = new Map<string, number>();
  let skipped = 0;
  for (const receipt of receipts) {
    const day = purchaseDay(receipt.purchased_at);
    if (day === null || receipt.total == null) {
      skipped++;
      continue;
    }
    const key = grouping === 'day' ? day : day.slice(0, 7);
    buckets.set(key, (buckets.get(key) ?? 0) + Math.round(receipt.total * 100));
  }

  const points = [...buckets].sort(([a], [b]) => a.localeCompare(b)).map(([key, kopecks]) => ({
    key,
    kopecks,
    label: grouping === 'day' ? dayLabel.format(new Date(key)) : monthLabel.format(new Date(`${key}-01`)),
  }));
  return { points, skipped, total: points.reduce((sum, point) => sum + point.kopecks, 0) / 100 };
}

function SpendingChart({ points, grouping }: {
  points: ReturnType<typeof groupSpending>['points'];
  grouping: Grouping;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: {
        labels: points.map(point => point.label),
        datasets: [{
          label: 'Расходы',
          data: points.map(point => point.kopecks / 100),
          backgroundColor: '#047857',
          borderRadius: 5,
          maxBarThickness: 44,
        }],
      },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: true, maxRotation: 0, maxTicksLimit: 8 } },
          y: { beginAtZero: true, ticks: { callback: value => `${axisNumber.format(Number(value))} ₽` } },
        },
        plugins: { tooltip: { callbacks: {
          label: point => `Расходы: ${currency.format(point.parsed.y ?? 0)}`,
        } } },
      },
    });
    return () => chart.destroy();
  }, [points]);

  return <div className="analytics__chart">
    <canvas ref={canvas} role="img" aria-label={grouping === 'day' ? 'Расходы по чекам по дням' : 'Расходы по чекам по месяцам'} />
  </div>;
}

export function ReceiptSpending() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [grouping, setGrouping] = useState<Grouping>('day');
  const [attempt, setAttempt] = useState(0);
  const spending = useMemo(
    () => state.status === 'ready' ? groupSpending(state.receipts, grouping) : null,
    [state, grouping],
  );

  useEffect(() => {
    const controller = new AbortController();
    getPurchaseHistory(controller.signal).then(receipts => {
      if (!controller.signal.aborted) setState({ status: 'ready', receipts });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' });
    });
    return () => controller.abort();
  }, [attempt]);

  return <section aria-labelledby="receipt-spending-title">
    <Card className="analytics__card">
      <div className="analytics__spending-header">
        <h2 id="receipt-spending-title">Расходы по чекам</h2>
        {spending && spending.points.length > 0 && <label>
          Группировка
          <select className="eirena-input" value={grouping} onChange={event => setGrouping(event.target.value === 'month' ? 'month' : 'day')}>
            <option value="day">По дням</option>
            <option value="month">По месяцам</option>
          </select>
        </label>}
      </div>
      {state.status === 'loading' && <p role="status">Загружаем чеки…</p>}
      {state.status === 'error' && <>
        <p role="alert">Не удалось загрузить чеки.</p>
        <Button type="button" variant="secondary" onClick={() => {
          setState({ status: 'loading' });
          setAttempt(value => value + 1);
        }}>Повторить</Button>
      </>}
      {spending && (spending.points.length > 0 ? <>
        <p>Всего по чекам на графике <strong>{currency.format(spending.total)}</strong></p>
        <SpendingChart points={spending.points} grouping={grouping} />
        {spending.skipped > 0 && <p>Чеков без даты или суммы вне графика: {spending.skipped}.</p>}
        <details className="analytics__spending-details">
          <summary>Расходы в таблице</summary>
          <div className="analytics__table"><table>
            <thead><tr><th scope="col">{grouping === 'day' ? 'Дата' : 'Месяц'}</th><th scope="col">Сумма</th></tr></thead>
            <tbody>{spending.points.map(point => <tr key={point.key}>
              <th scope="row">{point.label}</th><td>{currency.format(point.kopecks / 100)}</td>
            </tr>)}</tbody>
          </table></div>
        </details>
      </> : <p>{spending.skipped ? 'У чеков нет даты или суммы для построения графика.' : 'В истории покупок пока нет чеков.'}</p>)}
    </Card>
  </section>;
}
