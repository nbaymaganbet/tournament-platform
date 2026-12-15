"use client";

import { useLocale } from "@/components/locale-provider";

export type TournamentDateValues = { date:string; endDate:string; multiDay:boolean; deadline:string };

export default function TournamentDateFields({values,onChange}:{
  values:TournamentDateValues; onChange:(values:TournamentDateValues)=>void;
}) {
  const kk=useLocale()==="kk";
  return <div className="form-grid">
    <label>{values.multiDay?(kk?"Басталу күні":"Дата начала"):(kk?"Жарыс күні":"Дата турнира")}
      <input className="field" type="date" value={values.date} required={values.multiDay}
        onChange={e=>onChange({...values,date:e.target.value})}/>
    </label>
    <label className="checkbox-row"><input type="checkbox" checked={values.multiDay}
      onChange={e=>onChange({...values,multiDay:e.target.checked,endDate:e.target.checked?values.endDate:""})}/>
      {kk?"Жарыс бірнеше күнге созылады":"Турнир длится несколько дней"}
    </label>
    {values.multiDay&&<label>{kk?"Соңғы күн":"Последний день"}
      <input className="field" type="date" required min={values.date||undefined} value={values.endDate}
        onChange={e=>onChange({...values,endDate:e.target.value})}/>
    </label>}
    <fieldset>
      <legend>{kk?"Өтінім қабылдау":"Приём заявок"}</legend>
      <label>{kk?"Өтінім қабылдау мерзімі":"Принимать заявки до"}
        <input className="field" type="datetime-local" value={values.deadline}
          onChange={e=>onChange({...values,deadline:e.target.value})}/>
      </label>
      <p className="muted">{kk?"Уақыт Астана бойынша. Бос қалса, өтінімдер жарыстың соңғы күні аяқталғанда жабылады.":"Время Астаны. Если оставить поле пустым, приём заявок закроется в конце последнего дня турнира."}</p>
    </fieldset>
  </div>;
}
