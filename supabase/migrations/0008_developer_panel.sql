-- Developer panel support. Only the service role (the panel's server code) can use any of this: RLS is on, there are no policies, and
-- execute on the function is revoked from everyone else.

create table public.dev_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_email text not null, action text not null, target text, detail jsonb
);
alter table public.dev_audit enable row level security;           -- no policies: invisible to every school login
create trigger dev_audit_no_change before update or delete on public.dev_audit for each row execute function app.no_change();

-- Runs SQL for the developer console. Read-only unless allow_write is true.
create function public.dev_sql(q text, allow_write boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; n bigint;
begin
  perform set_config('statement_timeout', '20s', true);
  if not allow_write then
    perform set_config('transaction_read_only', 'on', true);
    execute 'select coalesce(jsonb_agg(dev_q_), ''[]''::jsonb) from (' || regexp_replace(q, ';\s*$', '') || ') dev_q_' into r;
    return jsonb_build_object('rows', r);
  end if;
  execute q;
  get diagnostics n = row_count;
  return jsonb_build_object('rows_affected', n);
end $$;
revoke all on function public.dev_sql(text, boolean) from public, anon, authenticated;
grant execute on function public.dev_sql(text, boolean) to service_role;
