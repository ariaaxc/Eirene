import { api } from '../api';
export interface RecipeIngredient { product_id: number; name: string; quantity: number }
export interface Recipe { id: number; name: string; instructions: string; calories: number | null; ingredients: RecipeIngredient[] }
export async function getRecipes(page: number, signal?: AbortSignal): Promise<Recipe[]> {
  const { data } = await api.get<unknown>('/recipes', { params: { skip: (page - 1) * 10, limit: 10 }, signal });
  if (!Array.isArray(data) || !data.every(item => item && typeof item.id === 'number' && typeof item.name === 'string' && typeof item.instructions === 'string' && (item.calories == null || (typeof item.calories === 'number' && Number.isFinite(item.calories))) && (item.ingredients == null || (Array.isArray(item.ingredients) && item.ingredients.every((ingredient: RecipeIngredient) => ingredient && typeof ingredient.product_id === 'number' && typeof ingredient.name === 'string' && typeof ingredient.quantity === 'number' && Number.isFinite(ingredient.quantity) && ingredient.quantity >= 0))))) throw new Error('Неожиданный формат рецептов');
  return data.map(item => ({ ...item, calories: item.calories ?? null, ingredients: item.ingredients ?? [] }));
}
