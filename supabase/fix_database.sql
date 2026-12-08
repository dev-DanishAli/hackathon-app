-- FinTrack Idempotent Database Repair & Schema Setup
-- Execute this file in Supabase Dashboard -> SQL Editor.
-- Safe to run multiple times; preserves all existing user data.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. SHARED TRIGGER HELPERS
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. TABLES (CREATE IF MISSING)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text,
  currency text not null default 'USD' check (char_length(currency) = 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  type text not null check (type in ('income', 'expense')),
  color text not null default '#15803d',
  icon text not null default 'wallet',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_user_name_type_unique unique (user_id, name, type),
  constraint categories_id_user_unique unique (id, user_id),
  constraint categories_id_user_type_unique unique (id, user_id, type)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null,
  type text not null check (type in ('income', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  description text not null check (char_length(trim(description)) between 1 and 200),
  notes text,
  transaction_date date not null,
  is_recurring boolean not null default false,
  next_recurring_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_category_ownership_fk
    foreign key (category_id, user_id, type)
    references public.categories (id, user_id, type)
    on delete restrict,
  constraint transactions_recurring_date_check
    check (is_recurring = false or next_recurring_date is not null)
);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null,
  month date not null check (month = date_trunc('month', month)::date),
  limit_amount numeric(12, 2) not null check (limit_amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_user_category_month_unique unique (user_id, category_id, month),
  constraint budgets_category_ownership_fk
    foreign key (category_id, user_id)
    references public.categories (id, user_id)
    on delete cascade
);

-- ============================================================================
-- 3. REPAIR MISSING COLUMNS / CONSTRAINTS ON PRE-EXISTING TABLES
-- ============================================================================
alter table public.profiles add column if not exists email text not null default '';
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists currency text not null default 'USD';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

alter table public.categories add column if not exists color text not null default '#15803d';
alter table public.categories add column if not exists icon text not null default 'wallet';
alter table public.categories add column if not exists created_at timestamptz not null default now();
alter table public.categories add column if not exists updated_at timestamptz not null default now();

alter table public.transactions add column if not exists notes text;
alter table public.transactions add column if not exists is_recurring boolean not null default false;
alter table public.transactions add column if not exists next_recurring_date date;
alter table public.transactions add column if not exists created_at timestamptz not null default now();
alter table public.transactions add column if not exists updated_at timestamptz not null default now();

alter table public.budgets add column if not exists created_at timestamptz not null default now();
alter table public.budgets add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'categories_user_name_type_unique'
  ) then
    alter table public.categories
      add constraint categories_user_name_type_unique unique (user_id, name, type);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'categories_id_user_unique'
  ) then
    alter table public.categories
      add constraint categories_id_user_unique unique (id, user_id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'categories_id_user_type_unique'
  ) then
    alter table public.categories
      add constraint categories_id_user_type_unique unique (id, user_id, type);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'transactions_category_ownership_fk'
  ) then
    alter table public.transactions
      add constraint transactions_category_ownership_fk
      foreign key (category_id, user_id, type)
      references public.categories (id, user_id, type)
      on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'transactions_recurring_date_check'
  ) then
    alter table public.transactions
      add constraint transactions_recurring_date_check
      check (is_recurring = false or next_recurring_date is not null);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'budgets_user_category_month_unique'
  ) then
    alter table public.budgets
      add constraint budgets_user_category_month_unique unique (user_id, category_id, month);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'budgets_category_ownership_fk'
  ) then
    alter table public.budgets
      add constraint budgets_category_ownership_fk
      foreign key (category_id, user_id)
      references public.categories (id, user_id)
      on delete cascade;
  end if;
end $$;

-- ============================================================================
-- 4. INDEXES
-- ============================================================================
create index if not exists idx_categories_user_type
  on public.categories (user_id, type);

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, transaction_date desc);

create index if not exists idx_transactions_user_category
  on public.transactions (user_id, category_id);

create index if not exists idx_transactions_user_recurring
  on public.transactions (user_id, next_recurring_date)
  where is_recurring = true;

create index if not exists idx_budgets_user_month
  on public.budgets (user_id, month desc);

-- ============================================================================
-- 5. TRIGGERS & PROFILE PROVISIONING
-- ============================================================================
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_budgets_updated_at on public.budgets;
create trigger trg_budgets_updated_at
  before update on public.budgets
  for each row
  execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Backfill profiles for any auth.users created before this script ran
insert into public.profiles (id, email, full_name)
select
  u.id,
  coalesce(u.email, ''),
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
from auth.users u
on conflict (id) do nothing;

-- ============================================================================
-- 6. SCHEMA GRANTS & ROW LEVEL SECURITY (RLS)
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete
  on table public.profiles, public.categories, public.transactions, public.budgets
  to authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

-- Profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- Categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own"
  on public.categories for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own"
  on public.categories for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own"
  on public.categories for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own"
  on public.categories for delete
  to authenticated
  using (auth.uid() = user_id);

-- Transactions
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own"
  on public.transactions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own"
  on public.transactions for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.categories c
      where c.id = category_id
        and c.user_id = auth.uid()
        and c.type = type
    )
  );

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own"
  on public.transactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.categories c
      where c.id = category_id
        and c.user_id = auth.uid()
        and c.type = type
    )
  );

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own"
  on public.transactions for delete
  to authenticated
  using (auth.uid() = user_id);

-- Budgets
drop policy if exists "budgets_select_own" on public.budgets;
create policy "budgets_select_own"
  on public.budgets for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "budgets_insert_own" on public.budgets;
create policy "budgets_insert_own"
  on public.budgets for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.categories c
      where c.id = category_id
        and c.user_id = auth.uid()
        and c.type = 'expense'
    )
  );

drop policy if exists "budgets_update_own" on public.budgets;
create policy "budgets_update_own"
  on public.budgets for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.categories c
      where c.id = category_id
        and c.user_id = auth.uid()
        and c.type = 'expense'
    )
  );

drop policy if exists "budgets_delete_own" on public.budgets;
create policy "budgets_delete_own"
  on public.budgets for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 7. REFRESH POSTGREST SCHEMA CACHE
-- ============================================================================
NOTIFY pgrst, 'reload schema';
