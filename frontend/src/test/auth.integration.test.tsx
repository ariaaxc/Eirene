import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { AuthPage } from '../pages/AuthPage';
import { mockApi } from './mockApi';

function App() {
  return <MemoryRouter initialEntries={['/diary']}>
    <AuthProvider><Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route element={<ProtectedRoute />}><Route path="/diary" element={<h1>Личный дневник</h1>} /></Route>
    </Routes></AuthProvider>
  </MemoryRouter>;
}

describe('авторизация и защищённый маршрут', () => {
  it('перенаправляет на вход и возвращает в дневник после успешной авторизации', async () => {
    const requests: string[] = [];
    mockApi(request => {
      requests.push(request.url ?? '');
      if (request.url === '/auth/login') {
        expect(request.headers.get('Content-Type')).toContain('application/x-www-form-urlencoded');
        const form = new URLSearchParams(request.data as string);
        expect(form.get('username')).toBe('person@example.com');
        expect(form.get('password')).toBe('password123');
        return { data: { access_token: 'sample-token', token_type: 'bearer' } };
      }
      if (request.url === '/auth/me') {
        expect(request.headers.get('Authorization')).toBe('Bearer sample-token');
        return { data: { id: 1, email: 'person@example.com' } };
      }
      throw new Error(`Неожиданный запрос: ${request.url}`);
    });
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByLabelText(/Электронная почта/), 'person@example.com');
    await user.type(screen.getByLabelText(/^Пароль/), 'password123');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByRole('heading', { name: 'Личный дневник' })).toBeInTheDocument();
    expect(localStorage.getItem('access_token')).toBe('sample-token');
    expect(requests).toEqual(['/auth/login', '/auth/me']);
  });

  it('показывает ошибку сервера и не сохраняет токен при неверном пароле', async () => {
    mockApi(() => ({ status: 401, data: { detail: 'Неверный email или пароль' } }));
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByLabelText(/Электронная почта/), 'person@example.com');
    await user.type(screen.getByLabelText(/^Пароль/), 'wrongpass');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный email или пароль');
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Личный дневник' })).not.toBeInTheDocument();
  });
});
