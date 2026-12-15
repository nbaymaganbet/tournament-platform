import { availableDivisions, divisionStart } from "@/lib/tournament-divisions";
import { tournamentDateRange, tournamentLocalDateTime } from "@/lib/tournament-dates";
import Link from "@/components/pending-link";
import LiveRefresh from "@/components/live-refresh";
import PublicEventList from "@/components/public-event-list";
import {createClient} from "@/lib/supabase/server";
import {getLocale} from "@/lib/i18n-server";
import type {EventData} from "@/lib/event-brackets";
import {getPublicEventData} from "@/lib/public-event-data";
import {notFound} from "next/navigation";
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params,s=await createClient(),locale=await getLocale(),kk=locale==="kk";
 const {data:t,error}=await s.from("tournaments").select("name,date,end_date,divisions,division_starts,gi_start_at,no_gi_start_at,schedule_start_time").eq("id",id).eq("is_public",true).neq("status","draft").maybeSingle();
 if(error)throw new Error("Could not load event");if(!t)notFound();
 const event:EventData|null=await getPublicEventData(id);if(!event)notFound();
 const range=tournamentDateRange(t.date,t.end_date,kk);
 const starts=availableDivisions(t.divisions).flatMap(division=>{
   const instant=divisionStart(t,division);
   const local=instant?tournamentLocalDateTime(instant):t.date?`${t.date}T${(t.schedule_start_time??"10:00").slice(0,5)}`:"";
   return local?[{division,date:local.slice(0,10),time:local.slice(11,16)}]:[];
 });
 return <main className="container dashboard-page"><LiveRefresh tournamentId={id} tables="tournaments,categories,brackets,registrations,category_participants,matches,match_schedule,results"/><Link className="back-link" href={`/tournaments/${id}`}>← {t.name}</Link><h1>{kk?"Торлар мен кесте":"Сетки и расписание"}</h1>{range&&<p className="muted">{range}</p>}<PublicEventList id={id} title={t.name} data={event} kk={kk} mode="brackets" multiDay={Boolean(t.end_date)} eventDate={t.date} divisionStarts={starts}/></main>;
}
