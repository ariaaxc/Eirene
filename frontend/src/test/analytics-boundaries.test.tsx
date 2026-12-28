import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from './mockApi';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { PeriodStatisticsPage } from '../pages/PeriodStatisticsPage';
import { FridgePage } from '../pages/FridgePage';
import { ProgressRing } from '../components/ProgressRing';

const charts = vi.hoisted(() => ({ configs: [] as any[] }));
vi.mock('chart.js', () => {
  class Chart {
    static register() {}
    data: any;
    constructor(_canvas: unknown, config: any) { this.data = config.data; charts.configs.push(config); }
    update() {}
    destroy() {}
  }
  return { Chart, LinearScale: {}, LineController: {}, LineElement: {}, PointElement: {}, Tooltip: {}, BarController: {}, BarElement: {}, CategoryScale: {}, ArcElement: {}, DoughnutController: {} };
});
const summary = { calories: 0, proteins: 0, fats: 0, carbs: 0 };
function api(meals: unknown[], receipts: unknown[]) {
  mockApi(request => {
    if (request.url === '/meals') return { data: { meals, summary_kbzhu: summary } };
    if (request.url === '/receipts') return { data: receipts };
    throw new Error(`Unexpected request: ${request.url}`);
  });
}
const meal = (eaten_at: string | null, total_calories: number) => ({ product_id: 1, eaten_at, total_calories, total_proteins: 0, total_fats: 0, total_carbs: 0 });
const receipt = (purchased_at: string | null, total_amount: number) => ({ id: 1, purchased_at, total_amount, items: [] });

describe('графики аналитики и граничные значения', () => {
  it('показывает пустые состояния вместо графиков при отсутствии записей и чеков', async () => {
    charts.configs.length = 0; api([], []); render(<AnalyticsPage />);
    expect(await screen.findByText('За сегодня пока нет записей в дневнике.')).toBeInTheDocument();
    expect(await screen.findByText('В истории покупок пока нет чеков.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(charts.configs).toHaveLength(0);
  });
  it('строит точку с нулевыми КБЖУ и исключает запись без времени', async () => {
    charts.configs.length = 0; api([meal('2026-01-01T12:00:00Z', 0), meal(null, 100)], []); render(<AnalyticsPage />);
    expect(await screen.findByText('Записей без времени приёма пищи вне графика: 1.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Калории за сегодня по времени приёма пищи' })).toBeInTheDocument();
    const line = charts.configs.find(config => config.type === 'line');
    expect(line.data.datasets[0].data).toEqual([{ x: Date.parse('2026-01-01T12:00:00Z'), y: 0 }]);
    expect(line.options.scales.x.max).toBeGreaterThan(line.options.scales.x.min);
  });
  it('показывает нулевые расходы и исключает чек без даты', async () => {
    charts.configs.length = 0; api([], [receipt('2026-01-01', 0), receipt(null, 42)]); render(<AnalyticsPage />);
    expect(await screen.findByText('Чеков без даты или суммы вне графика: 1.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Расходы по чекам по дням' })).toBeInTheDocument();
    expect(charts.configs.find(config => config.type === 'bar').data.datasets[0].data).toEqual([0]);
    await userEvent.click(screen.getByText('Расходы в таблице'));
    expect(screen.getByRole('table')).toHaveTextContent('0,00');
  });
  it('показывает отсутствие покупок при смене периода', async () => {
    api([], []); render(<PeriodStatisticsPage view="statistics" />);
    expect(await screen.findByText('За выбранный период покупок нет.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Квартал' }));
    expect(screen.getByText('За выбранный период покупок нет.')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Расходы по дням выбранного периода' })).not.toBeInTheDocument();
  });
  it.each([0, 100])('отображает заполненность холодильника %i%%', async percent => {
    mockApi(request => request.url === '/fridge' ? { data: [] } : { data: { total_weight: 0, fill_percentage: percent } });
    render(<FridgePage />);
    expect(await screen.findByRole('progressbar', { name: 'Заполненность холодильника по весу' })).toHaveAttribute('aria-valuenow', String(percent));
  });
  it('не отображает недопустимую заполненность холодильника', async () => {
    mockApi(request => request.url === '/fridge' ? { data: [] } : { data: { total_weight: 100, fill_percentage: 101 } });
    render(<FridgePage />);
    expect(await screen.findByText('Данных о заполненности пока нет')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
  it.each([[0, 0], [100, 100], [150, 100], [-10, 0]])('ограничивает кольцо прогресса: %i → %i', (percent, expected) => {
    charts.configs.length = 0; render(<ProgressRing percent={percent} color="green" label="Цель" displayText={`${percent}%`} />);
    expect(screen.getByRole('progressbar', { name: 'Цель' })).toHaveAttribute('aria-valuenow', String(expected));
    expect(charts.configs[0].data.datasets[0].data).toEqual([expected, 100 - expected]);
  });
  it.each([null, NaN, Infinity])('не создаёт недопустимый progressbar при значении %s', percent => {
    charts.configs.length = 0; render(<ProgressRing percent={percent} color="green" label="Цель" displayText="—" />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(charts.configs[0].data.datasets[0].data).toEqual([0, 100]);
  });
});
