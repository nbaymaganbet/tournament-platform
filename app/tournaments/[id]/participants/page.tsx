import Link from "@/components/pending-link";
import LiveRefresh from "@/components/live-refresh";
import PublicEventList from "@/components/public-event-list";
import {createClient} from "@/lib/supabase/server";
import {getLocale} from "@/lib/i18n-server";
import {getPublicEventData} from "@/lib/public-event-data";
import {notFound} from "next/navigation";
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params,s=await createClient(),locale=await getLocale(),kk=locale==="kk";
 const {data:t,error}=await s.from("tournaments").select("name").eq("id",id).eq("is_public",true).neq("status","draft").maybeSingle();
 if(error)throw new Error("Could not load event");if(!t)notFound();
 const data=await getPublicEventData(id);if(!data)notFound();
 return <main className="container dashboard-page"><LiveRefresh tournamentId={id} tables="tournaments,categories,registrations,participants,category_participants"/><Link className="back-link" href={`/tournaments/${id}`}>← {t.name}</Link><h1>{kk?"Қатысушылар":"Участники"}</h1><PublicEventList id={id} title={t.name} data={{...data,matches:[],results:[]}} kk={kk} mode="participants"/></main>;
}
