-- Run once in the Supabase SQL Editor, then add the authorized Google email addresses.
create schema if not exists private;

create table if not exists private.itinerary_days (
  day_number integer primary key check (day_number between 1 and 6),
  revision integer not null default 1,
  content jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists private.itinerary_editors (
  email text primary key check (email = lower(btrim(email)))
);
revoke all on schema private from public, anon, authenticated;
revoke all on private.itinerary_days, private.itinerary_editors from public, anon, authenticated;

create or replace function public.read_itinerary()
returns table (day_number integer, revision integer, content jsonb, updated_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d.day_number, d.revision, d.content, d.updated_at
  from private.itinerary_days as d order by d.day_number;
$$;

create or replace function public.can_edit_itinerary()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.itinerary_editors as e
    where e.email = lower(auth.jwt()->>'email')
      and (auth.jwt()->'app_metadata'->'providers') ? 'google'
  );
$$;

create or replace function public.save_itinerary_day(
  p_day integer, p_revision integer, p_content jsonb
)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  saved_revision integer;
begin
  if not public.can_edit_itinerary() then
    raise exception using errcode = '42501', message = 'EDITOR_NOT_ALLOWED';
  end if;

  if p_day is null or p_day not between 1 and 6 or p_revision is null or p_revision < 0
     or p_content is null or octet_length(p_content::text) > 24000
     or jsonb_typeof(p_content) <> 'object'
     or jsonb_typeof(p_content->'destination') is distinct from 'string'
     or length(btrim(p_content->>'destination')) not between 1 and 120
     or jsonb_typeof(p_content->'summary') is distinct from 'string'
     or jsonb_typeof(p_content->'notes') is distinct from 'string'
     or jsonb_typeof(p_content->'reservation') is distinct from 'string'
     or jsonb_typeof(p_content->'stops') is distinct from 'array' then
    raise exception using errcode = '22023', message = 'INVALID_ITINERARY_DAY';
  end if;

  if jsonb_array_length(p_content->'stops') > 40 or exists (
    select 1 from jsonb_array_elements(p_content->'stops') as stop(value)
    where jsonb_typeof(stop.value) is distinct from 'object'
       or jsonb_typeof(stop.value->'title') is distinct from 'string'
       or length(btrim(stop.value->>'title')) not between 1 and 120
       or jsonb_typeof(stop.value->'time') is distinct from 'string'
       or jsonb_typeof(stop.value->'note') is distinct from 'string'
       or jsonb_typeof(stop.value->'place') is distinct from 'string'
  ) then
    raise exception using errcode = '22023', message = 'INVALID_ITINERARY_DAY';
  end if;

  if p_revision = 0 then
    insert into private.itinerary_days (day_number, content)
      values (p_day, p_content) on conflict (day_number) do nothing
      returning revision into saved_revision;
  else
    update private.itinerary_days as d
      set content = p_content, revision = d.revision + 1, updated_at = now()
      where d.day_number = p_day and d.revision = p_revision
      returning d.revision into saved_revision;
  end if;

  if saved_revision is null then
    raise exception using errcode = '40001', message = 'ITINERARY_CONFLICT';
  end if;
  return saved_revision;
end;
$$;

revoke all on function public.read_itinerary() from public;
revoke all on function public.can_edit_itinerary() from public;
revoke all on function public.save_itinerary_day(integer, integer, jsonb) from public;
grant execute on function public.read_itinerary() to anon, authenticated;
grant execute on function public.can_edit_itinerary() to authenticated;
grant execute on function public.save_itinerary_day(integer, integer, jsonb) to authenticated;
