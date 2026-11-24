-- FinTrack: apply to a NEW Supabase project, not on top of the legacy baseline.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- The Auth session creation time is server-controlled and survives token refresh.
create function private.session_valid() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif(auth.jwt()->>'session_id', '')::uuid
      and s.user_id = auth.uid()
      and s.created_at > now() - interval '30 days'
  );
$$;
create function private.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.session_valid() then
    raise exception 'Your session has expired. Please sign in again.' using errcode = '28000';
  end if;
  return auth.uid();
end;
$$;
create function public.get_session_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'valid', private.session_valid(),
    'expiresAt', (select s.created_at + interval '30 days' from auth.sessions s
      where s.id = nullif(auth.jwt()->>'session_id','')::uuid and s.user_id = auth.uid())
  );
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  seeded_at timestamptz,
  onboarding_step integer not null default 1 check (onboarding_step between 1 and 4),
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  account_type text not null check (account_type in ('asset','liability')),
  account_subtype text not null,
  role text,
  sort_order integer not null default 1000,
  opening_balance numeric(18,0) not null default 0,
  icon text not null,
  color text not null,
  created_at timestamptz not null default now(),
  unique(id,user_id),
  unique(user_id,role)
);
create table public.finance_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cycle_mode text not null default 'calendar_month' check (cycle_mode in ('calendar_month','pay_cycle')),
  payday integer check (payday between 1 and 28),
  time_zone text not null default 'UTC',
  is_configured boolean not null default false
);
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  category_type text not null check (category_type in ('income','expense','investment')),
  icon text not null,
  color text not null,
  is_default boolean not null default false,
  is_archived boolean not null default false,
  sort_order integer not null default 1000,
  default_account_id uuid,
  default_funding_account_id uuid,
  default_investment_account_id uuid,
  created_at timestamptz not null default now(),
  unique(id,user_id),
  foreign key (default_account_id,user_id) references public.accounts(id,user_id),
  foreign key (default_funding_account_id,user_id) references public.accounts(id,user_id),
  foreign key (default_investment_account_id,user_id) references public.accounts(id,user_id)
);
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null unique,
  provider_name text not null,
  debt_type text not null check (debt_type in ('credit_card','paylater','personal_loan','installment','personal_debt')),
  due_date date,
  monthly_payment numeric(18,0) check (monthly_payment >= 0),
  schedule_anchor date,
  schedule_anchor_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique(id,user_id),
  foreign key (account_id,user_id) references public.accounts(id,user_id)
);
create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_type text not null check (transaction_type in ('income','expense','transfer','investment')),
  amount numeric(18,0) not null check (amount > 0 and amount <= 9007199254740991),
  transaction_date date not null,
  note text,
  category_id uuid,
  debt_id uuid,
  investment_activity text check (investment_activity in ('buy','sell','redemption')),
  source_account_id uuid,
  destination_account_id uuid,
  created_at timestamptz not null default now(),
  unique(id,user_id),
  foreign key (category_id,user_id) references public.categories(id,user_id),
  foreign key (debt_id,user_id) references public.debts(id,user_id),
  foreign key (source_account_id,user_id) references public.accounts(id,user_id),
  foreign key (destination_account_id,user_id) references public.accounts(id,user_id)
);
create table public.transaction_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_id uuid not null,
  account_id uuid not null,
  signed_amount numeric(18,0) not null check (signed_amount <> 0),
  foreign key (transaction_id,user_id) references public.financial_transactions(id,user_id) on delete cascade,
  foreign key (account_id,user_id) references public.accounts(id,user_id)
);
create index on public.transaction_entries(account_id);
create index on public.financial_transactions(user_id,transaction_date desc,created_at desc);
create table public.operation_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  payload jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);

create view public.account_balances with (security_invoker=true) as
select a.id, a.user_id, a.opening_balance + coalesce(sum(e.signed_amount),0) as current_balance
from public.accounts a left join public.transaction_entries e on e.account_id=a.id and e.user_id=a.user_id
group by a.id;

-- No client can write ledger/header rows directly, even rows owned by itself.
do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','finance_settings','categories','debts','financial_transactions','transaction_entries','operation_requests'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    if t <> 'operation_requests' then
      execute format('grant select on public.%I to authenticated',t);
      execute format('create policy owner_read on public.%I for select to authenticated using (%s = auth.uid() and private.session_valid())',
        t, case when t='profiles' then 'id' else 'user_id' end);
    end if;
  end loop;
