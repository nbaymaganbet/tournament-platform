import { availableDivisions, categoryLabel,divisionStart } from "@/lib/tournament-divisions";
import { uiText } from "@/lib/ui-text";
import { getLocale } from "@/lib/i18n-server";
import Link from "@/components/pending-link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ScheduleClient from "./schedule-client";
import MatsClient from "../mats/mats-client";
import { hasTournamentPermission, permissionDeniedPage } from "@/lib/tournament-permissions";

export default async function SchedulePage({params}:{params:Promise<{id:string}>}) {
 const locale = await getLocale();const L = (text: string) => uiText(locale, text);

  const {id}=await params;
  const s=await createClient();
  const {data:{user}}=await s.auth.getUser();
  if(!user)return null;
  if(!(await hasTournamentPermission(s,id,"schedule")))return permissionDeniedPage();

  const {data:t}=await s.from("tournaments").select("id,name,organizer_id,date,end_date,divisions,gi_start_at,no_gi_start_at,division_starts,schedule_start_time,bout_minutes,bout_interval_minutes,athlete_rest_minutes,schedule_category_order").eq("id",id).single();
  if(!t)notFound();

  const [{data:o},{data:member}]=await Promise.all([
    s.from("organizers").select("id").eq("user_id",user.id).maybeSingle(),
    s.from("tournament_members").select("role").eq("tournament_id",id).eq("user_id",user.id).maybeSingle()
  ]);
  if(o?.id!==t.organizer_id&&!member)notFound();

  const {count:scheduledCount}=await s.from("match_schedule").select("id,matches!inner(tournament_id)",{count:"exact",head:true}).eq("matches.tournament_id",id);
  const {data:mats}=await s.from("mats").select("id,name,sort_order,is_active").eq("tournament_id",id).order("sort_order");
  const {data:categories}=await s.from("categories").select("id,name,age_group_name,division,age_min,age_max,weight_limit,sort_order,preferred_mat_id").eq("tournament_id",id).order("sort_order");

  return <main className="container dashboard-page">
    <div className="page-topline"><Link className="back-link" href={"/organizer/tournaments/"+id}>← {t.name}</Link></div>
    <div className="section-header"><div><h1>{L("Зоны, расписание и табло")}</h1><p className="muted">{L("Создайте зоны, назначьте их категориям и задайте начало соревнований.")}</p></div></div>

    <details className="form-card" style={{marginBottom:16}}>
      <summary className="schedule-summary">{L("Зоны турнира")}</summary>
      <p className="muted">{L("Добавляйте, переименовывайте, включайте или выключайте зоны, на которых проходят поединки.")}</p>
      <MatsClient tournamentId={id} initialMats={mats??[]} initialCategories={(categories??[]).map(c=>({
        id:c.id, name:categoryLabel([c.age_group_name,c.name].filter(Boolean).join(" · "),c.division), preferred_mat_id:c.preferred_mat_id,
      }))}/>
    </details>

    <ScheduleClient savedCategoryOrder={t.schedule_category_order??[]} categories={(categories??[]).map(c=>({
      id:c.id, name:categoryLabel([c.age_group_name,c.name].filter(Boolean).join(" · "),c.division),
      ageMin:c.age_min??Number.MAX_SAFE_INTEGER, ageMax:c.age_max??Number.MAX_SAFE_INTEGER,
    }))} divisionStarts={availableDivisions(t.divisions).map(division=>{
      const start=divisionStart(t,division);
      const parts=start?Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Almaty",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(start)).map(part=>[part.type,part.value])):null;
      return {division,date:parts?`${parts.year}-${parts.month}-${parts.day}`:t.date??"",time:parts?`${parts.hour}:${parts.minute}`:(t.schedule_start_time??"10:00").slice(0,5),saved:Boolean(start)};
    })} tournamentId={id} eventDate={t.date} eventEndDate={t.end_date} startTime={t.schedule_start_time??"10:00"} scheduledCount={scheduledCount??0} timing={{duration:t.bout_minutes??5,gap:t.bout_interval_minutes??0,rest:t.athlete_rest_minutes??5}}/>
  </main>
}

