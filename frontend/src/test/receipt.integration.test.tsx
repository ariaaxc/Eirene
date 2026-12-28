import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FridgePage } from '../pages/FridgePage';
import { scanReceipt } from '../api/receipt';
import { mockApi } from './mockApi';

const unmatched = { product_id: null, raw_name: 'Пакет майка', clean_name: 'Пакет майка', name: 'Пакет майка', matched_name: null, quantity: 2, price: 5, confidence: 0 };
const matched = { product_id: 3, raw_name: 'Молоко', clean_name: 'Молоко', name: 'Молоко', matched_name: 'Молоко', quantity: 1, price: 80, confidence: 1 };

describe('распознавание чека', () => {
  it.each(['choose', 'remove'])('сохраняет экран проверки и подтверждает после действия %s', async action => {
    let payload: any;
    mockApi(request => {
      if (request.url === '/fridge') return { data: [] };
      if (request.url === '/fridge/volume') return { data: { total_weight: 0, fill_percentage: 0 } };
      if (request.url === '/receipts/scan') return { data: { parsed_items: [unmatched, matched] } };
      if (request.url === '/products') return { data: [{ id: 7, name: 'Пакет' }] };
      if (request.url === '/receipts/confirm') { payload = JSON.parse(request.data as string); return { data: { receipt_id: 12 } }; }
      throw new Error(`Unexpected request ${request.url}`);
    });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} }));
    const user = userEvent.setup();
    const { container } = render(<FridgePage />);
    await user.click(await screen.findByRole('button', { name: 'Добавить чек' }));
    await user.upload(container.querySelector('input[type=file]')!, new File(['receipt'], 'receipt.jpg', { type: 'image/jpeg' }));
    await user.click(screen.getByRole('button', { name: 'Распознать чек' }));
    expect(await screen.findByDisplayValue('Пакет майка')).toBeInTheDocument();
    expect(screen.getByLabelText('Количество позиции 1')).toHaveValue(2);
    await user.type(screen.getByLabelText('Магазин'), 'Магазин');
    await user.click(screen.getByRole('button', { name: 'Подтвердить чек' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Выберите все продукты');
    expect(payload).toBeUndefined();
    if (action === 'choose') {
      await user.click(screen.getByRole('combobox', { name: 'Название позиции 1' }));
      await user.click(await screen.findByRole('option', { name: 'Пакет' }));
    } else await user.click(screen.getByRole('button', { name: 'Удалить позицию 1' }));
    await user.click(screen.getByRole('button', { name: 'Подтвердить чек' }));
    expect(await screen.findByText('Чек сохранён в истории покупок.')).toBeInTheDocument();
    expect(payload.items).toEqual(action === 'choose' ? [
      { product_id: 7, raw_name: 'Пакет майка', quantity: 2, price: 5 },
      { product_id: 3, raw_name: 'Молоко', quantity: 1, price: 80 },
    ] : [{ product_id: 3, raw_name: 'Молоко', quantity: 1, price: 80 }]);
  });
  it('читает items, если parsed_items отсутствует', async () => {
    mockApi(() => ({ data: { items: [unmatched] } }));
    expect(await scanReceipt(new File(['x'], 'receipt.jpg', { type: 'image/jpeg' }))).toEqual([unmatched]);
  });
});