end;
$$;
grant select on public.account_balances to authenticated;
grant update(display_name) on public.profiles to authenticated;
create policy profile_update on public.profiles for update to authenticated
using (id=auth.uid() and private.session_valid()) with check (id=auth.uid() and private.session_valid());

create function public.bootstrap_fintrack(p_timezone text default 'UTC') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user(); p public.profiles; m uuid; s uuid; t uuid; i uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  insert into public.profiles(id,display_name)
    select u,coalesce(raw_user_meta_data->>'display_name',split_part(email,'@',1),'User') from auth.users where id=u
    on conflict(id) do nothing;
  select * into p from public.profiles where id=u for update;
  if p.seeded_at is null then
    insert into public.accounts(user_id,name,account_type,account_subtype,role,icon,color) values
      (u,'Main Account','asset','bank','main','landmark','emerald'),
      (u,'Spending Account','asset','bank','spending','bank-card','violet'),
      (u,'Transport Account','asset','bank','transport','car','amber'),
      (u,'Investment Account','asset','investment','investment','chart','emerald'),
      (u,'Cash Wallet','asset','cash','cash','wallet','blue');
    select id into m from public.accounts where user_id=u and role='main';
    select id into s from public.accounts where user_id=u and role='spending';
    select id into t from public.accounts where user_id=u and role='transport';
    select id into i from public.accounts where user_id=u and role='investment';
    insert into public.categories(user_id,name,category_type,icon,color,is_default,default_account_id) values
      (u,'Salary','income','briefcase','emerald',true,m),
      (u,'Food & Drink','expense','utensils','rose',true,s),
      (u,'Transport','expense','car','blue',true,s),
      (u,'Groceries','expense','shopping-cart','emerald',true,s),
      (u,'Bills','expense','receipt','blue',true,s),
      (u,'Health','expense','heart','rose',true,s),
      (u,'Shopping','expense','shopping-bag','violet',true,s);
    insert into public.categories(user_id,name,category_type,icon,color,is_default,default_funding_account_id,default_investment_account_id)
      values(u,'Mutual Fund','investment','chart','emerald',true,m,i);
    update public.accounts set sort_order=case role when 'main' then 1 when 'spending' then 2 when 'transport' then 3 when 'investment' then 4 when 'cash' then 5 else 1000 end where user_id=u;
    update public.categories set sort_order=case name when 'Salary' then 1 when 'Food & Drink' then 2 when 'Transport' then 3 when 'Groceries' then 4 when 'Bills' then 5 when 'Health' then 6 when 'Shopping' then 7 when 'Mutual Fund' then 8 else 1000 end where user_id=u;
    insert into public.finance_settings(user_id,payday,time_zone)
      values(u,25,case when exists(select 1 from pg_timezone_names where name=p_timezone) then p_timezone else 'UTC' end);
    update public.profiles set seeded_at=now() where id=u;
  end if;
  select * into p from public.profiles where id=u;
  return jsonb_build_object('name',p.display_name,'onboardingStep',p.onboarding_step,'onboardingCompleted',p.onboarding_completed_at is not null);
end;
$$;

create function public.get_finance_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user(); result jsonb;
begin
  select jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',account_type,'subtype',account_subtype,'role',role,'openingBalance',opening_balance,'icon',icon,'color',color) order by sort_order,created_at,id) from public.accounts where user_id=u),'[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',category_type,'icon',icon,'color',color,'isDefault',is_default,'isArchived',is_archived,'defaultAccountId',default_account_id,'defaultFundingAccountId',default_funding_account_id,'defaultInvestmentAccountId',default_investment_account_id) order by sort_order,created_at,id) from public.categories where user_id=u),'[]'::jsonb),
    'debts', coalesce((select jsonb_agg(jsonb_build_object('id',id,'accountId',account_id,'providerName',provider_name,'type',debt_type,'dueDate',due_date,'monthlyPayment',monthly_payment) order by created_at,id) from public.debts where user_id=u),'[]'::jsonb),
    'transactions', coalesce((select jsonb_agg(jsonb_build_object(
      'id',f.id,'type',f.transaction_type,'amount',f.amount,'date',f.transaction_date,'note',f.note,'categoryId',f.category_id,'debtId',f.debt_id,
      'investmentActivity',f.investment_activity,'sourceAccountId',f.source_account_id,'destinationAccountId',f.destination_account_id,
      'accountLabel',case when src.id is not null and dest.id is not null then src.name || ' → ' || dest.name else coalesce(src.name,dest.name,'') end,
      'entries',(select jsonb_agg(jsonb_build_object('accountId',e.account_id,'signedAmount',e.signed_amount) order by e.id) from public.transaction_entries e where e.transaction_id=f.id and e.user_id=u)
    ) order by f.transaction_date desc,f.created_at desc,f.id) from public.financial_transactions f left join public.accounts src on src.id=f.source_account_id left join public.accounts dest on dest.id=f.destination_account_id where f.user_id=u),'[]'::jsonb),
    'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured),
    'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),
    'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,
    'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
  ) into result from public.finance_settings s where s.user_id=u;
  if result is null then raise exception 'Your workspace has not been initialized.'; end if;
  return result;
