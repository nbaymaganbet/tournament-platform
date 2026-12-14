export type RegistrationCategory = {
  id: string;
  division: string;
  name: string;
  age_min: number | null;
  age_max: number | null;
  weight_min: number | null;
  weight_limit: number | null;
  weight_allowance: number | null;
};

export function eligibleCategories(categories: RegistrationCategory[], division: string, age: number, weight: number) {
  if (!Number.isInteger(age) || age <= 0 || !Number.isFinite(weight) || weight <= 0) return [];
  return categories.filter(category => category.division === division
    && (category.age_min === null || age >= category.age_min)
    && (category.age_max === null || age <= category.age_max)
    && (category.weight_min === null || weight >= category.weight_min)
    && (category.weight_limit === null || weight <= category.weight_limit + (category.weight_allowance ?? 0)));
}
