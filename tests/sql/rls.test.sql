\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.expect(label text, ok boolean) returns void language plpgsql as
$$ begin if not ok then raise exception 'FAILED: %', label; end if; raise notice 'ok - %', label; end $$;

-- Owner: first sign-up is accepted and claims the app.
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'owner@example.test');
select pg_temp.expect('first sign-up becomes the owner', (select email from public.app_owner) = 'owner@example.test');

-- Everyone else is refused by the database.
do $$ begin
  begin
    insert into auth.users (id, email) values ('22222222-2222-2222-2222-222222222222', 'intruder@example.test');
    raise exception 'FAILED: second sign-up was accepted';
  exception when others then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok - second sign-up refused (%)', sqlerrm;
  end;
end $$;

-- A second user could still exist (e.g. created by an admin): prove row-level security isolates them.
alter table auth.users disable trigger ines_claim_owner;
insert into auth.users (id, email) values ('22222222-2222-2222-2222-222222222222', 'other@example.test');
alter table auth.users enable trigger ines_claim_owner;

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

-- Create, then edit with the right revision.
select pg_temp.expect('create ok', (public.upsert_record('aaaaaaaa-0000-4000-8000-000000000001','note','{"text":"hello"}',1,0,null,null)->>'status') = 'ok');
select pg_temp.expect('edit with correct base rev ok', (public.upsert_record('aaaaaaaa-0000-4000-8000-000000000001','note','{"text":"hello 2"}',1,1,null,null)->>'status') = 'ok');
select pg_temp.expect('revision increments', (select rev from public.records where id='aaaaaaaa-0000-4000-8000-000000000001') = 2);

-- Stale edit -> conflict, and the stored data is untouched.
select pg_temp.expect('stale edit is a conflict', (public.upsert_record('aaaaaaaa-0000-4000-8000-000000000001','note','{"text":"stale"}',1,1,null,null)->>'status') = 'conflict');
select pg_temp.expect('conflict did not overwrite', (select data->>'text' from public.records where id='aaaaaaaa-0000-4000-8000-000000000001') = 'hello 2');

-- Purge only removes recycle-bin items.
select pg_temp.expect('purge ignores live records', public.purge_records(array['aaaaaaaa-0000-4000-8000-000000000001']::uuid[]) = 0);
select pg_temp.expect('soft delete ok', (public.upsert_record('aaaaaaaa-0000-4000-8000-000000000001','note','{"text":"hello 2"}',1,2,now(),null)->>'status') = 'ok');
select pg_temp.expect('purge removes deleted records', public.purge_records(array['aaaaaaaa-0000-4000-8000-000000000001']::uuid[]) = 1);

-- Isolation: the other user sees and can touch nothing.
select pg_temp.expect('second record ok', (public.upsert_record('bbbbbbbb-0000-4000-8000-000000000001','task','{"title":"mine"}',1,0,null,null)->>'status') = 'ok');
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect('other user sees no rows', (select count(*) from public.records) = 0);
do $$ declare n int; begin
  update public.records set data = '{}' where id = 'bbbbbbbb-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: other user updated my row'; end if;
  raise notice 'ok - other user cannot update my row';
  insert into public.records (id, type, data) values ('cccccccc-0000-4000-8000-000000000001', 'note', '{}');
  update public.records set owner_id = '11111111-1111-1111-1111-111111111111' where id = 'cccccccc-0000-4000-8000-000000000001';
exception when insufficient_privilege or check_violation then raise notice 'ok - cannot hand records to another owner';
end $$;
select pg_temp.expect('other user cannot purge my rows', public.purge_records(array['bbbbbbbb-0000-4000-8000-000000000001']::uuid[]) = 0);

-- The owner cannot delete rows directly (only purge recycle-bin items through purge_records).
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  begin
    delete from public.records where id = 'bbbbbbbb-0000-4000-8000-000000000001';
    raise exception 'FAILED: direct delete was allowed';
  exception when insufficient_privilege then raise notice 'ok - direct delete refused';
  end;
end $$;
select pg_temp.expect('purge refuses a live record', public.purge_records(array['bbbbbbbb-0000-4000-8000-000000000001']::uuid[]) = 0);

-- Anonymous (no login) gets nothing.
reset role;
set role anon;
do $$ begin
  begin
    perform count(*) from public.records;
    raise exception 'FAILED: anon could query records';
  exception when insufficient_privilege then raise notice 'ok - anonymous access denied';
  end;
end $$;
reset role;

-- The migration is safe to run twice.
\i supabase/migrations/0001_init.sql
\i supabase/migrations/0002_grants.sql
select pg_temp.expect('migration re-run keeps data', (select count(*) from public.records) = 1);
\echo ALL SQL CHECKS PASSED
