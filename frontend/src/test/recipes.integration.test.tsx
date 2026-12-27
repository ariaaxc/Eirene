import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecipesPage } from '../pages/RecipesPage';
import { mockApi } from './mockApi';

const recipe = { id: 1, name: 'Омлет', calories: 280, instructions: '1. Взбейте яйца.\n2. Приготовьте.', ingredients: [{ product_id: 142, name: 'Яйцо', quantity: 150 }, { product_id: 89, name: 'Молоко', quantity: 100 }] };
describe('каталог рецептов', () => {
  it('раскрывает ингредиенты и инструкцию и снова их скрывает', async () => {
    mockApi(() => ({ data: [recipe] }));
    const user = userEvent.setup(); render(<RecipesPage />);
    const title = await screen.findByText('Омлет');
    const details = title.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    expect(within(details).getByText('280 ккал')).toBeVisible();
    expect(within(details).getByText('1. Взбейте яйца. 2. Приготовьте.')).not.toBeVisible();
    await user.click(title);
    expect(details).toHaveAttribute('open');
    expect(within(details).getByText('Ингредиенты')).toBeVisible();
    expect(within(details).getByText('Яйцо').closest('li')).toHaveTextContent('150 г');
    expect(within(details).getByText('Молоко').closest('li')).toHaveTextContent('100 г');
    expect(within(details).getByText('Приготовление')).toBeVisible();
    expect(within(details).getByText('1. Взбейте яйца. 2. Приготовьте.')).toBeVisible();
    await user.click(title);
    expect(details).not.toHaveAttribute('open');
  });
  it('показывает пустой список ингредиентов и передаёт правильное смещение страницы', async () => {
    const skips: number[] = [];
    mockApi(request => { const skip = request.params?.skip as number; skips.push(skip); return { data: skip === 0 ? Array.from({ length: 10 }, (_, index) => ({ ...recipe, id: index + 1, name: `Рецепт ${index + 1}`, ingredients: [] })) : [{ ...recipe, ingredients: [] }] }; });
    const user = userEvent.setup(); render(<RecipesPage />);
    await user.click(await screen.findByText('Рецепт 1'));
    expect(within(screen.getByText('Рецепт 1').closest('details')!).getByText('Ингредиенты не указаны.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Далее' }));
    expect(await screen.findByText('Страница 2')).toBeInTheDocument();
    expect(await screen.findByText('Омлет')).toBeInTheDocument();
    expect(skips).toEqual([0, 10]);
  });
});
