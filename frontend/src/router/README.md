# Маршрутизация

Маршруты экспортируются из `src/router`:

```tsx
import { AppRouter } from './router';

export function App() {
  return <AppRouter />;
}
```

Доступные пути находятся в `ROUTES`: `/dashboard`, `/fridge`, `/recipes`, `/diary` и `/analytics`. Корневой путь перенаправляется на `/dashboard`, неизвестные адреса показывают страницу 404.
