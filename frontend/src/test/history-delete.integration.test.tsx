import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PurchaseHistoryPage } from '../pages/PurchaseHistoryPage';
import { mockApi } from './mockApi';

function setup(fail = false) {
  let receipts = [{ id: 7, store_name: 'Магазин', purchased_at: '2026-01-01', total_amount: 50, items: [] }, { id: 8, store_name: 'Рынок', purchased_at: '2026-01-02', total_amount: 70, items: [] }];
  const requests: string[] = [];
  mockApi(request => {
    requests.push(`${request.method} ${request.url}`);
    if (request.method === 'get' && request.url === '/receipts') return { data: receipts };
    if (request.method === 'delete') {
      if (fail) return { status: 500, data: {} };
      if (request.url === '/receipts/7') receipts = receipts.filter(item => item.id !== 7);
      else if (request.url === '/receipts') receipts = [];
      else throw new Error('unexpected delete');
      return { data: {} };
    }
    throw new Error('unexpected request');
  });
  render(<PurchaseHistoryPage />); return requests;
}
describe('удаление чеков', () => {
  it('удаляет один чек и обновляет историю', async () => {
    const requests = setup(); const user = userEvent.setup();
    await user.click(await screen.findByText('Магазин'));
    await user.click(screen.getByRole('button', { name: 'Удалить чек Магазин №7' }));
    expect(await screen.findByText('Рынок')).toBeInTheDocument();
    expect(screen.queryByText('Магазин')).not.toBeInTheDocument();
    expect(requests).toContain('delete /receipts/7');
    expect(requests.filter(value => value === 'get /receipts')).toHaveLength(2);
  });
  it('запрашивает подтверждение перед очисткой и позволяет отменить', async () => {
    const requests = setup(); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Очистить всё' }));
    const panel = screen.getByRole('region', { name: 'Удалить всю историю чеков?' });
    await user.click(within(panel).getByRole('button', { name: 'Отмена' }));
    expect(requests).not.toContain('delete /receipts');
    await user.click(screen.getByRole('button', { name: 'Очистить всё' }));
    await user.click(screen.getByRole('button', { name: 'Удалить все' }));
    expect(await screen.findByText('Пока нет чеков')).toBeInTheDocument();
    expect(requests).toContain('delete /receipts');
  });
  it('сообщает об ошибке и сохраняет чек на экране', async () => {
    setup(true); const user = userEvent.setup();
    await user.click(await screen.findByText('Магазин'));
    await user.click(screen.getByRole('button', { name: 'Удалить чек Магазин №7' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить чек');
    expect(screen.getByText('Магазин')).toBeInTheDocument();
  });
});
