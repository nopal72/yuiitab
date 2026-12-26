-- YuiiTab M3 lanjutan: urutan pin (drag & drop) ikut tersinkron.
-- Jalankan di Supabase Dashboard -> SQL Editor -> New query -> Run.

alter table public.pins
  add column if not exists sort_order integer not null default 0;
