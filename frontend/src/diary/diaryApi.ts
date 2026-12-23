import { api } from '../api';
export interface Nutrition { calories: number; proteins: number; fats: number; carbs: number }
export interface Meal extends Nutrition { productId: number; name: string; eatenAt: string | null }
export interface DailyMeals { meals: Meal[]; summary_kbzhu: Nutrition }
interface ServerMeal { product_id: number; eaten_at: string; quantity: number; meal_type: string; total_calories: number; total_proteins: number; total_fats: number; total_carbs: number }
function validNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
export async function getDailyMeals(signal?: AbortSignal): Promise<DailyMeals> {
  const { data } = await api.get<{ meals: ServerMeal[]; summary_kbzhu: Nutrition }>('/meals', { signal });
  if (!data || !Array.isArray(data.meals) || !data.summary_kbzhu || !['calories', 'proteins', 'fats', 'carbs'].every(key => validNumber((data.summary_kbzhu as unknown as Record<string, unknown>)[key])) || !data.meals.every(item => item && validNumber(item.product_id) && ['total_calories','total_proteins','total_fats','total_carbs'].every(key => validNumber((item as unknown as Record<string, unknown>)[key])))) throw new Error('Неожиданный формат данных дневника');
  return { summary_kbzhu: data.summary_kbzhu, meals: data.meals.map(item => ({ productId: item.product_id, name: `Продукт №${item.product_id}`, eatenAt: typeof item.eaten_at === 'string' ? item.eaten_at : null, calories: item.total_calories, proteins: item.total_proteins, fats: item.total_fats, carbs: item.total_carbs })) };
}
