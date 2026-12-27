import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { FridgePage } from '../pages/FridgePage';
import { mockApi } from './mockApi';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

describe('подтверждение голосового ввода', () => {
  it.each([[true, 'кг'], [false, 'неизвестно']])('отправляет проверенные данные и обрабатывает ответ: успех %s', async (success, initialUnit) => {
    localStorage.setItem('access_token', 'test-token');
    let sent: any; let authorization: unknown; let fridgeRequests = 0;
    mockApi(request => {
      if (request.url === '/voice/parse') return { data: { user_id: 1, raw_text: 'бананы', items: [{ product_id: 12, name: 'Бананы', grams: 100, unit: initialUnit, expiration_date: '2099-12-25' }] } };
      if (request.url === '/voice/confirm') { sent = JSON.parse(request.data as string); authorization = request.headers.get('Authorization'); return success ? { data: { status: 'success' } } : { status: 500, data: {} }; }
      if (request.url === '/fridge') { fridgeRequests++; return { data: [{ id: 1, quantity: 100, expiration_date: '2099-12-30', product: { name: 'Бананы' } }] }; }
      if (request.url === '/fridge/volume') return { data: { total_weight: 100, fill_percentage: 10 } };
      throw new Error(`Unexpected request ${request.url}`);
    });
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/dashboard']}><Routes><Route path="/dashboard" element={<VoiceRecorder />} /><Route path="/fridge" element={<FridgePage />} /></Routes></MemoryRouter>);
    await user.type(screen.getByLabelText('Распознанный текст'), 'бананы');
    await user.click(screen.getByRole('button', { name: 'Распознать продукты' }));
    const dialog = await screen.findByRole('dialog', { name: 'Проверьте продукты' });
    const date = within(dialog).getByLabelText('Годен до: позиция 1 (необязательно)');
    expect(date).toHaveValue('2099-12-25');
    await user.clear(date);
    await user.type(date, '2099-12-30');
    const unit = within(dialog).getByLabelText('Единица измерения позиции 1');
    expect(unit).toHaveValue(initialUnit === 'кг' ? 'кг' : 'г');
    await user.selectOptions(unit, 'шт');
    await user.click(within(dialog).getByRole('button', { name: 'Подтвердить проверку' }));
    expect(sent).toEqual({ items: [{ product_id: 12, name: 'Бананы', grams: 100, unit: 'шт', expiration_date: '2099-12-30' }] });
    expect(authorization).toBe('Bearer test-token');
    if (success) {
      expect(await screen.findByRole('heading', { name: 'Бананы' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fridgeRequests).toBe(1);
      expect(screen.getByLabelText('Свежесть продуктов')).toHaveTextContent('Свежие1');
    } else {
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Не удалось подтвердить');
      expect(within(dialog).getByLabelText('Количество позиции 1')).toHaveValue(100);
      expect(fridgeRequests).toBe(0);
    }
  });
});
