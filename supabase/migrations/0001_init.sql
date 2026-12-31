-- ============================================================================
-- Step11kk Mood — начальная схема Supabase (Postgres + Auth + RLS)
-- Примените в Supabase Dashboard → SQL Editor (или `supabase db push`).
-- Клиент работает и без Supabase (local-first); облако включает синхронизацию
-- и Web Push-напоминания.
-- ============================================================================

-- ---------- Профиль пользователя (настройки, нужные серверу) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  reminder_time text not null default '23:00'
    check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  reminder_enabled boolean not null default false,
  timezone text not null default 'UTC',
  language text not null default 'ru' check (language in ('ru', 'en')),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_reminder_enabled_idx
  on public.profiles (reminder_enabled) where reminder_enabled = true;

-- ---------- Записи дневника (дата → оценка 1–10 + заметка) ----------
create table if not exists public.entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  score smallint not null check (score between 1 and 10),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, date)
);

-- ---------- Подписки на Web Push (VAPID) ----------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

-- ---------- Журнал отправленных напоминаний (защита от дублей) ----------
create table if not exists public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

-- ============================================================================
-- Триггеры
-- ============================================================================

-- Профиль создаётся автоматически при регистрации.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- updated_at для подписок обновляется на сервере.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists push_subscriptions_touch_updated_at on public.push_subscriptions;
create trigger push_subscriptions_touch_updated_at
  before update on public.push_subscriptions
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- RLS: каждый пользователь видит и меняет только свои данные
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_log enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = id);

-- entries
drop policy if exists "entries_select_own" on public.entries;
create policy "entries_select_own" on public.entries
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "entries_insert_own" on public.entries;
create policy "entries_insert_own" on public.entries
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "entries_update_own" on public.entries;
create policy "entries_update_own" on public.entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "entries_delete_own" on public.entries;
create policy "entries_delete_own" on public.entries
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- push_subscriptions
drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- push_log: пользователь может только читать свой журнал.
-- Запись и удаление выполняет Edge Function через service_role (обходит RLS).
drop policy if exists "push_log_select_own" on public.push_log;
create policy "push_log_select_own" on public.push_log
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- Права доступа
-- ============================================================================
revoke all on public.profiles from anon;
revoke all on public.entries from anon;
revoke all on public.push_subscriptions from anon;
revoke all on public.push_log from anon;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.entries to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select on public.push_log to authenticated;

grant all on public.profiles to service_role;
grant all on public.entries to service_role;
grant all on public.push_subscriptions to service_role;
grant all on public.push_log to service_role;
