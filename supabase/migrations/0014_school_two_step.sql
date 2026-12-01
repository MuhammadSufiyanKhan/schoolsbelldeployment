-- Two-step sign-in (authenticator app) for school logins, enforced in the DATABASE as well as in the screens.
-- Each school has a policy: 'off', 'office' (principal, head office, campus admin, accountant, HR must use it) or 'staff' (every staff login must).
-- Anyone who has set up an authenticator app is always asked for the code, whatever the policy.
alter table public.schools add column mfa_policy text not null default 'office' check (mfa_policy in ('off', 'office', 'staff'));

-- does this person's role require two-step under their school's policy?
create function app.mfa_required() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case s.mfa_policy when 'off' then false
                                          when 'staff' then p.role not in ('parent', 'student')
                                          else p.role in ('super_admin', 'head_office', 'campus_admin', 'accountant', 'hr') end
                   from public.profiles p join public.schools s on s.id = p.school_id where p.id = auth.uid()), false)
$$;

-- Is this request allowed to touch school data? Yes when the sign-in passed the second step (aal2), or when the person neither
-- has an authenticator nor is required to have one. The answer is remembered for the rest of the request, so it costs one lookup.
create function app.mfa_ok() returns boolean language plpgsql stable security definer set search_path = public as $$
declare c text := current_setting('app.mfa_ok_cache', true); r boolean;
begin
  if c = 't' then return true; elsif c = 'f' then return false; end if;
  r := coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
       or not (app.mfa_required() or exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
  perform set_config('app.mfa_ok_cache', case when r then 't' else 'f' end, true);
  return r;
end $$;

-- lets a signed-in person who is currently blocked learn why (the screens use it to send them to the right page)
create function public.my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', (select s.status from public.profiles p join public.schools s on s.id = p.school_id where p.id = auth.uid()),
    'aal', coalesce(auth.jwt() ->> 'aal', ''),
    'has_factor', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
    'required', app.mfa_required())
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;
