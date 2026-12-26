import React, { useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Input } from '../components';
import { useAuth } from '../auth/AuthContext';
import './auth.css';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isRegister && !username.trim()) { setError('Укажите имя пользователя.'); return; }
    if (isRegister && password !== confirmation) { setError('Пароли не совпадают'); return; }
    setError(''); setPending(true);
    try {
      if (isRegister) await register({ username: username.trim(), email: email.trim(), password });
      else await login({ email: email.trim(), password });
      const from: unknown = location.state?.from;
      navigate(typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard', { replace: true });
    } catch (err) {
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setError(typeof detail === 'string' ? detail : axios.isAxiosError(err) && !err.response ? 'Не удалось связаться с сервером. Попробуйте позже.' : err instanceof Error && !axios.isAxiosError(err) ? err.message : 'Не удалось выполнить запрос. Проверьте данные и попробуйте снова.');
    } finally { setPending(false); }
  };
  return <main className="auth-page"><div className="auth-card">
    <Link className="auth-brand" to="/">Eirene<span>.</span></Link>
    <p className="auth-eyebrow">Забота о себе начинается здесь</p>
    <h1>{isRegister ? 'Создать аккаунт' : 'С возвращением'}</h1>
    <p className="auth-intro">{isRegister ? 'Зарегистрируйтесь, чтобы управлять питанием и продуктами.' : 'Войдите, чтобы продолжить заботиться о своём питании.'}</p>
    <form onSubmit={submit} className="auth-form">
      {isRegister && <Input label="Имя пользователя" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required maxLength={50} />}
      <Input label="Электронная почта" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required maxLength={254} />
      <Input label="Пароль" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="Не менее 8 символов" required minLength={8} maxLength={128} />
      {isRegister && <Input label="Повторите пароль" type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} placeholder="Повторите пароль" required minLength={8} maxLength={128} />}
      {error && <p className="auth-error" role="alert">{error}</p>}
      <Button type="submit" size="lg" fullWidth loading={pending}>{isRegister ? 'Зарегистрироваться' : 'Войти'}</Button>
    </form>
    <p className="auth-switch">{isRegister ? 'Уже есть аккаунт?' : 'Ещё нет аккаунта?'} <Link to={isRegister ? '/login' : '/register'} state={location.state}>{isRegister ? 'Войти' : 'Зарегистрироваться'}</Link></p>
  </div></main>;
}
