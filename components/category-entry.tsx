"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { divisionName } from "@/lib/tournament-divisions";
import { categoryInput, parseCategoryList, type CategoryInput } from "@/lib/bulk-categories";

export default function CategoryEntry({ divisions, initialDivision="", allowManual=true, onSave }: {
  divisions: string[];
  initialDivision?: string;
  allowManual?: boolean;
  onSave: (rows: CategoryInput[]) => Promise<string | void> | string | void;
}) {
  const kk = useLocale() === "kk";
  const [mode, setMode] = useState<"manual"|"list"|null>(null);
  const [division, setDivision] = useState(initialDivision || divisions[0] || "");
  const [other, setOther] = useState<string[]>([]);
  const [list, setList] = useState("");
  const [manual, setManual] = useState({ min:"", max:"", weight:"", plus:false });
  const [preview, setPreview] = useState<CategoryInput[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const selected = divisions.includes(division) ? division : divisions[0] ?? "";
  const example = kk ? "12–13 жас: 38 кг, 42 кг, 47 кг, 47+ кг" : "12–13 лет: до 38 кг, до 42 кг, до 47 кг, свыше 47 кг";

  function invalidate() { setPreview([]); setError(""); setMessage(""); }
  async function save(rows: CategoryInput[]) {
    if (!rows.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const failure = await onSave(rows);
      if (failure) { setError(failure); return; }
      setPreview([]);
      setList("");
      setManual({min:"",max:"",weight:"",plus:false});
      setMode(null);
      setMessage(kk ? "Санаттар қосылды." : "Категории добавлены.");
    } finally { setBusy(false); }
  }

  return <div>
    <div className="button-row">
      {allowManual && <button type="button" className="secondary" onClick={() => { setMode("manual"); invalidate(); }}>{kk?"Қолмен қосу":"+ Добавить категорию"}</button>}
      <button type="button" className="secondary" onClick={() => { setMode(mode==="list"?null:"list"); invalidate(); }}>{kk?"Тізіммен қосу":"Добавить списком"}</button>
    </div>
    {mode && <div className="form-card form-grid">
      {divisions.length>0 && <label>{kk?"Бөлім":"Раздел"}<select className="field" value={selected} onChange={event=>{setDivision(event.target.value);setOther([]);invalidate();}}>
        {divisions.map(item=><option key={item} value={item}>{divisionName(item)}</option>)}
      </select></label>}
      {mode==="manual" ? <>
        <label>{kk?"Ең кіші жас":"Возраст от"}<input className="field" type="number" min="1" value={manual.min} onChange={e=>setManual({...manual,min:e.target.value})}/></label>
        <label>{kk?"Ең үлкен жас":"Возраст до"}<input className="field" type="number" min="1" value={manual.max} onChange={e=>setManual({...manual,max:e.target.value})}/></label>
        <label>{kk?"Салмақ, кг":"Вес, кг"}<input className="field" type="number" min="0" step="any" value={manual.weight} onChange={e=>setManual({...manual,weight:e.target.value})}/></label>
        <label className="checkbox-row"><input type="checkbox" checked={manual.plus} onChange={e=>setManual({...manual,plus:e.target.checked})}/>{kk?"Осы салмақтан жоғары":"От этого веса и выше"}</label>
        <button type="button" className="primary" disabled={busy} onClick={()=>{
          const min=Number(manual.min),max=Number(manual.max),weight=Number(manual.weight);
          if(!Number.isInteger(min)||!Number.isInteger(max)||min<=0||max<min||!(weight>0)){
            setError(kk?"Жас пен салмақты дұрыс енгізіңіз.":"Укажите корректные возраст и вес.");return;
          }
          void save([categoryInput(kk,selected,min,max,weight,manual.plus)]);
        }}>{kk?"Санат қосу":"Добавить категорию"}</button>
      </> : <>
        <label>{kk?"Санаттар тізімі":"Список категорий"}<textarea className="field" rows={4} value={list} onChange={e=>{setList(e.target.value);invalidate();}}/></label>
        <p className="muted">{kk?"Әр жолға бір жас тобын жазыңыз. Қос нүктеден кейін салмақтарды үтірмен бөліңіз.":"Одна возрастная группа на строку. После двоеточия перечислите веса через запятую."} {example}</p>
        {divisions.some(d=>d!==selected)&&<fieldset><legend>{kk?"Басқа бөлімдерге де қолдану":"Применить также к другим разделам"}</legend>
          {divisions.filter(d=>d!==selected).map(d=><label key={d} className="checkbox-row"><input type="checkbox" checked={other.includes(d)} onChange={e=>{setOther(e.target.checked?[...other,d]:other.filter(item=>item!==d));invalidate();}}/>{divisionName(d)}</label>)}
        </fieldset>}
        <button type="button" className="secondary" disabled={busy||!list.trim()} onClick={()=>{
          const result=parseCategoryList(list,[selected,...other.filter(d=>divisions.includes(d)&&d!==selected)],kk);
          setPreview(result.rows);
          setError(result.errors.length?`${kk?"Жолдарды тексеріңіз":"Проверьте строки"}: ${result.errors.join(", ")}`:"");
        }}>{kk?"Санаттарды тексеру":"Проверить категории"}</button>
        {preview.length>0 && <div>
          {[...new Set(preview.map(row=>row.division))].map(d=><div key={d}>{d&&<strong>{divisionName(d)}</strong>}
            <ul>{preview.filter(row=>row.division===d).map(row=><li key={row.name}>{row.name}</li>)}</ul>
          </div>)}
          <button type="button" className="primary" disabled={busy||!!error} onClick={()=>void save(preview)}>{kk?"Санаттарды сақтау":"Сохранить категории"}</button>
        </div>}
      </>}
      {error && <p role="alert" className="error">{error}</p>}
    </div>}
    {message&&<p role="status" className="muted">{message}</p>}
  </div>;
}
