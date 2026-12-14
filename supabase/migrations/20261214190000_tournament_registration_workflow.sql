alter table public.tournaments
  add column published_at timestamptz,
  add column category_selection_enabled boolean not null default false,
  add column division_descriptions jsonb not null default '{}',
  add column division_starts jsonb not null default '{}',
  drop constraint tournaments_divisions_check,
  add constraint tournaments_divisions_check check (array_position(divisions,null) is null and not ('' = any(divisions)));
alter table public.categories drop constraint categories_division_check;
alter table public.registrations drop constraint registrations_division_check;
alter table public.registrations add column requested_category_id uuid references public.categories(id) on delete set null;

update public.tournaments set published_at=created_at where is_public and status<>'draft';

create function private.set_tournament_publication()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.status='draft' then new.is_public:=false; end if;
  if new.is_public and new.status<>'draft' then
    if tg_op='INSERT' then new.published_at:=coalesce(new.published_at,now());
    else new.published_at:=coalesce(old.published_at,now()); end if;
  end if;
  return new;
end;
$$;
create trigger set_tournament_publication before insert or update on public.tournaments
for each row execute function private.set_tournament_publication();

create or replace function private.division_start(t public.tournaments,d text)
returns timestamptz language sql stable set search_path='' as $$
 select coalesce((t.division_starts->>d)::timestamptz,
   case d when 'gi' then t.gi_start_at when 'no_gi' then t.no_gi_start_at end,
   (t.date+t.schedule_start_time) at time zone 'Asia/Almaty');
$$;

create or replace function public.save_division_start(p_tournament_id uuid,p_division text,p_date date,p_time time)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_tournament_permission(p_tournament_id,'schedule') then raise exception 'Not authorized'; end if;
 if p_date is null or p_time is null then raise exception 'Date and time are required'; end if;
 update public.tournaments
 set division_starts=jsonb_set(division_starts,array[p_division],to_jsonb((p_date+p_time) at time zone 'Asia/Almaty'))
 where id=p_tournament_id and p_division=any(divisions);
 if not found then raise exception 'Invalid tournament division'; end if;
 if exists(select 1 from public.match_schedule ms join public.matches m on m.id=ms.match_id where m.tournament_id=p_tournament_id) then
   perform public.refresh_tournament_schedule_times(p_tournament_id);
 end if;
end;
$$;

create or replace function public.rename_tournament_division(p_tournament_id uuid,p_from text,p_to text)
returns void language plpgsql security definer set search_path='' as $$
declare event public.tournaments%rowtype;
begin
 if not private.has_tournament_permission(p_tournament_id,'settings') then raise exception 'Not authorized'; end if;
 select * into event from public.tournaments where id=p_tournament_id for update;
 if not (p_from=any(event.divisions)) or p_to is null or btrim(p_to)='' or p_to=any(event.divisions) or lower(p_to) in ('all','legacy') then
   raise exception 'Invalid tournament division';
 end if;
 update public.tournaments set divisions=array_append(divisions,p_to) where id=event.id;
 update public.registrations set division=p_to where tournament_id=event.id and division=p_from;
 update public.categories set division=p_to where tournament_id=event.id and division=p_from;
 update public.tournaments set
   divisions=array_replace(event.divisions,p_from,p_to),
   division_descriptions=(division_descriptions-p_from)||jsonb_build_object(p_to,division_descriptions->p_from),
   division_starts=(division_starts-p_from)||jsonb_build_object(p_to,
     coalesce((event.division_starts->>p_from)::timestamptz,
       case p_from when 'gi' then event.gi_start_at when 'no_gi' then event.no_gi_start_at end)),
   gi_start_at=case when p_from='gi' then null else gi_start_at end,
   no_gi_start_at=case when p_from='no_gi' then null else no_gi_start_at end
 where id=event.id;
end;
$$;
revoke all on function public.rename_tournament_division(uuid,text,text) from public,anon;
grant execute on function public.rename_tournament_division(uuid,text,text) to authenticated;

-- A single transaction submits a full team, or a single athlete with their category choices.
create function public.submit_registration_batch(p_tournament_id uuid,p_athletes jsonb)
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
 if not found then raise exception 'Registration is not open'; end if;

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
revoke all on function public.submit_registration_batch(uuid,jsonb) from public;
grant execute on function public.submit_registration_batch(uuid,jsonb) to anon,authenticated,service_role;

create function public.generate_and_publish_bracket(p_category_id uuid,p_without_unweighed boolean)
returns uuid language plpgsql set search_path='' as $$
declare bracket_id uuid;
begin
 bracket_id:=public.generate_checked_bracket(p_category_id,p_without_unweighed);
 perform public.publish_category_bracket(p_category_id);
 return bracket_id;
end;
$$;
create function public.refresh_and_publish_bracket(p_category_id uuid)
returns void language plpgsql set search_path='' as $$
begin
 perform public.refresh_unstarted_category_bracket(p_category_id);
 perform public.publish_category_bracket(p_category_id);
end;
$$;
revoke all on function public.generate_and_publish_bracket(uuid,boolean),public.refresh_and_publish_bracket(uuid) from public,anon;
grant execute on function public.generate_and_publish_bracket(uuid,boolean),public.refresh_and_publish_bracket(uuid) to authenticated;

