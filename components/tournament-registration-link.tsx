"use client";

import { useEffect, useState } from "react";
import Link from "@/components/pending-link";

export default function TournamentRegistrationLink({href,label,closesAt}:{
  href:string; label:string; closesAt:string;
}) {
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{
    const close=Date.parse(closesAt);
    let timer: ReturnType<typeof setTimeout>;
    function update(){
      clearTimeout(timer);
      const now=Date.now();
      setNow(now);
      if (now<close) timer=setTimeout(update,Math.min(close-now,2147483647));
    }
    update();
    document.addEventListener("visibilitychange",update);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",update);};
  },[closesAt]);
  return now<Date.parse(closesAt)?<Link className="primary button-link" href={href}>{label}</Link>:null;
}
