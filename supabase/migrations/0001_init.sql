-- Inès — database setup, version 1.
-- Run once in Supabase: SQL Editor > New query > paste this whole file > Run.
-- Safe to run again: every statement is "if not exists" / "or replace".

-- ---------------------------------------------------------------------------
-- 1. One owner only. The first Google account that signs in becomes the owner;
--    every later sign-up is refused by the database itself.
-- ---------------------------------------------------------------------------
create table if not exists public.app_owner (
  id         int primary key default 1 check (id = 1),
  user_id    uuid not null,
  email      text not null,
  claimed_at timestamptz not null default now()
);
alter table public.app_owner enable row level security;
-- No policies: nobody can read or write this table through the API. Only the trigger below touches it.

create or replace function public.claim_or_reject_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.app_owner) then
    raise exception 'Sign-ups are closed: this app belongs to one person.';
  end if;
  insert into public.app_owner (user_id, email) values (new.id, new.email);
  return new;
end $$;

drop trigger if exists ines_claim_owner on auth.users;
create trigger ines_claim_owner before insert on auth.users
  for each row execute function public.claim_or_reject_signup();

-- ---------------------------------------------------------------------------
-- 2. The records table: every kind of data (tasks, notes, links, preferences...)
-- ---------------------------------------------------------------------------
create sequence if not exists public.records_seq;

create table if not exists public.records (
  id         uuid primary key,
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type       text not null check (char_length(type) between 1 and 64),
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) < 1048576),
  schema     int  not null default 1,
  rev        int  not null default 1,
  seq        bigint not null default nextval('public.records_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists records_owner_seq  on public.records (owner_id, seq);
create index if not exists records_owner_type on public.records (owner_id, type) where deleted_at is null;

alter table public.records enable row level security;
drop policy if exists records_owner_all on public.records;
create policy records_owner_all on public.records
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. Saving with protection against "edited on two devices"
-- ---------------------------------------------------------------------------
create or replace function public.upsert_record(
  p_id uuid, p_type text, p_data jsonb, p_schema int,
  p_base_rev int, p_deleted_at timestamptz, p_created_at timestamptz
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  cur public.records;
  res public.records;
begin
  select * into cur from public.records where id = p_id;   -- row-level security limits this to the owner
  if not found then
    insert into public.records (id, type, data, schema, rev, deleted_at, created_at)
    values (p_id, p_type, coalesce(p_data, '{}'::jsonb), p_schema, 1, p_deleted_at, coalesce(p_created_at, now()))
    returning * into res;
    return jsonb_build_object('status', 'ok', 'record', to_jsonb(res));
  end if;

  if cur.rev <> p_base_rev then
    return jsonb_build_object('status', 'conflict', 'record', to_jsonb(cur));
  end if;

  update public.records
     set type = p_type, data = coalesce(p_data, '{}'::jsonb), schema = p_schema,
         rev = cur.rev + 1, seq = nextval('public.records_seq'), updated_at = now(),
         deleted_at = p_deleted_at
   where id = p_id
  returning * into res;
  return jsonb_build_object('status', 'ok', 'record', to_jsonb(res));
end $$;

-- Permanent deletion is only possible for records already in the recycle bin.
create or replace function public.purge_records(p_ids uuid[]) returns int
language sql security invoker set search_path = public as $$
  with d as (delete from public.records where id = any (p_ids) and deleted_at is not null returning 1)
  select count(*)::int from d;
$$;

revoke all on function public.upsert_record(uuid, text, jsonb, int, int, timestamptz, timestamptz) from public, anon;
revoke all on function public.purge_records(uuid[]) from public, anon;
grant execute on function public.upsert_record(uuid, text, jsonb, int, int, timestamptz, timestamptz) to authenticated;
grant execute on function public.purge_records(uuid[]) to authenticated;