end;
$$;

create function private.balance(p_account uuid, p_user uuid) returns numeric
language sql stable set search_path = '' as $$
  select a.opening_balance+coalesce((select sum(signed_amount) from public.transaction_entries where account_id=p_account and user_id=p_user),0)
  from public.accounts a where a.id=p_account and a.user_id=p_user;
$$;
create function private.recompute_schedule(p_debt uuid, p_user uuid) returns void
language sql set search_path = '' as $$
  update public.debts d set due_date=(d.schedule_anchor +
    ((select count(*) from public.financial_transactions f where f.user_id=p_user and f.debt_id=d.id and f.transaction_type='transfer')-d.schedule_anchor_count)*interval '1 month')::date
  where d.id=p_debt and d.user_id=p_user;
$$;

create function private.post_transaction(p_user uuid, p_id uuid, p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare k text:=p->>'type'; amount numeric:=(p->>'amount')::numeric; dt date:=(p->>'date')::date;
  c public.categories; src public.accounts; dest public.accounts; debt uuid; activity text:=coalesce(p->>'investmentActivity','buy'); txn uuid:=coalesce(p_id,gen_random_uuid()); old_debt uuid;
begin
  if amount is null or amount<=0 or amount<>trunc(amount) or amount>9007199254740991 then raise exception 'Amount must be a positive whole rupiah value.'; end if;
  if dt is null then raise exception 'Transaction date is required.'; end if;
  if p_id is not null then
    select debt_id into old_debt from public.financial_transactions where id=p_id and user_id=p_user;
    if not found then raise exception 'Transaction not found.'; end if;
    delete from public.transaction_entries where transaction_id=p_id and user_id=p_user;
    delete from public.financial_transactions where id=p_id and user_id=p_user;
  end if;
  if k in ('income','expense','investment') then
    select * into c from public.categories where id=nullif(p->>'categoryId','')::uuid and user_id=p_user and category_type=k and not is_archived;
    if not found then raise exception 'Select an active category matching the transaction type.'; end if;
  end if;
  if k in ('income','expense') then
    select * into src from public.accounts where id=nullif(p->>'accountId','')::uuid and user_id=p_user;
    if not found then raise exception 'Select a valid account.'; end if;
    if k='income' and src.account_type<>'asset' then raise exception 'Income requires an asset account.'; end if;
    if k='expense' and src.account_type='liability' and src.account_subtype not in ('credit_card','paylater') then raise exception 'This liability cannot be used for expenses.'; end if;
    if k='expense' then select id into debt from public.debts where account_id=src.id and user_id=p_user; end if;
    insert into public.financial_transactions(id,user_id,transaction_type,amount,transaction_date,note,category_id,debt_id,source_account_id,destination_account_id)
      values(txn,p_user,k,amount,dt,nullif(btrim(p->>'note'),''),c.id,debt,case when k='expense' then src.id end,case when k='income' then src.id end);
    insert into public.transaction_entries(user_id,transaction_id,account_id,signed_amount)
      values(p_user,txn,src.id,case when k='income' or src.account_type='liability' then amount else -amount end);
  elsif k in ('transfer','investment') then
    select * into src from public.accounts where id=nullif(p->>'fromAccountId','')::uuid and user_id=p_user;
    select * into dest from public.accounts where id=nullif(p->>'toAccountId','')::uuid and user_id=p_user;
    if src.id is null or dest.id is null or src.id=dest.id then raise exception 'Select two different accounts.'; end if;
    if k='transfer' then
      if src.account_type<>'asset' then raise exception 'Transfer source must be an asset account.'; end if;
      if dest.account_type='liability' then
        select id into debt from public.debts where account_id=dest.id and user_id=p_user;
        if debt is null then raise exception 'Use a liability linked to a debt record.'; end if;
        if amount>private.balance(dest.id,p_user) then raise exception 'Payment cannot exceed the outstanding debt balance.'; end if;
      end if;
    else
      if src.account_type<>'asset' or dest.account_type<>'asset' then raise exception 'Investments require asset accounts.'; end if;
      if activity='buy' then
        if src.account_subtype='investment' or dest.account_subtype<>'investment' then raise exception 'Buy must move funds into an investment account.'; end if;
      elsif activity in ('sell','redemption') then
        if src.account_subtype<>'investment' or dest.account_subtype='investment' then raise exception 'Sell or redemption must move funds out of an investment account.'; end if;
      else raise exception 'Invalid investment activity.'; end if;
    end if;
    insert into public.financial_transactions(id,user_id,transaction_type,amount,transaction_date,note,category_id,debt_id,investment_activity,source_account_id,destination_account_id)
      values(txn,p_user,k,amount,dt,nullif(btrim(p->>'note'),''),c.id,debt,case when k='investment' then activity end,src.id,dest.id);
    insert into public.transaction_entries(user_id,transaction_id,account_id,signed_amount) values
      (p_user,txn,src.id,-amount),(p_user,txn,dest.id,case when dest.account_type='liability' then -amount else amount end);
  else raise exception 'Invalid transaction type.'; end if;
  perform private.recompute_schedule(old_debt,p_user);
  if debt is distinct from old_debt then perform private.recompute_schedule(debt,p_user); end if;
  return txn;
end;
$$;

create function public.fintrack_mutate(p_action text, p_id uuid default null, p_draft jsonb default '{}', p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb:='{}'; existing public.operation_requests; out_id uuid:=p_id;
  account public.accounts; category public.categories; d public.debts; debt_account uuid;
  source_id uuid; destination_id uuid; balance_before numeric; debt_before numeric; amount numeric;
  draft jsonb:=p_draft; k text; v_name text; opening numeric; payment numeric; due date; cnt integer;
begin
  -- Serialize writes for this owner: posting checks and retry handling share the same lock.
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
  if found then
    if existing.action<>p_action or existing.payload<>jsonb_build_object('id',p_id,'draft',p_draft) then raise exception 'Request identifier was reused for a different operation.'; end if;
    return jsonb_build_object('result',existing.result,'data',public.get_finance_data());
  end if;
  if p_action in ('createAccount','updateAccount') then
    v_name:=btrim(draft->>'name'); opening:=(draft->>'openingBalance')::numeric;
    if v_name is null or v_name='' or opening is null or abs(opening)>9007199254740991 or opening<>trunc(opening) then raise exception 'Enter an account name and a valid whole rupiah opening balance.'; end if;
    if draft->>'type' not in ('asset','liability') then raise exception 'Invalid account type.'; end if;
    if draft->>'icon' not in ('landmark','wallet','car','chart','bank-card') or draft->>'color' not in ('emerald','violet','amber','blue','rose') then raise exception 'Invalid account appearance.'; end if;
    if p_action='createAccount' then
      insert into public.accounts(user_id,name,account_type,account_subtype,opening_balance,icon,color)
        values(u,v_name,draft->>'type',draft->>'subtype',opening,draft->>'icon',draft->>'color') returning id into out_id;
    else
      if exists(select 1 from public.debts where account_id=p_id and user_id=u) and draft->>'type'<>'liability' then raise exception 'A debt-linked account must remain a liability.'; end if;
      update public.accounts set name=v_name,account_type=draft->>'type',account_subtype=draft->>'subtype',opening_balance=opening,icon=draft->>'icon',color=draft->>'color' where id=p_id and user_id=u;
      if not found then raise exception 'Account not found.'; end if;
    end if;
  elsif p_action='deleteAccount' then
    if exists(select 1 from public.debts where account_id=p_id and user_id=u) then raise exception 'Manage debt-linked accounts from the Debt page.'; end if;
    if exists(select 1 from public.transaction_entries where account_id=p_id and user_id=u) then raise exception 'Accounts with transaction history cannot be deleted.'; end if;
    update public.categories set default_account_id=case when default_account_id=p_id then null else default_account_id end,
      default_funding_account_id=case when default_funding_account_id=p_id then null else default_funding_account_id end,
      default_investment_account_id=case when default_investment_account_id=p_id then null else default_investment_account_id end where user_id=u;
    delete from public.accounts where id=p_id and user_id=u;
    if not found then raise exception 'Account not found.'; end if;
  elsif p_action in ('createCategory','updateCategory') then
    v_name:=btrim(draft->>'name'); k:=draft->>'type';
    if v_name is null or v_name='' or k not in ('income','expense','investment') then raise exception 'Enter a category name and valid type.'; end if;
    if draft->>'icon' not in ('utensils','car','shopping-cart','receipt','heart','shopping-bag','briefcase','chart') or draft->>'color' not in ('emerald','violet','amber','blue','rose') then raise exception 'Invalid category appearance.'; end if;
    source_id:=nullif(draft->>'defaultAccountId','')::uuid;
    if k='investment' then source_id:=nullif(draft->>'defaultFundingAccountId','')::uuid; end if;
    destination_id:=case when k='investment' then nullif(draft->>'defaultInvestmentAccountId','')::uuid end;
    if source_id is not null then
      select * into account from public.accounts where id=source_id and user_id=u;
      if not found or (k in ('income','investment') and account.account_type<>'asset') or (k='investment' and account.account_subtype='investment') or (k='expense' and account.account_type='liability' and account.account_subtype not in ('credit_card','paylater')) then raise exception 'Invalid default account.'; end if;
    end if;
    if destination_id is not null and not exists(select 1 from public.accounts where id=destination_id and user_id=u and account_type='asset' and account_subtype='investment') then raise exception 'Invalid investment account.'; end if;
    if p_action='createCategory' then
      insert into public.categories(user_id,name,category_type,icon,color,default_account_id,default_funding_account_id,default_investment_account_id)
        values(u,v_name,k,draft->>'icon',draft->>'color',case when k<>'investment' then source_id end,case when k='investment' then source_id end,destination_id) returning id into out_id;
    else
      update public.categories set name=v_name,category_type=k,icon=draft->>'icon',color=draft->>'color',default_account_id=case when k<>'investment' then source_id end,default_funding_account_id=case when k='investment' then source_id end,default_investment_account_id=destination_id where id=p_id and user_id=u;
      if not found then raise exception 'Category not found.'; end if;
    end if;
  elsif p_action='deleteCategory' then
    if exists(select 1 from public.financial_transactions where category_id=p_id and user_id=u) then
      update public.categories set is_archived=true where id=p_id and user_id=u;
    else delete from public.categories where id=p_id and user_id=u; end if;
    if not found then raise exception 'Category not found.'; end if;
  elsif p_action='restoreCategory' then
    update public.categories set is_archived=false where id=p_id and user_id=u;
    if not found then raise exception 'Category not found.'; end if;
  elsif p_action in ('createDebt','updateDebt') then
    v_name:=btrim(draft->>'providerName'); k:=draft->>'type'; opening:=(draft->>'openingBalance')::numeric;
    payment:=nullif(draft->>'monthlyPayment','')::numeric; due:=nullif(draft->>'dueDate','')::date;
    if v_name is null or v_name='' or opening is null or opening<0 or opening<>trunc(opening) or opening>9007199254740991 or payment<0 or payment<>trunc(payment) then raise exception 'Enter a debt name and valid whole rupiah amounts.'; end if;
    if k not in ('credit_card','paylater','personal_loan','installment','personal_debt') then raise exception 'Invalid debt type.'; end if;
    if p_action='createDebt' then
      insert into public.accounts(user_id,name,account_type,account_subtype,opening_balance,icon,color) values(u,v_name,'liability',k,opening,'bank-card','rose') returning id into debt_account;
      insert into public.debts(user_id,account_id,provider_name,debt_type,due_date,monthly_payment,schedule_anchor) values(u,debt_account,v_name,k,due,payment,due) returning id into out_id;
    else
      select * into d from public.debts where id=p_id and user_id=u;
      if not found then raise exception 'Debt not found.'; end if;
      select count(*) into cnt from public.financial_transactions where user_id=u and debt_id=p_id and transaction_type='transfer';
      update public.accounts set name=v_name,opening_balance=opening,account_subtype=k where id=d.account_id and user_id=u;
      update public.debts set provider_name=v_name,debt_type=k,due_date=due,monthly_payment=payment,schedule_anchor=due,schedule_anchor_count=cnt where id=p_id and user_id=u;
    end if;
  elsif p_action='deleteDebt' then
    select * into d from public.debts where id=p_id and user_id=u;
    if not found then raise exception 'Debt not found.'; end if;
    if exists(select 1 from public.financial_transactions where debt_id=p_id and user_id=u) then raise exception 'Debt with transaction history cannot be deleted.'; end if;
    delete from public.debts where id=p_id and user_id=u;
    update public.categories set default_account_id=null where user_id=u and default_account_id=d.account_id;
    delete from public.accounts where id=d.account_id and user_id=u;
  elsif p_action in ('createTransaction','updateTransaction','payDebt') then
    if p_action='payDebt' then
      select * into d from public.debts where id=nullif(draft->>'debtId','')::uuid and user_id=u;
      if not found then raise exception 'Debt not found.'; end if;
      source_id:=nullif(draft->>'fromAccountId','')::uuid; amount:=(draft->>'amount')::numeric;
      balance_before:=private.balance(source_id,u); debt_before:=private.balance(d.account_id,u);
      draft:=draft || jsonb_build_object('type','transfer','toAccountId',d.account_id);
    end if;
    out_id:=private.post_transaction(u,case when p_action='updateTransaction' then p_id end,draft);
    if p_action='payDebt' then
      result:=jsonb_build_object('transactionId',out_id,'debtId',d.id,'debtName',d.provider_name,'sourceAccountId',source_id,'sourceAccountName',(select a.name from public.accounts a where a.id=source_id and a.user_id=u),'amount',amount,'date',draft->>'date','sourceBalanceBefore',balance_before,'sourceBalanceAfter',private.balance(source_id,u),'debtOutstandingBefore',debt_before,'debtOutstandingAfter',private.balance(d.account_id,u),'nextPaymentDate',(select due_date from public.debts where id=d.id and user_id=u));
    end if;
  elsif p_action='deleteTransaction' then
    select debt_id into debt_account from public.financial_transactions where id=p_id and user_id=u;
    if not found then raise exception 'Transaction not found.'; end if;
    delete from public.financial_transactions where id=p_id and user_id=u;
    perform private.recompute_schedule(debt_account,u);
  elsif p_action='updateFinanceSettings' then
    if draft->>'cycleMode' not in ('calendar_month','pay_cycle') then raise exception 'Select a valid financial cycle.'; end if;
    update public.finance_settings set cycle_mode=draft->>'cycleMode',payday=case when draft->>'cycleMode'='pay_cycle' then (draft->>'payday')::integer else null end,is_configured=true where user_id=u;
    if draft->>'cycleMode'='pay_cycle' and nullif(draft->>'payday','') is null then raise exception 'Payday is required.'; end if;
  elsif p_action='saveOnboardingStep' then
    cnt:=(draft->>'step')::integer;
    if cnt is null or cnt<1 or cnt>4 then raise exception 'Invalid onboarding step.'; end if;
    update public.profiles set onboarding_step=cnt where id=u and onboarding_completed_at is null;
  elsif p_action='completeOnboarding' then
    if not exists(select 1 from public.finance_settings where user_id=u and is_configured) then raise exception 'Choose a financial cycle first.'; end if;
    update public.profiles set onboarding_completed_at=coalesce(onboarding_completed_at,now()),onboarding_step=4 where id=u;
  else raise exception 'Unknown operation.'; end if;
  result:=result || jsonb_build_object('id',out_id);
  insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
  return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;

revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.session_valid() to authenticated;
revoke all on function public.get_session_status() from public,anon;
revoke all on function public.bootstrap_fintrack(text) from public,anon;
revoke all on function public.get_finance_data() from public,anon;
revoke all on function public.fintrack_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.get_session_status(), public.bootstrap_fintrack(text), public.get_finance_data(), public.fintrack_mutate(text,uuid,jsonb,uuid) to authenticated;
commit;
