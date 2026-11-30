-- School self-registration. A school is 'active' (normal), 'pending' (registered itself, waiting for a developer to approve) or 'suspended'.
-- This is enforced by the database: while a school is not active, app.school_id() returns NULL, so every row level security rule that
-- compares a row's school with the caller's school stops matching and the school's people can read and change nothing.
alter table public.schools
  add column status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  add column contact text,
  add column source text not null default 'developer' check (source in ('developer', 'self'));

create or replace function app.school_id() returns uuid language sql stable security definer set search_path = public as
$$ select p.school_id from public.profiles p join public.schools s on s.id = p.school_id where p.id = auth.uid() and s.status = 'active' $$;

-- lets a signed-in person (whose school may not be active, so they cannot read the schools table) learn why they are blocked
create function public.my_school_status() returns text language sql stable security definer set search_path = public as
$$ select s.status from public.profiles p join public.schools s on s.id = p.school_id where p.id = auth.uid() $$;
revoke all on function public.my_school_status() from public, anon;
grant execute on function public.my_school_status() to authenticated;

drop function public.dev_create_school(text, text, text);
create function public.dev_create_school(p_name text, p_slug text, p_campus text, p_status text default 'active') returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid; cid uuid;
begin
  if p_slug !~ '^[a-z0-9-]{3,30}$' then raise exception 'The school code must be 3 to 30 characters: lower-case letters, digits and hyphens'; end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_campus), '') = '' then raise exception 'Give the school and the first campus a name'; end if;
  insert into public.schools(name, slug, status) values (trim(p_name), p_slug, p_status) returning id into sid;
  insert into public.campuses(school_id, name) values (sid, trim(p_campus)) returning id into cid;
  perform app.seed_permissions(sid);
  return jsonb_build_object('school_id', sid, 'campus_id', cid);
end $$;
revoke all on function public.dev_create_school(text, text, text, text) from public, anon, authenticated;
grant execute on function public.dev_create_school(text, text, text, text) to service_role;
