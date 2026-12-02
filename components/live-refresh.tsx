"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLiveRefresh } from "@/lib/use-live-refresh";

const workingTables = "tournaments,registrations,participants,categories,category_participants,brackets,mats,matches,match_schedule,results,tournament_members";

export default function LiveRefresh({ tournamentId, tables = workingTables }: { tournamentId?: string; tables?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const isPublic = pathname.startsWith("/tournaments/");
  const fallbackMs = pathname.endsWith("/team") ? 15000 : isPublic
    ? (pathname.includes("/brackets") ? 15000 : 30000) : 0;
  useLiveRefresh(tournamentId, pathname.endsWith("/settings") ? "" : tables, () => {
    startTransition(() => router.refresh());
    window.dispatchEvent(new Event("tp-live-refresh"));
  }, pending, fallbackMs, isPublic ? 1000 : 300, isPublic);
  return null;
}
