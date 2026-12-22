import { api } from '../api';
export interface NutritionTargets { target_calories: number; target_proteins: number; target_fats: number; target_carbs: number }
export interface RationResult { target_calories: number; eaten_today: number; remaining_deficit: number; ration_calories: number; recipes: string[] }
export async function generateRation(targets: NutritionTargets): Promise<RationResult> {
  const { data } = await api.post<unknown>('/ration/generate', targets);
  if (!data || typeof data !== 'object') throw new Error('Некорректный ответ генератора');
  const result = data as RationResult;
  if (!['target_calories','eaten_today','remaining_deficit','ration_calories'].every(key => typeof (result as unknown as Record<string, unknown>)[key] === 'number' && Number.isFinite((result as unknown as Record<string, number>)[key]) && (result as unknown as Record<string, number>)[key] >= 0) || !Array.isArray(result.recipes) || !result.recipes.every(item => typeof item === 'string')) throw new Error('Некорректный ответ генератора');
  return result;
}
