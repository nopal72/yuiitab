-- YuiiTab M3: tabel sinkronisasi lokal -> cloud.
-- Jalankan di Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Semua tabel dilindungi Row Level Security: pengguna hanya bisa
-- membaca/mengubah baris miliknya sendiri (auth.uid() = user_id).

create table if not exists public.todos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  done boolean not null default false,
  day date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.pins (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.calendar_events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_date date not null,
  title text not null,
  event_time text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists todos_user_id_idx on public.todos (user_id);
create index if not exists pins_user_id_idx on public.pins (user_id);
create index if not exists calendar_events_user_id_idx on public.calendar_events (user_id);

alter table public.todos enable row level security;
alter table public.pins enable row level security;
alter table public.calendar_events enable row level security;

drop policy if exists "todos_select_own" on public.todos;
drop policy if exists "todos_insert_own" on public.todos;
drop policy if exists "todos_update_own" on public.todos;
drop policy if exists "todos_delete_own" on public.todos;
create policy "todos_select_own" on public.todos for select to authenticated using ((select auth.uid()) = user_id);
create policy "todos_insert_own" on public.todos for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "todos_update_own" on public.todos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "todos_delete_own" on public.todos for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "pins_select_own" on public.pins;
drop policy if exists "pins_insert_own" on public.pins;
drop policy if exists "pins_update_own" on public.pins;
drop policy if exists "pins_delete_own" on public.pins;
create policy "pins_select_own" on public.pins for select to authenticated using ((select auth.uid()) = user_id);
create policy "pins_insert_own" on public.pins for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "pins_update_own" on public.pins for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "pins_delete_own" on public.pins for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "calendar_events_select_own" on public.calendar_events;
drop policy if exists "calendar_events_insert_own" on public.calendar_events;
drop policy if exists "calendar_events_update_own" on public.calendar_events;
drop policy if exists "calendar_events_delete_own" on public.calendar_events;
create policy "calendar_events_select_own" on public.calendar_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "calendar_events_insert_own" on public.calendar_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "calendar_events_update_own" on public.calendar_events for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "calendar_events_delete_own" on public.calendar_events for delete to authenticated using ((select auth.uid()) = user_id);
