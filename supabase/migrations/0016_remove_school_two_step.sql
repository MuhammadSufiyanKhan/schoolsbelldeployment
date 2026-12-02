-- Two-step sign-in for school logins (migrations 0014 and 0015) is removed. app.school_id() was already restored to its earlier definition
-- (active school only); this drops the pieces that are no longer used. The developer panel's own two-step sign-in is separate and stays.
drop function if exists public.my_access();
drop function if exists app.mfa_ok();
drop function if exists app.mfa_required();
alter table public.schools drop column if exists mfa_policy;
