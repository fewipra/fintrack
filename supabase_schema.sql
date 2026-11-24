-- HISTORICAL ONLY. Do not apply this file to the current FinTrack project.
-- Use supabase/migrations/202611090001_fintrack.sql on a new project instead.
-- FinTrack V1 schema baseline for Supabase PostgreSQL.
-- Review DATABASE_DESIGN.md before applying to production.
-- Transaction posting RPCs and full cross-table validation are intentionally separate work.

create extension if not exists pgcrypto;

create type public.account_type as enum ('asset', 'liability');
create type public.category_type as enum ('expense', 'income', 'investment');
create type public.transaction_type as enum ('income', 'expense', 'transfer', 'investment');
create type public.debt_type as enum ('credit_card', 'paylater', 'personal_loan', 'installment', 'personal_debt');
create type public.investment_activity_type as enum ('buy', 'sell', 'redemption');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  account_type public.account_type not null default 'asset',
  account_subtype text not null default 'bank',
  opening_balance numeric(18,2) not null default 0 check (opening_balance >= 0),
  currency char(3) not null default 'IDR',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

-- user_id NULL is reserved for shared system categories.
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  category_type public.category_type not null,
  icon text,
  color text,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((is_default and user_id is null) or (not is_default and user_id is not null))
);

create unique index categories_user_type_name_uq
  on public.categories (user_id, category_type, lower(name))
  where user_id is not null;
create unique index categories_default_type_name_uq
  on public.categories (category_type, lower(name))
  where user_id is null and is_default;

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  liability_account_id uuid not null unique,
  debt_type public.debt_type not null,
  provider_name text,
  due_date date,
  monthly_payment numeric(18,2) check (monthly_payment is null or monthly_payment >= 0),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (liability_account_id, user_id)
    references public.accounts(id, user_id) on delete restrict
);

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_type public.transaction_type not null,
  amount numeric(18,2) not null check (amount > 0),
  category_id uuid references public.categories(id) on delete restrict,
  debt_id uuid references public.debts(id) on delete restrict,
  transaction_date date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.transaction_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_id uuid not null,
  account_id uuid not null,
  signed_amount numeric(18,2) not null check (signed_amount <> 0),
  created_at timestamptz not null default now(),
  foreign key (transaction_id, user_id)
    references public.financial_transactions(id, user_id) on delete cascade,
  foreign key (account_id, user_id)
    references public.accounts(id, user_id) on delete restrict
);

create index transaction_entries_account_idx on public.transaction_entries(account_id);
create index transaction_entries_transaction_idx on public.transaction_entries(transaction_id);
create index financial_transactions_user_date_idx
  on public.financial_transactions(user_id, transaction_date desc);
create index financial_transactions_user_type_idx
  on public.financial_transactions(user_id, transaction_type);

create table public.budget_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_start date not null,
  cycle_end date not null,
  created_at timestamptz not null default now(),
  check (cycle_end >= cycle_start),
  unique (user_id, cycle_start),
  unique (id, user_id)
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_id uuid not null,
  category_id uuid not null references public.categories(id) on delete restrict,
  allocated_amount numeric(18,2) not null check (allocated_amount >= 0),
  created_at timestamptz not null default now(),
  foreign key (cycle_id, user_id)
    references public.budget_cycles(id, user_id) on delete cascade,
  unique (cycle_id, category_id),
  unique (id, user_id)
);

create table public.budget_reallocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  from_budget_id uuid not null,
  to_budget_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  reallocated_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  check (from_budget_id <> to_budget_id),
  foreign key (from_budget_id, user_id)
    references public.budgets(id, user_id) on delete restrict,
  foreign key (to_budget_id, user_id)
    references public.budgets(id, user_id) on delete restrict
);

create table public.investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  investment_type text not null,
  institution text,
  note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.investment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  investment_id uuid not null,
  transaction_id uuid not null,
  activity_type public.investment_activity_type not null,
  amount numeric(18,2) not null check (amount > 0),
  activity_date date not null default current_date,
  units numeric(24,8), -- reserved for later use; optional in V1
  unit_price numeric(24,8), -- reserved for later use; optional in V1
  note text,
  foreign key (investment_id, user_id)
    references public.investments(id, user_id) on delete restrict,
  foreign key (transaction_id, user_id)
    references public.financial_transactions(id, user_id) on delete cascade,
  unique (transaction_id)
);

-- Balance view: positive signed movements increase the account's displayed balance.
create view public.account_balances
with (security_invoker = true) as
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.account_type,
  a.account_subtype,
  a.currency,
  a.is_active,
  a.opening_balance,
  coalesce(sum(te.signed_amount), 0)::numeric(18,2) as movement_total,
  (a.opening_balance + coalesce(sum(te.signed_amount), 0))::numeric(18,2) as current_balance
from public.accounts a
left join public.transaction_entries te on te.account_id = a.id
 group by a.id;

-- Enable RLS.
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.debts enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.transaction_entries enable row level security;
alter table public.budget_cycles enable row level security;
alter table public.budgets enable row level security;
alter table public.budget_reallocations enable row level security;
alter table public.investments enable row level security;
alter table public.investment_transactions enable row level security;

create policy "profile owner access" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());
create policy "account owner access" on public.accounts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "category read own and defaults" on public.categories
  for select using (user_id = auth.uid() or (user_id is null and is_default));
create policy "category owner insert" on public.categories
  for insert with check (user_id = auth.uid() and not is_default);
create policy "category owner update" on public.categories
  for update using (user_id = auth.uid() and not is_default)
  with check (user_id = auth.uid() and not is_default);
create policy "category owner delete" on public.categories
  for delete using (user_id = auth.uid() and not is_default);
create policy "debt owner access" on public.debts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "transaction owner access" on public.financial_transactions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "entry owner access" on public.transaction_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "budget cycle owner access" on public.budget_cycles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "budget owner access" on public.budgets
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reallocation owner access" on public.budget_reallocations
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "investment owner access" on public.investments
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "investment transaction owner access" on public.investment_transactions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Helpful default: create a profile row when a Supabase Auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- IMPORTANT:
-- 1) Validate that category_id belongs to the user or is a default category.
-- 2) Validate debt_id belongs to the user.
-- 3) Validate transaction posting patterns and budget category ownership in an RPC.
-- 4) Insert transaction header + entries atomically through that RPC.
-- 5) Add a hardened production review of RLS policies before launch.
