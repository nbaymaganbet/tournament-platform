export const tournamentTimeZone = "Asia/Almaty";

const localDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: tournamentTimeZone, year:"numeric", month:"2-digit", day:"2-digit",
  hour:"2-digit", minute:"2-digit", hourCycle:"h23",
});

export function tournamentLocalDateTime(instant: string | number) {
  const time = new Date(instant);
  if (!Number.isFinite(time.getTime())) return "";
  const parts = Object.fromEntries(localDateTime.formatToParts(time).map(part => [part.type,part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function tournamentLocalInstant(value: string) {
  if (!value) return null;
  const wallTime = Date.parse(value+"Z");
  const wallTimeInZone = Date.parse(tournamentLocalDateTime(wallTime)+"Z");
  return Number.isFinite(wallTimeInZone) ? new Date(wallTime - (wallTimeInZone-wallTime)).toISOString() : null;
}

export function tournamentDateRange(date: string | null, endDate: string | null, kk: boolean) {
  if (!date) return "";
  const parse = (day:string)=>new Date(day+"T00:00:00Z");
  const format=new Intl.DateTimeFormat(kk?"kk-KZ":"ru-RU",{timeZone:"UTC",dateStyle:"short"});
  if (!endDate || endDate === date) return format.format(parse(date));
  return format.formatRange(parse(date),parse(endDate));
}

export function validTournamentDates(date:string,endDate:string,multiDay:boolean) {
  return !multiDay || (!!date && !!endDate && endDate > date);
}

export function formatRegistrationDeadline(instant:string,kk:boolean) {
  return new Intl.DateTimeFormat(kk?"kk-KZ":"ru-RU",{
    timeZone:tournamentTimeZone,day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",
  }).format(new Date(instant));
}
