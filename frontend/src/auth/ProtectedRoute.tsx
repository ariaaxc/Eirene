import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '../components';
import { useAuth } from './AuthContext';

export function ProtectedRoute() {
  const { status, retry } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <main className="auth-status" role="status">Проверяем сессию…</main>;
  if (status === 'unavailable') return <main className="auth-status"><p role="alert">Не удалось проверить сессию. Проверьте соединение с сервером.</p><Button onClick={() => void retry()}>Повторить</Button></main>;
  if (status === 'anonymous') return <Navigate to="/login" state={{ from: location.pathname + location.search + location.hash }} replace />;
  return <Outlet />;
}

export function GuestRoute() {
  const { status, retry } = useAuth();
  if (status === 'loading') return <main className="auth-status" role="status">Проверяем сессию…</main>;
  if (status === 'unavailable') return <main className="auth-status"><p role="alert">Не удалось проверить сессию. Проверьте соединение с сервером.</p><Button onClick={() => void retry()}>Повторить</Button></main>;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
