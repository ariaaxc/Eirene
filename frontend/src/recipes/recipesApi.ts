import { api } from '../api';
export interface Recipe { id: number; name: string; instructions: string; calories: number | null }
export async function getRecipes(page: number, signal?: AbortSignal): Promise<Recipe[]> {
  const { data } = await api.get<unknown>('/recipes', { params: { page, limit: 10 }, signal });
  if (!Array.isArray(data) || !data.every(item => item && typeof item.id === 'number' && typeof item.name === 'string' && typeof item.instructions === 'string')) throw new Error('Неожиданный формат рецептов');
  return data;
}
