export type CategoryInput = {
  division: string;
  name: string;
  age_min: number;
  age_max: number;
  weight_min: number | null;
  weight_limit: number | null;
  weight_allowance: number;
};

export function categoryInput(
  kk: boolean, division: string, ageMin: number, ageMax: number, weight: number, plus: boolean, allowance=0
): CategoryInput {
  return {
    division, age_min: ageMin, age_max: ageMax,
    name: `${ageMin}–${ageMax} ${kk ? "жас" : "лет"} — ${plus ? `${weight}+` : `${kk ? "дейін" : "до"} ${weight}`} кг`,
    weight_min: plus ? weight : null,
    weight_limit: plus ? null : weight,
    weight_allowance: allowance,
  };
}

export function parseCategoryList(text: string, divisions: string[], kk: boolean) {
  const rows: CategoryInput[] = [];
  const errors: number[] = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue;
    const group = raw.match(/^\s*(\d+)\s*(?:[–—-]\s*(\d+))?\s*(?:лет|года?|жас)?\s*:\s*(.+)$/iu);
    if (!group) { errors.push(index+1); continue; }
    const min = Number(group[1]), max = Number(group[2] ?? group[1]);
    const weights = group[3].split(/,(?=\s|(?:до|от|свыше))|;/iu).map(token => token.match(/^\s*(?:(до|от|свыше)\s+)?(\d+(?:[.,]\d+)?)\s*(\+)?\s*(?:кг)?\s*(\+)?\s*$/iu));
    if (min <= 0 || max < min || weights.some(weight => !weight || Number(weight[2].replace(",", ".")) <= 0)) {
      errors.push(index+1);
      continue;
    }
    for (const division of divisions) for (const weight of weights) {
      if (weight) rows.push(categoryInput(kk, division, min, max, Number(weight[2].replace(",", ".")),
        /от|свыше/iu.test(weight[1] ?? "") || Boolean(weight[3] || weight[4])));
    }
  }
  return { rows: [...new Map(rows.map(row => [categoryKey(row), row])).values()], errors };
}

export function categoryKey(row: Pick<CategoryInput, "division"|"weight_min"|"weight_limit"> & {age_min:number|null;age_max:number|null}) {
  return JSON.stringify([row.division, row.age_min, row.age_max, row.weight_min, row.weight_limit]);
}
