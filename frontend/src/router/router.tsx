import React from 'react';
import { NavLink, Navigate, Outlet, RouterProvider, createBrowserRouter, useRouteError } from 'react-router-dom';
import { AuthProvider, useAuth } from '../auth/AuthContext';
import { GuestRoute, ProtectedRoute } from '../auth/ProtectedRoute';
import { AuthPage } from '../pages/AuthPage';
import { FridgePage } from '../pages/FridgePage';
import { DiaryPage } from '../pages/DiaryPage';
import { PurchaseHistoryPage } from '../pages/PurchaseHistoryPage';
import { RecipesPage } from '../pages/RecipesPage';
import { MealPlanPage } from '../pages/MealPlanPage';
import { DashboardPage } from '../pages/DashboardPage';
import { PeriodStatisticsPage } from '../pages/PeriodStatisticsPage';
import { Button } from '../components';
import './styles.css';

export const ROUTES = {
  home: '/', login: '/login', register: '/register', dashboard: '/dashboard',
  fridge: '/fridge', recipes: '/recipes', diary: '/diary', analytics: '/analytics', purchaseHistory: '/purchase-history', mealPlan: '/meal-plan', statistics: '/statistics', monthlySummary: '/monthly-summary',
} as const;

const navigation = [
  { to: ROUTES.dashboard, label: 'Обзор' },
  { to: ROUTES.fridge, label: 'Холодильник' },
  { to: ROUTES.recipes, label: 'Рецепты' },
  { to: ROUTES.diary, label: 'Дневник еды' },
  { to: ROUTES.mealPlan, label: 'План питания' },
  { to: ROUTES.purchaseHistory, label: 'История покупок' },
  { to: ROUTES.analytics, label: 'Аналитика' },
  { to: ROUTES.statistics, label: 'Статистика' },
  { to: ROUTES.monthlySummary, label: 'Итоги месяца' },
] as const;

function AppLayout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = React.useState(false);
  return <div className="eirena-app-shell">
    <header className="eirena-app-header">
      <NavLink className="eirena-app-brand" to={ROUTES.dashboard}>Eirene</NavLink>
      <button type="button" className="eirena-app-menu" aria-controls="app-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>{menuOpen ? 'Закрыть меню' : 'Меню'}</button>
      <nav id="app-navigation" className={`eirena-app-nav${menuOpen ? ' eirena-app-nav--open' : ''}`} aria-label="Основная навигация">
        {navigation.map(({ to, label }) => <NavLink key={to} to={to} onClick={() => setMenuOpen(false)} className={({ isActive }) => isActive ? 'eirena-app-nav__link eirena-app-nav__link--active' : 'eirena-app-nav__link'}>{label}</NavLink>)}
      </nav>
      <div className="eirena-app-account"><span>{user?.email}</span><Button variant="ghost" size="sm" type="button" onClick={() => void logout()}>Выйти</Button></div>
    </header>
    <main className="eirena-app-main"><Outlet /></main>
  </div>;
}
function Screen({ title, description }: { title: string; description: string }) {
  return <section className="eirena-route-screen"><span className="eirena-route-screen__eyebrow">Eirene</span><h1>{title}</h1><p>{description}</p></section>;
}
function ErrorPage() {
  const error = useRouteError();
  const message = error instanceof Error ? error.message : 'Произошла ошибка при загрузке страницы.';
  return <section className="eirena-route-screen"><h1>Не удалось открыть страницу</h1><p>{message}</p><NavLink className="eirena-route-screen__back" to={ROUTES.dashboard}>Вернуться к обзору</NavLink></section>;
}
export const router = createBrowserRouter([
  { errorElement: <ErrorPage />, children: [
    { element: <GuestRoute />, children: [
      { path: ROUTES.login, element: <AuthPage mode="login" /> },
      { path: ROUTES.register, element: <AuthPage mode="register" /> },
    ] },
    { element: <ProtectedRoute />, children: [{ element: <AppLayout />, children: [
      { index: true, element: <Navigate to={ROUTES.dashboard} replace /> },
      { path: ROUTES.dashboard, element: <DashboardPage /> },
      { path: ROUTES.fridge, element: <FridgePage /> },
      { path: ROUTES.recipes, element: <RecipesPage /> },
      { path: ROUTES.diary, element: <DiaryPage /> },
      { path: ROUTES.mealPlan, element: <MealPlanPage /> },
      { path: ROUTES.purchaseHistory, element: <PurchaseHistoryPage /> },
      { path: ROUTES.analytics, lazy: async () => ({ Component: (await import('../pages/AnalyticsPage')).AnalyticsPage }) },
      { path: ROUTES.statistics, element: <PeriodStatisticsPage key="statistics" view="statistics" /> },
      { path: ROUTES.monthlySummary, element: <PeriodStatisticsPage key="summary" view="summary" /> },
    ] }] },
    { path: '*', element: <Screen title="Страница не найдена" description="Проверьте адрес или вернитесь к обзору." /> },
  ] },
]);
export function AppRouter() { return <AuthProvider><RouterProvider router={router} /></AuthProvider>; }


