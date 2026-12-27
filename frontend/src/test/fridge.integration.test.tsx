import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FridgePage } from '../pages/FridgePage';
import { mockApi } from './mockApi';

describe('холодильник и каталог продуктов', () => {
  it('ищет продукт на сервере, отправляет его и обновляет список холодильника', async () => {
    let added = false;
    let submitted: unknown;
    const queries: string[] = [];
    mockApi(request => {
      if (request.url === '/fridge' && request.method === 'get') {
        return { data: added ? [{ id: 5, quantity: 250, expiration_date: '2027-01-01', product: { name: 'Молоко' } }] : [] };
      }
      if (request.url === '/fridge/volume') return { data: { total_weight: added ? 250 : 0, fill_percentage: added ? 2.5 : 0 } };
      if (request.url === '/products') {
        const query = String(request.params?.query ?? '');
        queries.push(query);
        return { data: query.toLowerCase().includes('моло') ? [{ id: 7, name: 'Молоко' }] : [] };
      }
      if (request.url === '/fridge' && request.method === 'post') {
        submitted = JSON.parse(request.data as string);
        added = true;
        return { data: { id: 5 } };
      }
      throw new Error(`Неожиданный запрос: ${request.method} ${request.url}`);
    });
    const user = userEvent.setup();
    render(<FridgePage />);
    expect(await screen.findByText('Здесь пока пусто')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Добавить продукт' }));
    await user.type(screen.getByRole('combobox', { name: /Продукт/ }), 'Моло');
    await user.click(await screen.findByRole('option', { name: 'Молоко' }));
    const amount = screen.getByLabelText(/Количество/);
    await user.clear(amount);
    await user.type(amount, '250');
    expect(screen.getByLabelText('Единица измерения')).toHaveValue('г');
    await user.selectOptions(screen.getByLabelText('Единица измерения'), 'кг');
    await user.type(screen.getByLabelText('Годен до'), '2027-01-01');
    await user.click(screen.getByRole('button', { name: /^Добавить продукт$/ }));
    expect(await screen.findByText('Продукт добавлен.')).toBeInTheDocument();
    const shelves = await screen.findByRole('region', { name: 'Продукты на полках' });
    expect(await within(shelves).findByRole('heading', { name: 'Молоко' })).toBeInTheDocument();
    expect(submitted).toEqual({ product_id: 7, quantity: 250, unit: 'кг', expiration_date: '2027-01-01' });
    expect(queries).toContain('Моло');
  });

  it('позволяет повторить загрузку после ошибки', async () => {
    let attempts = 0;
    mockApi(request => {
      if (request.url === '/fridge') {
        attempts++;
        return attempts === 1 ? { status: 500, data: {} } : { data: [] };
      }
      if (request.url === '/fridge/volume') return { data: { total_weight: 0, fill_percentage: 0 } };
      throw new Error(`Неожиданный запрос: ${request.url}`);
    });
    const user = userEvent.setup();
    render(<FridgePage />);
    expect(await screen.findByText('Не удалось загрузить холодильник')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Здесь пока пусто')).toBeInTheDocument();
    expect(attempts).toBe(2);
  });
});


