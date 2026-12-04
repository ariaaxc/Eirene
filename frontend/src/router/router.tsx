import React from 'react';
import { NavLink, Navigate, Outlet, RouterProvider, createBrowserRouter, useRouteError } from 'react-router-dom';
import './styles.css';

export const ROUTES = {
  home: '/',
  dashboard: '/dashboard',
  fridge: '/fridge',
  recipes: '/recipes',
  diary: '/diary',
  analytics: '/analytics',
} as const;

const navigation = [
  { to: ROUTES.dashboard, label: 'Обзор' },
  { to: ROUTES.fridge, label: 'Холодильник' },
  { to: ROUTES.recipes, label: 'Рецепты' },
  { to: ROUTES.diary, label: 'Дневник еды' },
  { to: ROUTES.analytics, label: 'Аналитика' },
] as const;

function AppLayout() {
  return <div className="eirena-app-shell">
    <header className="eirena-app-header">
      <NavLink className="eirena-app-brand" to={ROUTES.dashboard}>Eirena</NavLink>
      <nav className="eirena-app-nav" aria-label="Основная навигация">
        {navigation.map(({ to, label }) => <NavLink key={to} to={to} className={({ isActive }) => isActive ? 'eirena-app-nav__link eirena-app-nav__link--active' : 'eirena-app-nav__link'}>{label}</NavLink>)}
      </nav>
    </header>
    <main className="eirena-app-main"><Outlet /></main>
  </div>;
}

function Screen({ title, description }: { title: string; description: string }) {
  return <section className="eirena-route-screen"><span className="eirena-route-screen__eyebrow">Eirena</span><h1>{title}</h1><p>{description}</p></section>;
}

function ErrorPage() {
  const error = useRouteError();
  const message = error instanceof Error ? error.message : 'Произошла ошибка при загрузке страницы.';
  return <section className="eirena-route-screen"><span className="eirena-route-screen__eyebrow">Ошибка</span><h1>Не удалось открыть страницу</h1><p>{message}</p><NavLink className="eirena-route-screen__back" to={ROUTES.dashboard}>Вернуться к обзору</NavLink></section>;
}

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Navigate to={ROUTES.dashboard} replace /> },
      { path: ROUTES.dashboard.slice(1), element: <Screen title="Обзор" description="Ваши продукты, планы питания и последние события." /> },
      { path: ROUTES.fridge.slice(1), element: <Screen title="Холодильник" description="Управляйте продуктами и следите за сроками хранения." /> },
      { path: ROUTES.recipes.slice(1), element: <Screen title="Рецепты" description="Подбирайте рецепты из доступных продуктов." /> },
      { path: ROUTES.diary.slice(1), element: <Screen title="Дневник еды" description="Записывайте приёмы пищи и отслеживайте привычки." /> },
      { path: ROUTES.analytics.slice(1), element: <Screen title="Аналитика" description="Изучайте статистику питания и динамику целей." /> },
      { path: '*', element: <Screen title="Страница не найдена" description="Проверьте адрес или вернитесь к обзору." /> },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
