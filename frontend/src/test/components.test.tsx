import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Input } from '../components/ui-kit';

describe('элементы формы', () => {
  it('блокирует кнопку во время загрузки', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<Button loading onClick={onClick}>Сохранить</Button>);
    const button = screen.getByRole('button', { name: 'Сохранить' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('связывает поле с подсказкой и ошибкой', () => {
    const { rerender } = render(<Input label="Почта" hint="Укажите email" />);
    const field = screen.getByRole('textbox', { name: 'Почта' });
    expect(field).toHaveAccessibleDescription('Укажите email');
    rerender(<Input label="Почта" error="Неверный email" />);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Неверный email');
    expect(screen.getByRole('alert')).toHaveTextContent('Неверный email');
  });
});
