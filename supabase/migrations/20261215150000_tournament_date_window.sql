alter table public.tournaments
  add column end_date date,
  add constraint tournaments_date_window_check check (end_date is null or (date is not null and end_date>date));

create function private.registration_closes_at(event public.tournaments)
returns timestamptz language sql stable set search_path='' as $$
  select coalesce(event.registration_deadline, (coalesce(event.end_date,event.date)+1)::timestamp at time zone 'Asia/Almaty');
$$;

create function public.get_open_registration_deadline(p_tournament_id uuid)
returns timestamptz language sql stable security definer set search_path='' as $$
  select private.registration_closes_at(t)
  from public.tournaments t
  where t.id=p_tournament_id and t.is_public and t.status='registration_open'
    and statement_timestamp()<private.registration_closes_at(t);
$$;
revoke all on function public.get_open_registration_deadline(uuid) from public;
grant execute on function public.get_open_registration_deadline(uuid) to anon,authenticated;

-- Compare saved section dates with the proposed event date range when dates change.
create function private.guard_tournament_date_window()
returns trigger language plpgsql set search_path='' as $$
declare section_start timestamptz;
begin
 if new.date is null then return new; end if;
 if tg_op='UPDATE' and row(old.date,old.end_date) is not distinct from row(new.date,new.end_date) then return new; end if;
 for section_start in
   select coalesce((new.division_starts->>d)::timestamptz,
     case d when 'gi' then new.gi_start_at when 'no_gi' then new.no_gi_start_at end)
   from unnest(new.divisions) d
 loop
   if (section_start at time zone 'Asia/Almaty')::date not between new.date and coalesce(new.end_date,new.date) then
     raise exception 'Section dates must fall within tournament dates';
   end if;
 end loop;
 return new;
end;
$$;
create trigger guard_tournament_date_window before insert or update of date,end_date on public.tournaments
  for each row execute function private.guard_tournament_date_window();

