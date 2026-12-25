-- Saved answers, one row each. Progress is worked out from these on the device.
-- Run this once in the Supabase SQL editor.
create table public.attempts (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id       text not null check (length(id) <= 120),
  data     jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 2048),
  saved_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index attempts_by_time on public.attempts (user_id, saved_at, id);

-- Row-level security: you can read and add your own rows, and nobody else's.
alter table public.attempts enable row level security;
create policy "read own" on public.attempts for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own"  on public.attempts for insert to authenticated with check ((select auth.uid()) = user_id);

-- The server fills in the owner and the time, so the app can't set either.
revoke all on public.attempts from anon, authenticated;
grant select on public.attempts to authenticated;
grant insert (id, data) on public.attempts to authenticated;
