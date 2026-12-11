-- Regression test for the real-world bug: with only part 1 installed, a signed-in user is refused.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999999', 'probe@example.test');
set role authenticated;
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ begin
  begin
    perform count(*) from public.records;
    raise exception 'FAILED: table was usable without 0002_grants.sql, so this test no longer proves anything';
  exception when insufficient_privilege then raise notice 'ok - without 0002 the app is refused (the bug we hit)';
  end;
end $$;
reset role;
delete from auth.users where id = '99999999-9999-9999-9999-999999999999';
delete from public.app_owner;
