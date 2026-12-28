export const PRODUCT_UNITS = ['г', 'кг', 'шт'] as const;
export type ProductUnit = typeof PRODUCT_UNITS[number];

export function productUnit(value: string): ProductUnit {
  return PRODUCT_UNITS.find(unit => unit === value) ?? 'г';
}