CREATE OR REPLACE FUNCTION public.submit_tournament_registration(p_tournament_id uuid, p_first_name text, p_last_name text, p_age integer, p_weight numeric, p_experience text, p_phone text, p_city text, p_club text, p_coach text, p_divisions text[])
 RETURNS TABLE(registration_id uuid, application_number text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_organizer_id uuid;
  v_participant_id uuid;
  v_registration_id uuid;
  v_application_number text;
  available text[];
  closes_at timestamptz;
  selected text[];
  entry text;
begin
  select t.organizer_id,t.divisions,private.registration_closes_at(t)
    into v_organizer_id,available,closes_at
  from public.tournaments t
  where t.id = p_tournament_id
    and t.is_public = true
    and t.status = 'registration_open' for update;

  if v_organizer_id is null or closes_at is null or clock_timestamp()>=closes_at then
    raise exception 'Registration is not open';
  end if;

  selected := coalesce(p_divisions,array['']::text[]);
  if cardinality(available)=0 then
    if array_position(selected,null) is not null or selected <> array['']::text[] then raise exception 'Invalid tournament division'; end if;
  elsif cardinality(selected)=0 or array_position(selected,null) is not null or not (selected <@ available) then
    raise exception 'Select a tournament division';
  end if;

  insert into public.participants(
    organizer_id, first_name, last_name, age, weight, experience,
    phone, city, club, coach
  )
  values(
    v_organizer_id,
    trim(p_first_name),
    trim(p_last_name),
    p_age,
    p_weight,
    nullif(trim(p_experience), ''),
    trim(p_phone),
    nullif(trim(p_city), ''),
    nullif(trim(p_club), ''),
    nullif(trim(p_coach), '')
  )
  returning id into v_participant_id;

  for entry in select distinct unnest(selected) loop
  insert into public.registrations(
    tournament_id,
    participant_id,
    status,
    payment_status,
    division
  )
  values(
    p_tournament_id,
    v_participant_id,
    'pending_confirmation',
    'unpaid',
    entry
  )
  returning registrations.id, registrations.application_number
    into v_registration_id, v_application_number;

  return query select v_registration_id, v_application_number;
  end loop;
end;
$function$;

create or replace function public.submit_registration_batch(p_tournament_id uuid,p_athletes jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
 event public.tournaments%rowtype;
 athlete jsonb;
 registration_id uuid;
 entry public.registrations%rowtype;
 chosen uuid;
 born_age integer;
 declared_weight numeric;
 sections text[];
 total integer:=0;
begin
 if jsonb_typeof(p_athletes) is distinct from 'array' then raise exception 'Invalid registrations'; end if;
 if jsonb_array_length(p_athletes)=0 then raise exception 'Invalid registrations'; end if;
 select * into event from public.tournaments
 where id=p_tournament_id and is_public and status='registration_open' for update;
 if not found or private.registration_closes_at(event) is null or clock_timestamp()>=private.registration_closes_at(event) then
   raise exception 'Registration is not open';
 end if;

 for athlete in select value from jsonb_array_elements(p_athletes) loop
   born_age:=(athlete->>'p_age')::integer;
   declared_weight:=(athlete->>'p_weight')::numeric;
   if coalesce(btrim(athlete->>'p_first_name'),'')='' or coalesce(btrim(athlete->>'p_last_name'),'')=''
     or born_age is null or born_age<=0 or declared_weight is null or declared_weight<=0 or declared_weight::text in ('NaN','Infinity','-Infinity') then
     raise exception 'Invalid athlete details';
   end if;
   sections:=case when jsonb_typeof(athlete->'p_divisions')='array'
     then array(select jsonb_array_elements_text(athlete->'p_divisions')) else null end;
   for registration_id in
     select created.registration_id
     from public.submit_tournament_registration(p_tournament_id,athlete->>'p_first_name',athlete->>'p_last_name',
       born_age,declared_weight,athlete->>'p_experience',athlete->>'p_phone',athlete->>'p_city',athlete->>'p_club',
       athlete->>'p_coach',sections) created
   loop
     select * into strict entry from public.registrations r where r.id=registration_id;
     chosen:=nullif((athlete->'categories')->>entry.division,'')::uuid;
     if chosen is not null then
       if not event.category_selection_enabled or not exists(
         select 1 from public.categories c where c.id=chosen and c.tournament_id=event.id
           and c.division=entry.division and not c.manual_assignment_only
           and (c.age_min is null or born_age>=c.age_min) and (c.age_max is null or born_age<=c.age_max)
           and (c.weight_min is null or declared_weight>=c.weight_min)
           and (c.weight_limit is null or declared_weight<=c.weight_limit+coalesce(c.weight_allowance,0))
       ) then raise exception 'Invalid registration category'; end if;
       update public.registrations r set requested_category_id=chosen where r.id=registration_id;
     end if;
     total:=total+1;
   end loop;
 end loop;
 return total;
end;
$$;

create or replace function public.get_registration_categories(p_tournament_id uuid)
returns table(id uuid,division text,name text,age_min integer,age_max integer,weight_min numeric,weight_limit numeric,weight_allowance numeric)
language sql stable security definer set search_path='' as $$
 select c.id,c.division,c.name,c.age_min,c.age_max,c.weight_min,c.weight_limit,c.weight_allowance
 from public.categories c join public.tournaments t on t.id=c.tournament_id
 where t.id=p_tournament_id and t.is_public and t.status='registration_open' and statement_timestamp()<private.registration_closes_at(t) and not c.manual_assignment_only
 order by c.weight_limit nulls last,c.age_min,c.sort_order,c.id;
$$;

create or replace function public.save_division_start(p_tournament_id uuid,p_division text,p_date date,p_time time)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_tournament_permission(p_tournament_id,'schedule') then raise exception 'Not authorized'; end if;
 if p_date is null or p_time is null then raise exception 'Date and time are required'; end if;
 update public.tournaments
 set division_starts=jsonb_set(division_starts,array[p_division],to_jsonb((p_date+p_time) at time zone 'Asia/Almaty'))
 where id=p_tournament_id and p_division=any(divisions)
   and (date is null or p_date between date and coalesce(end_date,date));
 if not found then raise exception 'Section dates must fall within tournament dates'; end if;
 if exists(select 1 from public.match_schedule ms join public.matches m on m.id=ms.match_id where m.tournament_id=p_tournament_id) then
   perform public.refresh_tournament_schedule_times(p_tournament_id);
 end if;
end;
$$;


-- Reuse existing projection logic after changing the overall start day.
create function private.refresh_schedule_after_date_change()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.date is not null and new.status<>'completed'
   and (private.has_tournament_permission(new.id,'schedule') or private.has_tournament_permission(new.id,'running'))
   and exists(select 1 from public.matches m join public.match_schedule ms on ms.match_id=m.id
     where m.tournament_id=new.id and m.status in ('scheduled','ready'))
 then
   perform public.refresh_tournament_schedule_times(new.id);
 end if;
 return new;
end;
$$;
create trigger refresh_schedule_after_date_change after update of date on public.tournaments
for each row when (old.date is distinct from new.date)
execute function private.refresh_schedule_after_date_change();
