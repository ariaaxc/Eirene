import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FridgePage } from '../pages/FridgePage';
import { mockApi } from './mockApi';

function setup(fail = false) {
  let products = [
    { id: 17, quantity: 1.5, unit: 'кг', expiration_date: '2099-12-30', product: { id: 999, name: 'Молоко' } },
    { id: 18, quantity: 50, expiration_date: '2000-01-01', product: { id: 998, name: 'Сыр' } },
  ];
  const requests: string[] = [];
  mockApi(request => {
    requests.push(`${request.method} ${request.url}`);
    if (request.method === 'delete') {
      if (fail) return { status: 500, data: {} };
      if (request.url === '/fridge/17') products = products.filter(item => item.id !== 17);
      else if (request.url === '/fridge') products = [];
      else throw new Error(`Unexpected deletion ${request.url}`);
      return { data: {} };
    }
    if (request.url === '/fridge') return { data: products };
    if (request.url === '/fridge/volume') return { data: { total_weight: products.length * 50, fill_percentage: products.length * 10 } };
    throw new Error(`Unexpected request ${request.url}`);
  });
  render(<FridgePage />);
  return requests;
}

describe('удаление из холодильника', () => {
  it('удаляет запись по её id и обновляет продукты, счётчики и заполненность', async () => {
    const requests = setup(); const user = userEvent.setup();
    expect(await screen.findByText('1,5 кг')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Удалить Молоко' }));
    expect(await screen.findByRole('heading', { name: 'Сыр' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Молоко' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Свежесть продуктов')).toHaveTextContent('Свежие0');
    expect(screen.getByLabelText('Свежесть продуктов')).toHaveTextContent('Просрочены1');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '10');
    expect(requests.filter(item => item === 'delete /fridge/17')).toHaveLength(1);
    expect(requests.filter(item => item === 'get /fridge')).toHaveLength(2);
    expect(requests.filter(item => item === 'get /fridge/volume')).toHaveLength(2);
  });
  it('очищает весь холодильник только после подтверждения', async () => {
    const requests = setup(); const user = userEvent.setup();
    const clear = await screen.findByRole('button', { name: 'Очистить всё' });
    await user.click(clear);
    expect(screen.getByText('Удалить все продукты из холодильника?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(requests).not.toContain('delete /fridge');
    await user.click(clear);
    await user.click(screen.getByRole('button', { name: 'Удалить все' }));
    expect(await screen.findByText('Здесь пока пусто')).toBeInTheDocument();
    expect(requests).toContain('delete /fridge');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(requests.filter(item => item === 'get /fridge/volume')).toHaveLength(2);
  });
  it('сохраняет отображаемые продукты и показывает ошибку при неудачном удалении', async () => {
    const requests = setup(true); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Удалить Молоко' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить продукты');
    expect(screen.getByRole('heading', { name: 'Молоко' })).toBeInTheDocument();
    expect(requests.filter(item => item === 'get /fridge')).toHaveLength(1);
  });
});
