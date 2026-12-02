import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import type { EventData } from "@/lib/event-brackets";

const pending = new Map<string, Promise<EventData | null>>();

async function fetchPublicEvent(id: string): Promise<EventData | null> {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.rpc("get_public_event_data", { p_tournament_id: id });
  if (error) throw new Error("Could not load public event data");
  return data as EventData | null;
}

// Coalesce simultaneous cache misses in a single server instance.
function loadPublicEvent(id: string): Promise<EventData | null> {
  const existing = pending.get(id);
  if (existing) return existing;
  const request = fetchPublicEvent(id).finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}

// Only the anonymous, public RPC result is shared across visitors.
export const getPublicEventData = unstable_cache(loadPublicEvent, ["public-event-data-v1"], { revalidate: 5 });
