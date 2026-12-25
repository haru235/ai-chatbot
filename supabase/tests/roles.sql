-- For testing migrations on plain Postgres: the roles every Supabase project
-- already has, which the migrations grant to and revoke from.
do $$
declare
  name text;
begin
  foreach name in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = name) then
      execute format('create role %I', name);
    end if;
  end loop;
end
$$;
