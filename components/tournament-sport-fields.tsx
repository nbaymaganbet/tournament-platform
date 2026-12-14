"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { victoryMethods } from "@/lib/scoreboard";
import { divisionName } from "@/lib/tournament-divisions";

export type SportSettings = {
  sport: string;
  divisions: string[];
  divisionDescriptions?: Record<string, string>;
  divisionRenames?: Record<string, string>;
  victoryMethods: string[] | null;
};

export default function TournamentSportFields({ value, onChange }: {
  value: SportSettings;
  onChange: (settings: SportSettings) => void;
}) {
  const ru = useLocale() === "ru";
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const methods = value.victoryMethods ?? victoryMethods.map(([method]) => method);

  function saveDivision() {
    const next = name.trim();
    if (!next || ["all","legacy","gi","no_gi"].includes(next) || value.divisions.some(d => d !== editing && divisionName(d).toLowerCase() === next.toLowerCase())) {
      setError(ru ? "Введите уникальное название раздела." : "Бөлімнің бірегей атауын енгізіңіз.");
      return;
    }
    const id = editing && divisionName(editing) === next ? editing : next;
    const existing = { ...value.divisionDescriptions };
    const renames = { ...value.divisionRenames };
    if (editing) {
      delete existing[editing];
      const prior = Object.keys(renames).find(key => renames[key] === editing) ?? editing;
      delete renames[prior];
      if (prior !== id) renames[prior] = id;
    }
    onChange({
      ...value,
      divisions: editing ? value.divisions.map(d => d === editing ? id : d) : [...value.divisions, id],
      divisionDescriptions: { ...existing, [id]: description.trim() },
      divisionRenames: renames,
    });
    setAdding(false);
    setError("");
  }

  return <>
    <label>{ru ? "Вид спорта" : "Спорт түрі"}
      <input className="field" value={value.sport} onChange={event => onChange({ ...value, sport: event.target.value })} />
    </label>
    <fieldset>
      <legend>{ru ? "Разделы турнира" : "Жарыс бөлімдері"}</legend>
      {value.divisions.map(division => <div className="list-row" key={division}>
        <div><b>{divisionName(division)}</b>{value.divisionDescriptions?.[division] && <p>{value.divisionDescriptions[division]}</p>}</div>
        <div className="button-row">
          <button type="button" className="secondary" onClick={() => {
            setEditing(division); setName(divisionName(division)); setDescription(value.divisionDescriptions?.[division] ?? ""); setError(""); setAdding(true);
          }}>{ru ? "Редактировать" : "Өңдеу"}</button>
          <button type="button" className="secondary" onClick={() => {
            const remaining = { ...value.divisionDescriptions };
            const renames = Object.fromEntries(Object.entries(value.divisionRenames ?? {}).filter(([, next]) => next !== division));
            delete remaining[division];
            onChange({ ...value, divisions: value.divisions.filter(d => d !== division), divisionDescriptions: remaining, divisionRenames: renames });
            if (editing === division) setAdding(false);
          }}>{ru ? "Удалить" : "Жою"}</button>
        </div>
      </div>)}
      {adding ? <div className="form-grid">
        <label>{ru ? "Название раздела" : "Бөлім атауы"}<input className="field" value={name} onChange={event => setName(event.target.value)} /></label>
        <label>{ru ? "Описание (необязательно)" : "Сипаттама (міндетті емес)"}<textarea className="field" value={description} onChange={event => setDescription(event.target.value)} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="button-row">
          <button type="button" className="secondary" onClick={saveDivision}>{ru ? "Сохранить раздел" : "Бөлімді сақтау"}</button>
          <button type="button" className="secondary" onClick={() => setAdding(false)}>{ru ? "Отмена" : "Бас тарту"}</button>
        </div>
      </div> : <button type="button" className="secondary" onClick={() => {
        setEditing(null); setName(""); setDescription(""); setError(""); setAdding(true);
      }}>{ru ? "Добавить раздел" : "Бөлім қосу"}</button>}
    </fieldset>
    <fieldset>
      <legend>{ru ? "Способы победы" : "Жеңіс тәсілдері"}</legend>
      {victoryMethods.map(([method, ruLabel, kkLabel]) => <label className="checkbox-row" key={method}>
        <input type="checkbox" checked={methods.includes(method)} onChange={event => onChange({
          ...value,
          victoryMethods: event.target.checked ? [...methods, method] : methods.filter(item => item !== method),
        })} />
        {ru ? ruLabel : kkLabel}
      </label>)}
    </fieldset>
  </>;
}
