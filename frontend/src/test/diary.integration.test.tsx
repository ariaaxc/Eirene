import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DiaryPage } from '../pages/DiaryPage';
import { mockApi } from './mockApi';
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));

const meal = { id: 42, product_id: 15, quantity: 200, meal_type: 'breakfast', eaten_at: '2026-01-01T10:00:00', total_calories: 100, total_proteins: 10, total_fats: 3, total_carbs: 8 };
describe('дневник питания', () => {
  it('добавляет и удаляет приём пищи, обновляя итоговые значения', async () => {
    let added = false; let posted: unknown; const requests: string[] = [];
    mockApi(request => {
      requests.push(`${request.method} ${request.url}`);
      if (request.url === '/products') return { data: [{ id: 15, name: 'Бананы' }] };
      if (request.url === '/meals' && request.method === 'get') return { data: { meals: added ? [meal] : [], summary_kbzhu: added ? { calories: 100, proteins: 10, fats: 3, carbs: 8 } : { calories: 0, proteins: 0, fats: 0, carbs: 0 } } };
      if (request.url === '/meals' && request.method === 'post') { posted = JSON.parse(request.data as string); added = true; return { data: meal }; }
      if (request.url === '/meals/42' && request.method === 'delete') { added = false; return { data: {} }; }
      throw new Error(`Unexpected request ${request.method} ${request.url}`);
    });
    const user = userEvent.setup(); render(<DiaryPage />);
    expect(await screen.findByText('Записей пока нет')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Выберите продукт');
    await user.type(screen.getByRole('combobox', { name: 'Продукт' }), 'Бан');
    await user.click(await screen.findByRole('option', { name: 'Бананы' }));
    await user.type(screen.getByLabelText('Количество'), '2');
    await user.selectOptions(screen.getByLabelText('Единица измерения'), 'шт');
    expect(screen.getByText('Сервер рассчитывает одну штуку как 100 г.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Добавить' }));
    const remove = await screen.findByRole('button', { name: 'Удалить запись: Бананы' });
    expect(posted).toEqual({ product_id: 15, quantity: 2, unit: 'шт', meal_type: 'breakfast' });
    const card = remove.closest('article')!;
    expect(within(card).getByText('Завтрак · 200 г')).toBeInTheDocument();
    expect(within(card).getByText(/Б 10 г · Ж 3 г · У 8 г/)).toBeInTheDocument();
    expect(screen.getByLabelText('Белки, жиры и углеводы за день')).toHaveTextContent('Белки10');
    await user.click(remove);
    expect(await screen.findByText('Записей пока нет')).toBeInTheDocument();
    expect(requests).toContain('delete /meals/42');
    expect(requests.filter(item => item === 'get /meals')).toHaveLength(3);
    expect(screen.getByLabelText('Белки, жиры и углеводы за день')).toHaveTextContent('Белки0');
  });
  it('показывает ошибку удаления и сохраняет запись на экране', async () => {
    mockApi(request => {
      if (request.url === '/products') return { data: [{ id: 15, name: 'Бананы' }] };
      if (request.method === 'delete') return { status: 500, data: {} };
      if (request.url === '/meals') return { data: { meals: [meal], summary_kbzhu: { calories: 100, proteins: 10, fats: 3, carbs: 8 } } };
      throw new Error('unexpected');
    });
    const user = userEvent.setup(); render(<DiaryPage />);
    await user.click(await screen.findByRole('button', { name: 'Удалить запись: Бананы' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить запись');
    expect(screen.getByRole('button', { name: 'Удалить запись: Бананы' })).toBeInTheDocument();
  });
});
