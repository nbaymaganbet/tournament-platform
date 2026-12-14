"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { divisionName, type Division } from "@/lib/tournament-divisions";

export default function DivisionSelect({ base, divisions, selected, legacyLabel, includeAll = false }: {
  base: string;
  divisions: Division[];
  selected: string;
  legacyLabel?: string;
  includeAll?: boolean;
}) {
  const router = useRouter();
  const kk = useLocale() === "kk";
  const [pending, startTransition] = useTransition();

  if (!divisions.length && !legacyLabel) return null;
  return <label className="form-field">
    {kk ? "Бөлім" : "Раздел"}
    <select
      className="field"
      value={selected || "legacy"}
      disabled={pending || (!includeAll && divisions.length === 1 && !legacyLabel)}
      onChange={(event) => {
        const division = event.target.value;
        startTransition(() => router.push(`${base}?division=${encodeURIComponent(division)}`));
      }}
    >
      {includeAll && <option value="all">{kk ? "Барлық бөлімдер" : "Все разделы"}</option>}
      {divisions.map((division) => <option key={division} value={division}>{divisionName(division)}</option>)}
      {legacyLabel && <option value="legacy">{legacyLabel}</option>}
    </select>
  </label>;
}
