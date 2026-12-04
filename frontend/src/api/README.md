# API client

`api` — единый Axios-инстанс для запросов к бэкенду.

```ts
import { api } from './api';

const { data } = await api.get('/products');
```

URL берётся из `VITE_API_URL` и очищается от завершающего `/`. Если переменная окружения не задана, используется `http://localhost:8000/api`.

Создайте `.env.local` для локальной разработки:

```env
VITE_API_URL=http://localhost:8000/api
```

Инстанс также добавляет `Authorization: Bearer ...`, если токен есть в `localStorage` под ключом `access_token`.
