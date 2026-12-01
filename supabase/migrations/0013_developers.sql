-- Developers who may use the developer panel, managed from the panel itself (the DEV_ADMIN_EMAILS setting still works as the built-in list).
-- Service role only: row level security is on and there are no policies, so no school login can read or change it.
create table public.developers (
  email text primary key check (email = lower(email)),
  full_name text, added_by text, created_at timestamptz not null default now()
);
alter table public.developers enable row level security;