create function public.save_tournament_divisions(p_tournament_id uuid,p_divisions text[],p_descriptions jsonb,p_renames jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare entry record;
begin
 if not private.has_tournament_permission(p_tournament_id,'settings') then raise exception 'Not authorized'; end if;
 if exists(select 1 from unnest(p_divisions) value where lower(value) in ('all','legacy') or btrim(value)<>value)
   or (select count(distinct lower(value)) from unnest(p_divisions) value)<>cardinality(p_divisions)
 then raise exception 'Invalid tournament division'; end if;
 perform 1 from public.tournaments where id=p_tournament_id for update;
 for entry in select key,value from jsonb_each_text(p_renames) loop
   perform public.rename_tournament_division(p_tournament_id,entry.key,entry.value);
 end loop;
 update public.tournaments set divisions=p_divisions,division_descriptions=p_descriptions
 where id=p_tournament_id;
end;
$$;
revoke all on function public.save_tournament_divisions(uuid,text[],jsonb,jsonb) from public,anon;
grant execute on function public.save_tournament_divisions(uuid,text[],jsonb,jsonb) to authenticated;

create function public.get_registration_categories(p_tournament_id uuid)
returns table(id uuid,division text,name text,age_min integer,age_max integer,weight_min numeric,weight_limit numeric,weight_allowance numeric)
language sql stable security definer set search_path='' as $$
 select c.id,c.division,c.name,c.age_min,c.age_max,c.weight_min,c.weight_limit,c.weight_allowance
 from public.categories c join public.tournaments t on t.id=c.tournament_id
 where t.id=p_tournament_id and t.is_public and t.status='registration_open' and not c.manual_assignment_only
 order by c.weight_limit nulls last,c.age_min,c.sort_order,c.id;
$$;
revoke all on function public.get_registration_categories(uuid) from public;
grant execute on function public.get_registration_categories(uuid) to anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_public_tournament_results_detailed(p_tournament_id uuid)
 RETURNS TABLE(category_id uuid, category_name text, place integer, athlete_name text, age integer, club text, coach text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.category_id,case c.division when 'gi' then 'Gi · ' || concat_ws(' · ',c.age_group_name,c.name) when 'no_gi' then 'No-Gi · ' || concat_ws(' · ',c.age_group_name,c.name) when '' then concat_ws(' · ',c.age_group_name,c.name) else concat_ws(' · ',c.division,c.age_group_name,c.name) end,r.place,trim(concat_ws(' ',p.last_name,p.first_name)),p.age,p.club,p.coach
  from public.results r
    join public.categories c on c.id=r.category_id
    join public.tournaments t on t.id=r.tournament_id and t.id=p_tournament_id
      and t.is_public and t.status<>'draft'
    join public.participants p on p.id=r.participant_id
  where c.tournament_id=t.id and not exists(select 1 from public.matches m where m.category_id=c.id and m.status not in ('completed','cancelled'))
  order by c.sort_order,c.id,r.place,4;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_tournament_registration(p_registration_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.registrations%rowtype; p public.participants%rowtype; assigned_category uuid;
begin
 perform 1 from public.tournaments t join public.registrations r0 on r0.tournament_id=t.id where r0.id=p_registration_id for update of t;
 select * into r from public.registrations where id=p_registration_id for update;
 if not found then raise exception 'Registration not found'; end if;
 if not private.has_tournament_permission(r.tournament_id,'participants') then raise exception 'Not authorized'; end if; perform set_config('app.tournament_rpc_guard', '1', true);
 select * into p from public.participants where id=r.participant_id;
 update public.registrations set payment_status='paid',status='confirmed',updated_at=now() where id=r.id;
 select c.id into assigned_category
 from public.category_participants cp join public.categories c on c.id=cp.category_id
 where cp.participant_id=r.participant_id and cp.is_active and c.tournament_id=r.tournament_id and c.division=r.division
 order by c.sort_order,c.id limit 1;
 if found then
  return jsonb_build_object('registration_id',r.id,'status','confirmed','payment_status','paid','category_id',assigned_category);
 end if;
 select id into assigned_category from public.categories where tournament_id=r.tournament_id and division=r.division and not manual_assignment_only and (age_min is null or p.age>=age_min) and (age_max is null or p.age<=age_max) and (weight_min is null or p.weight>=weight_min) and (weight_limit is null or p.weight<=weight_limit+coalesce(weight_allowance,0))
 order by (id is not distinct from r.requested_category_id) desc,weight_limit asc nulls last,age_min asc nulls last,sort_order asc,id limit 1;
 if assigned_category is not null then
   insert into public.category_participants(category_id,participant_id,is_active,weigh_in_status) values(assigned_category,p.id,true,'pending') on conflict(category_id,participant_id) do update set is_active=true,weigh_in_status='pending';
 end if;
 return jsonb_build_object('registration_id',r.id,'status','confirmed','payment_status','paid','category_id',assigned_category);
end; $function$;


create or replace function public.copy_division_categories(p_tournament_id uuid,p_from text,p_to text)
returns integer language plpgsql security definer set search_path='' as $$
declare copied integer;
begin
 if not private.has_tournament_permission(p_tournament_id,'categories') then raise exception 'Not authorized'; end if;
 if p_from=p_to then raise exception 'Invalid tournament division'; end if;
 perform 1 from public.tournaments where id=p_tournament_id and array[p_from,p_to]<@divisions for update;
 if not found then raise exception 'Invalid tournament division'; end if;
 insert into public.categories(tournament_id,division,name,age_min,age_max,weight_min,weight_limit,weight_allowance,sort_order,bracket_format,round_seconds,round_count,round_rest_seconds)
 select tournament_id,p_to,name,age_min,age_max,weight_min,weight_limit,weight_allowance,sort_order,bracket_format,round_seconds,round_count,round_rest_seconds
 from public.categories c
 where c.tournament_id=p_tournament_id and c.division=p_from
 and not exists(select 1 from public.categories target where target.tournament_id=c.tournament_id and target.division=p_to
   and target.age_min is not distinct from c.age_min and target.age_max is not distinct from c.age_max
   and target.weight_min is not distinct from c.weight_min and target.weight_limit is not distinct from c.weight_limit);
 get diagnostics copied=row_count;
 return copied;
end;
$$;
