"use client";
import TournamentDateFields, { type TournamentDateValues } from "@/components/tournament-date-fields";
import { tournamentLocalDateTime, tournamentLocalInstant, validTournamentDates } from "@/lib/tournament-dates";

import CategoryEntry from "@/components/category-entry";
import { type CategoryInput } from "@/lib/bulk-categories";
import { saveCategories } from "@/lib/save-categories";
import LoadingIndicator from "@/components/loading-indicator";
import { ActionScope, useActionFeedback } from "@/components/action-feedback";
import { uiText } from "@/lib/ui-text";

import { useLocale } from "@/components/locale-provider";

import { FormEvent, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "@/components/pending-link";
import { uploadPoster, posterStoragePaths } from "@/lib/poster-upload";
import TournamentSportFields, { type SportSettings } from "@/components/tournament-sport-fields";
import { availableDivisions, divisionName } from "@/lib/tournament-divisions";
import PosterFiles from "@/components/poster-files";
import { createClient } from "@/lib/supabase/client";

type Tournament={id:string;organizer_id:string;name:string;date:string|null;end_date:string|null;city:string|null;venue:string|null;club_name:string|null;sport:string|null;description:string|null;entry_fee:number;registration_deadline:string|null;status:string;is_public:boolean;poster_url:string|null;regulations_text:string|null};
type Poster={id:string;public_url:string;sort_order:number;storage_path:string};
type Doc={id:string;name:string;storage_path:string;mime_type:string|null};

export default function TournamentSettingsPage(){
 const L = (text: string) => uiText(locale, text);

 const{id}=useParams<{id:string}>();const router=useRouter();
 const[t,setT]=useState<Tournament|null>(null);const[posters,setPosters]=useState<Poster[]>([]);const[doc,setDoc]=useState<Doc|null>(null);const[organizerId,setOrganizerId]=useState<string|null>(null);const locale = useLocale();
 const[dates,setDates]=useState<TournamentDateValues>({date:"",endDate:"",multiDay:false,deadline:""});
 const[form,setForm]=useState({name:"",city:"",venue:"",clubName:"",description:"",regulationsText:""});
 const [categorySelection,setCategorySelection]=useState(false);
 const [categoryRows,setCategoryRows]=useState<{id:string;name:string;division:string}[]>([]);
 const [sportSettings,setSportSettings]=useState<SportSettings>({sport:"",divisions:[],victoryMethods:null});
 const[posterRemoving,setPosterRemoving]=useState<string|null>(null);
 const[posterFiles,setPosterFiles]=useState<File[]>([]);const[regulations,setRegulations]=useState<File|null>(null);const[loading,setLoading]=useState(true);const[saving,setSaving]=useState(false);const[error,setError]=useState("");const[ok,setOk]=useState("");const ru=locale==="ru";
 useEffect(()=>{(async()=>{const s=createClient();const{data:{user}}=await s.auth.getUser();if(!user){setLoading(false);router.replace("/login");return}const{data:tournament}=await s.from("tournaments").select("id,organizer_id,name,date,end_date,city,venue,club_name,sport,description,entry_fee,registration_deadline,status,is_public,poster_url,regulations_text,divisions,victory_methods,division_descriptions,category_selection_enabled").eq("id",id).maybeSingle();if(!tournament){setLoading(false);router.replace("/organizer");return}setOrganizerId(tournament.organizer_id);setT(tournament);setCategorySelection(tournament.category_selection_enabled);const{data:categories}=await s.from("categories").select("id,name,division").eq("tournament_id",id).order("sort_order");setCategoryRows(categories??[]);setSportSettings({sport:tournament.sport??"",divisions:availableDivisions(tournament.divisions),divisionDescriptions:tournament.division_descriptions,victoryMethods:tournament.victory_methods});setDates({date:tournament.date??"",endDate:tournament.end_date??"",multiDay:Boolean(tournament.end_date),deadline:tournament.registration_deadline?tournamentLocalDateTime(tournament.registration_deadline):""});setForm({name:tournament.name,city:tournament.city||"",venue:tournament.venue||"",clubName:tournament.club_name||"",description:tournament.description||"",regulationsText:tournament.regulations_text||""});const{data:posterRows}=await s.from("tournament_posters").select("id,public_url,sort_order,storage_path").eq("tournament_id",id).order("sort_order",{ascending:true});setPosters(posterRows||[]);const{data:docs}=await s.from("documents").select("id,name,storage_path,mime_type").eq("tournament_id",id).eq("is_public",true).order("created_at",{ascending:false}).limit(1);setDoc(docs?.[0]||null);setLoading(false)})().catch(()=>setError(ru?"Не удалось загрузить настройки.":"Баптауларды жүктеу мүмкін болмады.")).finally(()=>setLoading(false));},[id,router]);
 async function persistDivisions(){
   const {error}=await createClient().rpc("save_tournament_divisions",{
     p_tournament_id:id,p_divisions:sportSettings.divisions,p_descriptions:sportSettings.divisionDescriptions??{},p_renames:sportSettings.divisionRenames??{},
   });
   if(!error) setSportSettings(current=>({...current,divisionRenames:{}}));
   return error?.message;
 }
 async function saveCategoryRows(rows:CategoryInput[]){
   const divisionError=await persistDivisions();
   if(divisionError)return divisionError;
   const s=createClient();
   const categoryError=await saveCategories(s,id,rows);
   if(categoryError)return categoryError;
   const {data,error}=await s.from("categories").select("id,name,division").eq("tournament_id",id).order("sort_order");
   if(error)return error.message;
   setCategoryRows(data??[]);
 }
 function update(k:keyof typeof form,v:string|boolean){setForm(x=>({...x,[k]:v}))}
 const action = useActionFeedback(() => { setSaving(false);setPosterRemoving(null); });
 async function removePoster(poster:Poster){ return action.run(async () => {
  if(!window.confirm(ru?"Удалить эту афишу?":"Осы афишаны жою керек пе?"))return;
  setPosterRemoving(poster.id);setError("");setOk("");
  const s=createClient();
  const {data,error:removeError}=await s.rpc("delete_tournament_poster",{p_poster_id:poster.id});
  if(removeError){setError(removeError.message);setPosterRemoving(null);return;}
  const {error:storageError}=await s.storage.from("posters").remove(posterStoragePaths(poster));
  setPosters(rows=>rows.filter(row=>row.id!==poster.id));
  setT(row=>row?{...row,poster_url:data?.poster_url??null}:row);
  if(storageError)setError(storageError.message);
  setPosterRemoving(null);
  }); }
 async function save(e:FormEvent<HTMLFormElement>){ e.preventDefault(); const publish=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="publish"; return action.run(async () => { setSaving(true);setError("");setOk("");const s=createClient();if(!form.name.trim()){setError(ru?"Введите название турнира.":"Турнир атауын енгізіңіз.");setSaving(false);return}if(sportSettings.victoryMethods?.length===0){setError(ru?"Выберите хотя бы один способ победы.":"Кемінде бір жеңіс тәсілін таңдаңыз.");setSaving(false);return}if(posters.length+posterFiles.length>5){setError(ru?"Можно иметь максимум 5 афиш.":"Ең көбі 5 афиша болуы керек.");setSaving(false);return}
 if(publish&&!sportSettings.sport.trim()){setError(ru?"Укажите вид спорта.":"Спорт түрін енгізіңіз.");setSaving(false);return;}
 const deadline=tournamentLocalInstant(dates.deadline);
 if(!validTournamentDates(dates.date,dates.endDate,dates.multiDay)||(publish&&!dates.date&&!deadline)||(publish&&deadline&&Date.parse(deadline)<=Date.now())){
   setError(ru?"Проверьте даты турнира и срок приёма заявок.":"Жарыс күндері мен өтінім қабылдау мерзімін тексеріңіз.");setSaving(false);return;
 }
 const divisionError=await persistDivisions();
 if(divisionError){setError(divisionError);setSaving(false);return;}
 const{error:saveError}=await s.from("tournaments").update({name:form.name.trim(),date:dates.date||null,end_date:dates.multiDay?dates.endDate:null,registration_deadline:deadline,city:form.city.trim()||null,venue:form.venue.trim()||null,club_name:form.clubName.trim()||null,sport:sportSettings.sport.trim()||null,category_selection_enabled:categorySelection,victory_methods:sportSettings.victoryMethods,description:form.description.trim()||null,regulations_text:form.regulationsText.trim()||null,updated_at:new Date().toISOString()}).eq("id",id);if(saveError){setError(saveError.message);setSaving(false);return}
 if(posterFiles.length){if(!organizerId){setError(L("Organizer profile not found"));setSaving(false);return}const newRows:Poster[]=[];for(let i=0;i<posterFiles.length;i++){let uploaded;try{uploaded=await uploadPoster(s,posterFiles[i],organizerId,id)}catch(error){setError(`${L("Афиша")}: ${error instanceof Error?error.message:String(error)}`);setSaving(false);return}const{data:row,error:e2}=await s.from("tournament_posters").insert({tournament_id:id,...uploaded,sort_order:posters.length+i}).select("id,public_url,sort_order,storage_path").single();if(e2||!row){setError(`${L("Афиша")}: ${e2?.message||L("не удалось сохранить")}`);setSaving(false);return}newRows.push(row)}if(posters.length===0){await s.from("tournaments").update({poster_url:newRows[0].public_url}).eq("id",id).eq("organizer_id",organizerId)}setPosters(x=>[...x,...newRows].sort((a,b)=>a.sort_order-b.sort_order));setPosterFiles([])}
 if(regulations){if(!organizerId){setError(L("Organizer profile not found"));setSaving(false);return}const path=`${organizerId}/${id}/${Date.now()}-${regulations.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const{error:u}=await s.storage.from("regulations").upload(path,regulations,{upsert:false,contentType:regulations.type||undefined});if(u){setError(`${L("Положение")}: ${u.message}`);setSaving(false);return}const{data:url}=s.storage.from("regulations").getPublicUrl(path);await s.from("documents").delete().eq("tournament_id",id);const{error:e2}=await s.from("documents").insert({tournament_id:id,name:regulations.name,storage_path:url.publicUrl,mime_type:regulations.type||null,is_public:true});if(e2){setError(`${L("Положение")}: ${e2.message}`);setSaving(false);return}setDoc({id:"new",name:regulations.name,storage_path:url.publicUrl,mime_type:regulations.type||null});if(regulations.type === "application/pdf" || regulations.name.toLowerCase().endsWith(".pdf")){const extraction=await fetch(`/api/tournaments/${id}/regulations/extract`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({storagePath:path})});const result=await extraction.json().catch(()=>({}));if(!extraction.ok){setError(L("Не удалось преобразовать PDF в текст. Вставьте текст положения вручную."));setSaving(false);return}if(typeof result.text === "string"){update("regulationsText",result.text);await s.from("tournaments").update({regulations_text:result.text,updated_at:new Date().toISOString()}).eq("id",id).eq("organizer_id",organizerId)}}setRegulations(null)}
 if(publish){
   const {error:publishError}=await s.from("tournaments").update({status:"registration_open",is_public:true}).eq("id",id).eq("status","draft");
   if(publishError){setError(publishError.message);setSaving(false);return;}
 }
 setT(x=>x?{...x,...form,...(publish?{status:"registration_open",is_public:true}:{}),date:dates.date||null,end_date:dates.multiDay?dates.endDate:null,registration_deadline:deadline,city:form.city||null,sport:sportSettings.sport||null,venue:form.venue||null,club_name:form.clubName||null,description:form.description||null,regulations_text:form.regulationsText||null}:x);setOk(ru?"Изменения сохранены.":"Өзгерістер сақталды.");setSaving(false);router.refresh() }); }
 if(loading)return <main className="container dashboard-page"><LoadingIndicator /></main>; if(!t)return <main className="container dashboard-page"><p className="error" role="alert">{error||(ru?"Не удалось загрузить настройки.":"Баптауларды жүктеу мүмкін болмады.")}</p></main>;
 return <ActionScope pending={action.pending} error={action.error} paused={true}>{<main className="container dashboard-page"><div className="page-topline"><Link className="back-link" href={`/organizer/tournaments/${id}`}>← {ru?"Турнир":"Жарыс"}</Link></div><section className="form-card"><div className="eyebrow">{ru?"НАСТРОЙКИ":"БАПТАУЛАР"}</div><h1>{ru?"Настройки турнира":"Жарыс баптаулары"}</h1><form className="tournament-form" onSubmit={save}>
  <section className="panel"><h2>{ru?"Управление турниром":"Жарысты басқару"}</h2><label>{ru?"Название":"Атауы"}<input className="field" value={form.name} onChange={e=>update("name",e.target.value)} required/></label><div>{ru?"Афиши":"Афишалар"}<p className="muted">{ru?`${posters.length}/5 загружено.`:`${posters.length}/5 жүктелді.`}</p>{posters.length>0&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))",gap:10,marginBottom:14}}>{posters.map((p,i)=><div key={p.id}><img src={p.public_url} alt="" style={{width:"100%",aspectRatio:"3/4",objectFit:"contain",background:"#090a0c",borderRadius:10}}/><span className="muted">{i+1}</span><button type="button" className="secondary" disabled={saving||posterRemoving!==null} onClick={()=>void removePoster(p)}>{ru?"Удалить":"Жою"}</button></div>)}</div>}<PosterFiles files={posterFiles} onChange={setPosterFiles} maxFiles={5-posters.length} disabled={saving||posterRemoving!==null}/></div><TournamentSportFields value={sportSettings} onChange={setSportSettings} /><label>{ru?"Описание":"Сипаттама"}<textarea className="field textarea" rows={5} value={form.description} onChange={e=>update("description",e.target.value)}/></label><TournamentDateFields values={dates} onChange={setDates}/></section>
  <section className="panel"><h2>{ru?"Место":"Орын"}</h2><label>{ru?"Город":"Қала"}<input className="field" value={form.city} onChange={e=>update("city",e.target.value)}/></label><label>{ru?"Адрес":"Мекенжай"}<input className="field" placeholder={ru?"Улица, номер дома":"Көше, үй нөмірі"} value={form.venue} onChange={e=>update("venue",e.target.value)}/></label><label>{ru?"Название клуба (если есть)":"Клуб атауы (бар болса)"}<input className="field" value={form.clubName} onChange={e=>update("clubName",e.target.value)}/></label></section>
  <section className="panel" id="regulations"><div className="section-header"><div><h2>{ru?"Положение":"Ереже"}</h2><p className="muted">{ru?"Можно вставить готовый текст или загрузить PDF. PDF автоматически преобразуется в текст для просмотра на сайте.":"Дайын мәтінді енгізуге немесе PDF жүктеуге болады. PDF сайтта көруге ыңғайлы мәтінге автоматты түрлендіріледі."}</p></div></div><label>{ru?"Текст положения":"Ереже мәтіні"}<textarea className="field textarea" rows={16} value={form.regulationsText} onChange={e=>update("regulationsText",e.target.value)} placeholder={ru?"Вставьте полный текст положения сюда…":"Ереженің толық мәтінін осы жерге енгізіңіз…"}/></label>{doc?<p className="muted">{ru?"Загруженный файл":"Жүктелген файл"}: <a href={doc.storage_path} target="_blank" rel="noreferrer">{doc.name}</a></p>:<p className="muted">{ru?"PDF-файл пока не загружен.":"PDF файлы әлі жүктелмеген."}</p>}<label>{ru?"Загрузить PDF положения":"Ереже PDF файлын жүктеу"}<input className="field" type="file" accept="application/pdf,.pdf" onChange={e=>setRegulations(e.target.files?.[0]||null)}/></label></section>
  <section className="panel">
   <h2>{ru?"Категории":"Санаттар"}</h2>
   <label className="checkbox-row"><input type="checkbox" checked={categorySelection} onChange={event=>setCategorySelection(event.target.checked)}/>{ru?"Разрешить выбор весовой категории":"Салмақ санатын таңдауға рұқсат беру"}</label>
   <CategoryEntry divisions={sportSettings.divisions} onSave={saveCategoryRows}/>
   {categoryRows.length>0&&<ul>{categoryRows.map(row=><li key={row.id}>{row.division?`${divisionName(row.division)} · `:""}{row.name}</li>)}</ul>}
  </section>
  {error&&<p className="error" role="alert">{error}</p>}{ok&&<p className="success" role="status">{ok}</p>}<div className="button-row"><button className={t.status==="draft"?"secondary":"primary"} disabled={saving||posterRemoving!==null}>{saving?(ru?"Сохраняем…":"Сақталуда…"):t.status==="draft"?(ru?"Сохранить черновик":"Жобаны сақтау"):(ru?"Сохранить изменения":"Өзгерістерді сақтау")}</button>{t.status==="draft"&&<button className="primary" value="publish" disabled={saving||posterRemoving!==null}>{ru?"Опубликовать и открыть регистрацию":"Жариялау және тіркеуді ашу"}</button>}</div>
 </form></section></main>}</ActionScope>;
}

