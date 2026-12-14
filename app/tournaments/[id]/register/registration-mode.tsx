"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import type { RegistrationCategory } from "@/lib/registration-categories";
import RegistrationForm from "./registration-form";
import TeamRegistration from "./team-registration";

export default function RegistrationMode(props:{
  tournamentId:string; divisions:string[]; categories:RegistrationCategory[]; enabled:boolean;
}) {
  const kk=useLocale()==="kk";
  const [team,setTeam]=useState(false);
  return <>
    <button type="button" className="secondary" onClick={()=>setTeam(current=>!current)}>
      {team?(kk?"Жеке өтінім":"Одиночная заявка"):(kk?"Командалық өтінім":"Командная заявка")}
    </button>
    {team?<TeamRegistration {...props}/>:<RegistrationForm {...props}/>}
  </>;
}
