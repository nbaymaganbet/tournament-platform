"use client";
import { tournamentDateRange, tournamentLocalDateTime } from "@/lib/tournament-dates";
import {availableDivisions,categoryLabel,divisionName} from "@/lib/tournament-divisions";
import {useEffect,useMemo,useState} from "react";
import Link from "@/components/pending-link";
import BracketFilters,{emptyBracketFilter,filterCategories,matchesAthleteFilter} from "./bracket-filters";
import BracketView from "./bracket-view";
import BracketShare from "./bracket-share";
import {categoryDone,compareBracketCategories,projectSchedule,nextMatchIds,type EventData} from "@/lib/event-brackets";
export default function PublicEventList({id,title,data,kk,mode,categoryId,multiDay=false,eventDate,divisionStarts=[]}:{id:string;title:string;data:EventData;kk:boolean;mode:"participants"|"brackets";categoryId?:string;multiDay?:boolean;eventDate?:string|null;divisionStarts?:{division:string;date:string;time:string}[]}){
 const [filter,setFilter]=useState(emptyBracketFilter),[pending,setPending]=useState<Record<string,boolean>>({}),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{if(mode!=="brackets")return;const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer)},[mode]);
 const [division,setDivision]=useState("");
 const divisions=availableDivisions(data.categories.map(category=>category.division??""));
 const divisionCategories=data.categories.filter(category=>!division||category.division===division);
 if(mode==="brackets")divisionCategories.sort(compareBracketCategories);
 const categoryChoices=divisionCategories.map(category=>({...category,name:categoryLabel(category.name,category.division)}));
 const matches=useMemo(()=>projectSchedule(data.matches,data.bout_minutes,data.bout_interval_minutes,data.athlete_rest_minutes,now),[data.matches,data.bout_minutes,data.bout_interval_minutes,data.athlete_rest_minutes,now]);
 const next=useMemo(()=>nextMatchIds(matches),[matches]);
 const categories=filterCategories(categoryChoices,data.participants,filter).filter(c=>!categoryId||c.id===categoryId);
 const showParticipantCount=mode==="participants"&&!categoryId;
 const hasCategoryFilter=!!(division||filter.category);
 const hasFilters=hasCategoryFilter||!!(filter.search||filter.club||filter.city);
 const matchingCategoryIds=new Set(categories.map(category=>category.id));
 const registeredCount=showParticipantCount?new Set(data.participants.map(person=>person.id)).size:0;
 const confirmedCount=showParticipantCount?new Set(data.participants.filter(person=>person.status==="confirmed").map(person=>person.id)).size:0;
 const matchingCount=showParticipantCount&&hasFilters?new Set(data.participants
  .filter(person=>(!hasCategoryFilter||matchingCategoryIds.has(person.category_id??""))&&matchesAthleteFilter(person,filter))
  .map(person=>person.id)).size:registeredCount;
 const formed=categories.filter(c=>c.published&&matches.some(m=>m.category_id===c.id));
 const group=(id:string)=>matches.filter(m=>m.category_id===id);
 const dayFor=(category:(typeof formed)[number])=>{
  const sectionStart=divisionStarts.find(start=>start.division===category.division);
  if(sectionStart)return sectionStart.date;
  const scheduled=data.matches.filter(m=>m.category_id===category.id).map(m=>m.division_start_at??m.approximate_time).filter((time):time is string=>!!time).sort()[0];
  return scheduled?tournamentLocalDateTime(scheduled).slice(0,10):eventDate??"";
 };
 const days=multiDay&&!categoryId?[...new Set(formed.map(dayFor))].sort((a,b)=>(!a?1:!b?-1:a.localeCompare(b))):[""];
 const results=(id:string)=>(data.results??[]).filter(r=>r.category_id===id);
 return <>
  {!categoryId&&divisions.length>0&&<label>{kk?"Бөлім":"Раздел"}<select className="field" value={division} onChange={event=>{setDivision(event.target.value);setFilter(emptyBracketFilter);}}><option value="">{kk?"Барлығы":"Все"}</option>{divisions.map(item=><option key={item} value={item}>{divisionName(item)}</option>)}</select></label>}
  {!categoryId&&<BracketFilters categories={categoryChoices} people={data.participants} kk={kk} value={filter} onChange={setFilter}/>}
  {showParticipantCount&&<>
   <p className="muted" role={hasFilters?undefined:"status"} style={{fontSize:"0.875rem",whiteSpace:"nowrap"}}>
    {kk?"Тіркелгендер":"Зарегистрировано"}: {registeredCount} · {kk?"Расталғандар":"Подтверждено"}: {confirmedCount}
   </p>
   {hasFilters&&<p className="muted" role="status">{kk?`Табылды: ${matchingCount} / ${registeredCount}`:`Найдено: ${matchingCount} из ${registeredCount}`}</p>}
  </>}
  {mode==="participants"?categories.map(c=>{
   const people=data.participants.filter(p=>p.category_id===c.id),confirmed=people.filter(p=>p.status==="confirmed"),unconfirmed=people.filter(p=>p.status!=="confirmed");
   return <section key={c.id} className="form-card public-participant-category">
    <header><h2>{c.name}</h2><span className="muted">{kk?"Расталғандар":"Подтверждено"}: {confirmed.length}</span></header>
    {confirmed.map(p=><article key={p.id} className="participant-card"><div className="participant-main"><strong>{p.name}</strong><small>{[p.club,p.city].filter(Boolean).join(" · ")}</small></div></article>)}
    {pending[c.id]&&unconfirmed.length>0&&<div><h3 className="public-pending-heading">{kk?"Расталмағандар":"Неподтверждённые"} · {unconfirmed.length}</h3>{unconfirmed.map(p=><article key={p.id} className="participant-card"><div className="participant-main"><strong>{p.name}</strong><small>{[p.club,p.city].filter(Boolean).join(" · ")}</small></div></article>)}</div>}
    {unconfirmed.length>0&&<button type="button" className="secondary" aria-expanded={!!pending[c.id]} onClick={()=>setPending(v=>({...v,[c.id]:!v[c.id]}))}>{pending[c.id]?(kk?"Расталмағандарды жасыру":"Скрыть неподтверждённых"):(kk?"Расталмағандарды көрсету":"Показать неподтверждённых")} · {unconfirmed.length}</button>}
   </section>;
  }):<>
   {!categoryId&&divisionStarts.length>0&&<div className="muted">
     {divisionStarts.filter(start=>!division||start.division===division).map(start=><p key={start.division}>
       {divisionName(start.division)} · {tournamentDateRange(start.date,null,kk)}, {start.time}
     </p>)}
   </div>}
   {!formed.length&&<div className="empty-state">{kk?"Торлар әлі дайын емес. Қалыптастырылуын күтіңіз.":"Сетки ещё не готовы. Ожидайте формирования."}</div>}
   {days.map(day=><div key={day}>
    {multiDay&&!categoryId&&<h2>{day?tournamentDateRange(day,null,kk):(kk?"Күні көрсетілмеген":"Дата уточняется")}</h2>}
    {formed.filter(c=>!multiDay||categoryId||dayFor(c)===day).map(c=><section className="form-card bracket-category-card" key={c.id}><div className="bracket-category-heading"><h2>{c.name}</h2><div className="bracket-category-actions">{categoryDone(group(c.id))&&<span className="status-pill">{kk?"Аяқталды":"Завершено"}</span>}<BracketShare title={title} groups={[{category:c,matches:group(c.id),results:results(c.id)}]} people={data.participants} url={`/tournaments/${id}/brackets/${c.id}`} kk={kk}/></div></div>{categoryId?<BracketView matches={group(c.id)} people={data.participants} kk={kk} roundRobin={c.format==="round_robin"} nextIds={next} results={results(c.id)} showDate={multiDay}/>:<Link className="button-link" href={`/tournaments/${id}/brackets/${c.id}`}>{kk?"Торды ашу":"Открыть сетку"}</Link>}</section>)}
   </div>)}
  </>}
 </>;
}
