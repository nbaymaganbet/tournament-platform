import { createClient } from "@/lib/supabase/client";
import { categoryKey, type CategoryInput } from "@/lib/bulk-categories";

export async function saveCategories(client: ReturnType<typeof createClient>, tournamentId: string, rows: CategoryInput[]) {
  const {data,error}=await client.from("categories").select("division,age_min,age_max,weight_min,weight_limit,sort_order").eq("tournament_id",tournamentId);
  if(error)return error.message;
  const existing=new Set((data??[]).map(categoryKey));
  const nextOrder=(data??[]).reduce((max,row)=>Math.max(max,row.sort_order),-1)+1;
  const pending=rows.filter(row=>!existing.has(categoryKey(row)));
  if(!pending.length)return;
  const result=await client.from("categories").insert(pending.map((row,index)=>({...row,tournament_id:tournamentId,sort_order:nextOrder+index})));
  return result.error?.message;
}
