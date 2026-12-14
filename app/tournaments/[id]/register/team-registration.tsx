"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { ActionScope, useActionFeedback } from "@/components/action-feedback";
import Link from "@/components/pending-link";
import { createClient } from "@/lib/supabase/client";
import { divisionName } from "@/lib/tournament-divisions";
import { eligibleCategories, type RegistrationCategory } from "@/lib/registration-categories";
import RegistrationCategoryFields from "./registration-category-fields";

type Athlete = {
  name:string;
  age:string;
  weight:string;
  divisions:string[];
  categories:Record<string,string>;
  invalidDivision:boolean;
};

function parseRoster(text:string, divisions:string[]):Athlete[] {
  return text.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
    const columns=line.includes("\t")?line.split("\t"):line.includes(";")?line.split(";"):line.split(",");
    const [name, age="", baseWeight="", ...rest]=columns.map(value=>value.trim());
    // A decimal comma in a pasted weight may occupy one additional column.
    const decimal=!line.includes("\t")&&!line.includes(";")&&/^\d+$/.test(baseWeight)&&/^\d+\s*(?:кг)?$/iu.test(rest[0]??"");
    const weight=decimal?`${baseWeight}.${rest.shift()?.replace(/\s*кг$/iu,"")}`:baseWeight.replace(",",".").replace(/\s*кг$/iu,"");
    const labels=rest.join(",").split(/\s+и\s+|\s*[+/|,]\s*/iu).filter(Boolean);
    const matched=labels.map(label=>divisions.find(value=>divisionName(value).toLowerCase()===label.toLowerCase()));
    return {name,age:age.replace(/\s*(?:лет|жас|года?)$/iu,""),weight,
      divisions:[...new Set(matched.filter((value):value is string=>Boolean(value)))],categories:{},
      invalidDivision:matched.some(value=>!value)};
  });
}

