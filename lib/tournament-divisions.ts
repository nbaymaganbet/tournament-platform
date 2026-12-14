export type Division = string;
const legacyNames: Record<string, string> = { gi: "Gi", no_gi: "No-Gi" };

export function divisionName(division: Division) {
  return Object.hasOwn(legacyNames, division) ? legacyNames[division] : division;
}

export function availableDivisions(values: string[] | null | undefined): Division[] {
  return [...new Set((values ?? []).filter(Boolean))];
}

export function categoryLabel(name: string, division: string | undefined) {
  return division ? `${divisionName(division)} · ${name}` : name;
}

export function divisionStart(tournament: {
  division_starts?: Record<string, string> | null;
  gi_start_at?: string | null;
  no_gi_start_at?: string | null;
}, division: string) {
  return (Object.hasOwn(tournament.division_starts ?? {}, division) ? tournament.division_starts?.[division] : null)
    ?? (division === "gi" ? tournament.gi_start_at : division === "no_gi" ? tournament.no_gi_start_at : null);
}
