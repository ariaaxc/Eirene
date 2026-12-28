# Eirena UI Kit

Переиспользуемые React-компоненты для экранов Eirena находятся в `src/components`.

```tsx
import { Button, Input, ProductCard, DataTable } from './components';
```

Компоненты не требуют внешних UI-зависимостей. Стили подключаются автоматически импортом `./components`; при необходимости их можно импортировать напрямую в точке входа приложения.

- `Button`: варианты `primary`, `secondary`, `ghost`, `danger`, размеры, loading и icon-only.
- `Input`: label, hint, error и start/end adornments с корректными ARIA-связями.
- `ProductCard`: изображение, категория, цена и режим добавления или управления количеством.
- `DataTable`: типизированные колонки, сортировка, пустое состояние и выбор строк.
