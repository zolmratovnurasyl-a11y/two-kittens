-- Два котёнка: схема Supabase. Выполнить целиком в SQL Editor.

create table if not exists public.members (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null unique check (role in ('a','b')),
  name text not null
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('pet','heart','note','hug','photo','milestone')),
  event_key text unique,                       -- защита от повторного начисления событий
  role text not null check (role in ('a','b')),
  target text,
  body text check (char_length(body) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists events_kind_idx on public.events (kind, id desc);

alter table public.members enable row level security;
alter table public.events  enable row level security;

create or replace function public.is_member() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.members where user_id = auth.uid())
$$;

drop policy if exists "members: read" on public.members;
create policy "members: read" on public.members for select using (public.is_member());

drop policy if exists "events: read" on public.events;
create policy "events: read" on public.events for select using (public.is_member());

-- вставлять можно только от своего имени; update/delete нет, поэтому история неизменна
drop policy if exists "events: insert own" on public.events;
create policy "events: insert own" on public.events for insert
  with check (public.is_member() and role = (select m.role from public.members m where m.user_id = auth.uid()));

-- realtime
alter publication supabase_realtime add table public.events;

-- хранилище фотографий
insert into storage.buckets (id, name, public) values ('gallery', 'gallery', true)
on conflict (id) do nothing;

drop policy if exists "gallery: upload" on storage.objects;
create policy "gallery: upload" on storage.objects for insert
  with check (bucket_id = 'gallery' and public.is_member());

-- ПОСЛЕ создания двух пользователей в Authentication → Users:
-- замените email и имена, затем выполните
-- insert into public.members (user_id, role, name)
--   select id, 'a', 'Моё имя' from auth.users where email = 'my@email.com';
-- insert into public.members (user_id, role, name)
--   select id, 'b', 'Имя подруги' from auth.users where email = 'her@email.com';