export default function TeamRegistration({ tournamentId, divisions, categories, enabled }: {
  tournamentId:string; divisions:string[]; categories:RegistrationCategory[]; enabled:boolean;
}) {
  const kk=useLocale()==="kk";
  const [contact,setContact]=useState({coach:"",phone:"",club:""});
  const [list,setList]=useState("");
  const [athletes,setAthletes]=useState<Athlete[]>([]);
  const [review,setReview]=useState(false);
  const [error,setError]=useState("");
  const [sent,setSent]=useState<number|null>(null);
  const action=useActionFeedback();
  const patch=(index:number,next:Partial<Athlete>)=>setAthletes(rows=>rows.map((row,i)=>i===index?{...row,...next}:row));

  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if (!review || action.pending || sent!==null) return;
    return action.run(async()=>{
      setError("");
      const invalid=athletes.findIndex(row=>row.name.trim().split(/\s+/).length<2||!Number.isInteger(Number(row.age))
        ||Number(row.age)<=0||!(Number(row.weight)>0)||row.invalidDivision||(divisions.length>0&&!row.divisions.length));
      if(invalid>=0){setError(`${kk?"Жолды тексеріңіз":"Проверьте строку"} ${invalid+1}`);return;}
      if(Object.values(contact).some(v=>!v.trim())){setError(kk?"Байланыс деректерін толтырыңыз.":"Укажите имя тренера, телефон и клуб.");return;}
      const keys=athletes.map(row=>JSON.stringify([row.name.trim().toLowerCase().replace(/\s+/g," "),Number(row.age)]));
      if(new Set(keys).size!==keys.length){setError(kk?"Тізімде қайталанған спортшылар бар.":"В списке есть повторяющиеся спортсмены. Укажите все разделы в одной строке.");return;}
      const payload=athletes.map(row=>{
        const [first,...last]=row.name.trim().split(/\s+/);
        const selected=divisions.length?row.divisions:[""];
        const choices=Object.fromEntries(selected.flatMap(d=>{
          const id=row.categories[d];
          return id&&eligibleCategories(categories,d,Number(row.age),Number(row.weight)).some(c=>c.id===id)?[[d,id]]:[];
        }));
        return {p_first_name:first,p_last_name:last.join(" "),p_age:Number(row.age),p_weight:Number(row.weight),
          p_phone:contact.phone.trim(),p_club:contact.club.trim(),p_coach:contact.coach.trim(),
          p_divisions:divisions.length?selected:null,categories:choices};
      });
      const {data,error}=await createClient().rpc("submit_registration_batch",{p_tournament_id:tournamentId,p_athletes:payload});
      if(error||!data){setError(error?.message??(kk?"Өтінімдерді жіберу мүмкін болмады.":"Не удалось отправить заявки."));return;}
      setSent(data);
    });
  }

  if(sent!==null)return <div className="success-card" role="status">
    <h2>{kk?"Командалық өтінім жіберілді":"Командная заявка отправлена"}</h2>
    <p>{kk?"Спортшылар":"Спортсменов"}: {athletes.length} · {kk?"Өтінімдер":"Заявок"}: {sent}</p>
    <Link className="button-link" href={`/tournaments/${tournamentId}`}>{kk?"Жарысқа оралу":"Вернуться к турниру"}</Link>
  </div>;

  return <ActionScope pending={action.pending} error={action.error} paused={true}><form className="form-grid" onSubmit={submit}>
    {([["coach",kk?"Жаттықтырушының аты":"Имя тренера"],["phone",kk?"Телефон":"Телефон"],["club",kk?"Клуб":"Клуб"]] as const).map(([key,label])=>
      <label className="form-field" key={key}><span>{label}</span><input required type={key==="phone"?"tel":"text"} value={contact[key]} onChange={event=>setContact({...contact,[key]:event.target.value})}/></label>)}
    {!review ? <>
      <label className="form-field"><span>{kk?"Спортшылар тізімі":"Список спортсменов"}</span>
        <textarea rows={7} value={list} onChange={event=>setList(event.target.value)}/></label>
      <p className="muted">{kk?`Әр жолға бір спортшы. Аты Тегі, жас, салмақ (кг)${divisions.length?", бөлім":""}.`:`Один спортсмен на строку. Имя Фамилия, возраст, вес в кг${divisions.length?", раздел":""}.`}</p>
      <button type="button" className="primary" disabled={!list.trim()} onClick={()=>{setAthletes(parseRoster(list,divisions));setReview(true);setError("");}}>{kk?"Тізімді тексеру":"Проверить список"}</button>
    </> : <>
      <h2>{kk?"Тізімді тексеру":"Проверка списка"}</h2>
      {athletes.map((row,index)=><div className="form-card form-grid" key={index}>
        <label className="form-field">{kk?"Аты Тегі":"Имя Фамилия"}<input required value={row.name} onChange={event=>patch(index,{name:event.target.value})}/></label>
        <label className="form-field">{kk?"Жасы":"Возраст"}<input type="number" required min="1" value={row.age} onChange={event=>patch(index,{age:event.target.value,categories:{}})}/></label>
        <label className="form-field">{kk?"Салмақ, кг":"Вес, кг"}<input type="number" required min="0.01" step="any" value={row.weight} onChange={event=>patch(index,{weight:event.target.value,categories:{}})}/></label>
        {divisions.length>0&&<fieldset><legend>{kk?"Бөлімдер":"Разделы"}</legend>
          {divisions.map(d=><label className="checkbox-row" key={d}><input type="checkbox" checked={row.divisions.includes(d)} onChange={event=>patch(index,{invalidDivision:false,
            divisions:event.target.checked?[...row.divisions,d]:row.divisions.filter(item=>item!==d)})}/>{divisionName(d)}</label>)}
          {row.invalidDivision&&<p className="error">{kk?"Бөлімді таңдаңыз.":"Уточните раздел."}</p>}
        </fieldset>}
        <RegistrationCategoryFields divisions={divisions.length?row.divisions:[""]} categories={categories} age={Number(row.age)} weight={Number(row.weight)}
          choices={row.categories} enabled={enabled} kk={kk} onChange={(d,id)=>patch(index,{categories:{...row.categories,[d]:id}})}/>
      </div>)}
      <div className="button-row"><button type="button" className="secondary" disabled={action.pending} onClick={()=>setReview(false)}>{kk?"Тізімге оралу":"Вернуться к списку"}</button>
        <button type="submit" className="primary" disabled={action.pending}>{kk?"Командалық өтінімді жіберу":"Отправить командную заявку"}</button></div>
    </>}
    {error&&<p className="error" role="alert">{error}</p>}
  </form></ActionScope>;
}
