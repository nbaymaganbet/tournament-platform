import type { createClient } from "@/lib/supabase/server";

export async function registrationClosesAt(
  client: Awaited<ReturnType<typeof createClient>>, tournamentId: string, status: string,
): Promise<string | null> {
  if (status!=="registration_open") return null;
  const {data,error}=await client.rpc("get_open_registration_deadline",{p_tournament_id:tournamentId});
  if (error) throw new Error("Could not load registration window");
  return typeof data==="string"?data:null;
}
