"use client";

import { divisionName } from "@/lib/tournament-divisions";
import { eligibleCategories, type RegistrationCategory } from "@/lib/registration-categories";

export default function RegistrationCategoryFields({ divisions, categories, age, weight, choices, onChange, enabled, kk }: {
  divisions: string[];
  categories: RegistrationCategory[];
  age: number;
  weight: number;
  choices: Record<string,string>;
  onChange: (division:string,id:string)=>void;
  enabled: boolean;
  kk: boolean;
}) {
  return <>{divisions.map(division => {
    const eligible = eligibleCategories(categories,division,age,weight);
    const first = eligible[0];
    const label = division ? divisionName(division) : kk ? "Салмақ санаты" : "Весовая категория";
    return enabled && eligible.length ? <label className="form-field" key={division}>
      <span>{label}</span>
      <select className="field" value={choices[division]??""} onChange={event=>onChange(division,event.target.value)}>
        <option value="">{kk?"Автоматты бөлу":"Автоматическое распределение"} · {first.name}</option>
        {eligible.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label> : <p className="muted" key={division}>{label}: {first?.name??(kk?"Ұйымдастырушы анықтайды":"Определит организатор")}</p>;
  })}</>;
}
