import { formatRegistrationDeadline } from "@/lib/tournament-dates";
import { registrationClosesAt } from "@/lib/registration-window";
import { uiText } from "@/lib/ui-text";
import { getLocale } from "@/lib/i18n-server";
import Link from "@/components/pending-link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { availableDivisions } from "@/lib/tournament-divisions";
import RegistrationMode from "./registration-mode";

export default async function RegisterPage({ params }: { params: Promise<{ id: string }> }) {
 const locale = await getLocale();const L = (text: string) => uiText(locale, text);

  const { id } = await params;
  const supabase = await createClient();
  const { data: tournament } = await supabase
    .from("tournaments")
    .select("id,name,status,is_public,divisions,category_selection_enabled")
    .eq("id", id)
    .eq("is_public", true)
    .eq("status", "registration_open")
    .single();
  if (!tournament) notFound();
  const closesAt=await registrationClosesAt(supabase,id,tournament.status);
  if (!closesAt) notFound();
  const {data:categories,error}=await supabase.rpc("get_registration_categories",{p_tournament_id:id});
  if(error)throw new Error("Could not load registration categories");

  return (
    <main className="container form-page">
      <div className="page-topline"><Link className="back-link" href={`/tournaments/${id}`}>← {tournament.name}</Link></div>
      <div className="form-card">
        <div className="eyebrow">{L("Регистрация участника")}</div>
        <h1>{L("Заявка на участие")}</h1>
        <p className="muted">{L("После подтверждения заявки организатором вы появитесь в списке участников.")}</p>
        <p className="muted">{locale==="kk"?"Өтінім қабылдау мерзімі":"Приём заявок до"} {formatRegistrationDeadline(closesAt,locale==="kk")}</p>
        <RegistrationMode tournamentId={id} divisions={availableDivisions(tournament.divisions)} categories={categories??[]} enabled={tournament.category_selection_enabled} />
      </div>
    </main>
  );
}

