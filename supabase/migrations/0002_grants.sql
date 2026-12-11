-- Inès — database setup, part 2: permissions for the signed-in owner.
-- Run once in Supabase: SQL Editor > New query > paste this whole file > Run.
-- Safe to run again.
--
-- Why this exists: Supabase does not automatically let signed-in users use tables you create by hand.
-- Without these lines the app is refused with "permission denied for table records".
-- Row-level security (part 1) still limits every read and write to the owner's own rows.

grant usage on schema public to authenticated;

-- Read, create and edit records. Deliberately NOT "delete": permanent deletion only happens through
-- purge_records() below, which refuses anything that is not already in the recycle bin.
grant select, insert, update on public.records to authenticated;
grant usage, select on sequence public.records_seq to authenticated;

-- Purging runs with the function owner's rights because plain delete is not granted, so it checks ownership itself.
create or replace function public.purge_records(p_ids uuid[]) returns int
language sql security definer set search_path = public as $$
  with d as (
    delete from public.records
     where id = any (p_ids) and deleted_at is not null and owner_id = auth.uid()
    returning 1)
  select count(*)::int from d;
$$;
revoke all on function public.purge_records(uuid[]) from public, anon;
grant execute on function public.purge_records(uuid[]) to authenticated;
