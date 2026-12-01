-- Turns the two-step rule on in the database: a sign-in that has not passed the second step (aal2) can read and change NOTHING in a school
-- if the person has an authenticator app or their school's policy requires one. (To undo in an emergency: re-create this function without "and app.mfa_ok()".)
create or replace function app.school_id() returns uuid language sql stable security definer set search_path = public as
$$ select p.school_id from public.profiles p join public.schools s on s.id = p.school_id where p.id = auth.uid() and s.status = 'active' and app.mfa_ok() $$;
