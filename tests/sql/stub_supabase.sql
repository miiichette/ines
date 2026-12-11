-- A minimal stand-in for the parts of Supabase our migration touches, so the REAL migration can be tested locally.
create schema if not exists auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;
grant usage on schema public, auth to authenticated, anon;
-- Deliberately NO default grants on new tables: a hand-made table in a real Supabase project is not usable by
-- signed-in users until it is granted explicitly (this is what 0002_grants.sql does).
