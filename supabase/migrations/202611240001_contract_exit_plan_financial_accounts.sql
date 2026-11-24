-- Contract Exit Plan + operational Financial Account groups.
-- Run after 202611220001_guided_onboarding.sql.
begin;

alter table public.accounts add column if not exists financial_group text;
alter table public.accounts drop constraint if exists accounts_financial_group_check;
alter table public.accounts add constraint accounts_financial_group_check check (financial_group is null or financial_group in ('cash_daily','savings','investment','other'));

create table if not exists public.contract_exit_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  contract_end_date date not null,
  expected_salary numeric(18,0) not null default 0 check (expected_salary >= 0),
  expected_saving numeric(18,0) not null default 0 check (expected_saving >= 0),
  bpjs_opening_balance numeric(18,0) not null default 0 check (bpjs_opening_balance >= 0),
  bpjs_contribution numeric(18,0) not null default 0 check (bpjs_contribution >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.debt_payment_plan_overrides (
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null,
  cycle_start_date date not null,
  amount numeric(18,0) not null check (amount >= 0),
  primary key(user_id,debt_id,cycle_start_date),
  foreign key(debt_id,user_id) references public.debts(id,user_id) on delete cascade
);
alter table public.contract_exit_plans enable row level security;
alter table public.debt_payment_plan_overrides enable row level security;
revoke all on public.contract_exit_plans, public.debt_payment_plan_overrides from anon, authenticated;
grant select on public.contract_exit_plans, public.debt_payment_plan_overrides to authenticated;
drop policy if exists owner_read on public.contract_exit_plans;
drop policy if exists owner_read on public.debt_payment_plan_overrides;
create policy owner_read on public.contract_exit_plans for select to authenticated using (user_id=auth.uid() and private.session_valid());
create policy owner_read on public.debt_payment_plan_overrides for select to authenticated using (user_id=auth.uid() and private.session_valid());

create or replace function private.ensure_financial_group(p_user uuid, p_group text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare root_id uuid; result_id uuid; group_name text;
begin
  if p_group not in ('cash_daily','savings','investment','other') then raise exception 'Invalid financial account group.'; end if;
  insert into public.accounts(user_id,name,account_type,account_subtype,role,opening_balance,icon,color,is_group,sort_order)
  values(p_user,'Financial Accounts','asset','other','financial_root',0,'landmark','emerald',true,800)
  on conflict(user_id,role) do nothing
  returning id into root_id;
  if root_id is null then select id into root_id from public.accounts where user_id=p_user and role='financial_root'; end if;
  group_name:=case p_group when 'cash_daily' then 'Cash & Daily' when 'savings' then 'Savings' when 'investment' then 'Investment' else 'Other' end;
  insert into public.accounts(user_id,name,account_type,account_subtype,role,parent_account_id,financial_group,opening_balance,icon,color,is_group,sort_order)
  values(p_user,group_name,'asset','other','financial_'||p_group,root_id,p_group,0,'landmark','emerald',true,810)
  on conflict(user_id,role) do nothing
  returning id into result_id;
  if result_id is null then select id into result_id from public.accounts where user_id=p_user and role='financial_'||p_group; end if;
  return result_id;
end;
$$;

-- Retain the existing debt hierarchy and add a separate non-posting hierarchy
-- for regular financial accounts. The leaf's financial_group is the source of truth.
create or replace function private.assign_debt_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare type_name text; target_group text;
begin
  if tg_op='UPDATE' and old.is_group and (
    new.name is distinct from old.name or new.account_type is distinct from old.account_type or
    new.account_subtype is distinct from old.account_subtype or new.role is distinct from old.role or
    new.opening_balance is distinct from old.opening_balance or new.icon is distinct from old.icon or new.color is distinct from old.color
  ) then raise exception 'Group accounts are managed automatically.'; end if;
  if new.is_group then
    new.opening_balance:=0;
    if new.role='debt_root' or new.role='financial_root' then new.parent_account_id:=null;
    elsif new.role like 'debt_type_%' then
      type_name:=substr(new.role,length('debt_type_')+1); new.parent_account_id:=private.ensure_debt_group(new.user_id); new.account_type:='liability'; new.account_subtype:='debt_group';
    elsif new.role like 'financial_%' then
      -- The helper has already inserted the root before inserting this group.
      -- Do not call it again here or the trigger would recurse indefinitely.
      target_group:=substr(new.role,length('financial_')+1); new.parent_account_id:=(select id from public.accounts where user_id=new.user_id and role='financial_root'); new.account_type:='asset'; new.account_subtype:='other'; new.financial_group:=target_group;
    else new.parent_account_id:=null; end if;
  elsif new.account_type='liability' and new.account_subtype in ('credit_card','paylater','personal_loan','installment','personal_debt') then
    new.financial_group:=null; new.parent_account_id:=private.ensure_debt_type_group(new.user_id,new.account_subtype);
  elsif new.account_type='asset' and new.financial_group is not null then
    new.parent_account_id:=private.ensure_financial_group(new.user_id,new.financial_group);
  end if;
  return new;
end;
$$;

-- Existing user leaves are placed in a clear operational group without changing IDs,
-- ledger entries, opening balances, or transaction history.
do $$ declare row_item record; destination text; group_id uuid; begin
  for row_item in select * from public.accounts where account_type='asset' and not is_group loop
    destination:=case when row_item.role in ('investment') then 'investment' else 'cash_daily' end;
    group_id:=private.ensure_financial_group(row_item.user_id,destination);
    update public.accounts set financial_group=destination,parent_account_id=group_id where id=row_item.id;
  end loop;
end $$;

-- Existing account mutation remains the transactional source of truth. The
-- trigger above assigns legacy/new leaves to Cash & Daily by default; the
-- companion RPC below can move a leaf to another Financial Account group.

create or replace function public.get_finance_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb;
begin
 select jsonb_build_object(
  'accounts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',account_type,'subtype',account_subtype,'role',role,'parentAccountId',parent_account_id,'isGroup',is_group,'financialGroup',financial_group,'openingBalance',opening_balance,'icon',icon,'color',color) order by sort_order,created_at,id) from public.accounts where user_id=u),'[]'::jsonb),
  'categories',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',category_type,'icon',icon,'color',color,'isDefault',is_default,'isArchived',is_archived,'defaultAccountId',default_account_id,'defaultFundingAccountId',default_funding_account_id,'defaultInvestmentAccountId',default_investment_account_id) order by sort_order,created_at,id) from public.categories where user_id=u),'[]'::jsonb),
  'debts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'accountId',account_id,'providerName',provider_name,'type',debt_type,'dueDate',due_date,'monthlyPayment',monthly_payment) order by created_at,id) from public.debts where user_id=u),'[]'::jsonb),
  'transactions',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'type',f.transaction_type,'amount',f.amount,'date',f.transaction_date,'note',f.note,'categoryId',f.category_id,'debtId',f.debt_id,'investmentActivity',f.investment_activity,'sourceAccountId',f.source_account_id,'destinationAccountId',f.destination_account_id,'accountLabel',case when src.id is not null and dest.id is not null then src.name||' → '||dest.name else coalesce(src.name,dest.name,'') end,'entries',(select jsonb_agg(jsonb_build_object('accountId',e.account_id,'signedAmount',e.signed_amount) order by e.id) from public.transaction_entries e where e.transaction_id=f.id and e.user_id=u)) order by f.transaction_date desc,f.created_at desc,f.id) from public.financial_transactions f left join public.accounts src on src.id=f.source_account_id left join public.accounts dest on dest.id=f.destination_account_id where f.user_id=u),'[]'::jsonb),
  'personalAssets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',asset_type,'marketValue',market_value,'liquidationValue',liquidation_value,'isLiquidatable',is_liquidatable,'status',status) order by created_at,id) from public.personal_assets where user_id=u),'[]'::jsonb),
  'exitPlan',(select jsonb_build_object('startMonth',to_char(p.start_month,'YYYY-MM'),'monthCount',p.month_count,'lastSalaryDefault',p.last_salary_default,'accountIds',coalesce((select jsonb_agg(account_id order by account_id) from public.exit_plan_accounts where user_id=u),'[]'::jsonb),'funds',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'openingBalance',opening_balance,'monthlyContribution',monthly_contribution) order by sort_order,created_at,id) from public.exit_plan_funds where user_id=u),'[]'::jsonb),'salaryOverrides',coalesce((select jsonb_agg(jsonb_build_object('month',to_char(month,'YYYY-MM'),'amount',amount) order by month) from public.exit_plan_salary_overrides where user_id=u),'[]'::jsonb)) from public.exit_plans p where p.user_id=u),
  'contractExitPlan',(select jsonb_build_object('contractEndDate',contract_end_date,'expectedSalary',expected_salary,'expectedSaving',expected_saving,'bpjsOpeningBalance',bpjs_opening_balance,'bpjsContribution',bpjs_contribution) from public.contract_exit_plans where user_id=u),
  'debtPaymentPlans',coalesce((select jsonb_agg(jsonb_build_object('debtId',debt_id,'cycleStartDate',cycle_start_date,'amount',amount) order by cycle_start_date,debt_id) from public.debt_payment_plan_overrides where user_id=u),'[]'::jsonb),
  'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured),'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
 ) into result from public.finance_settings s where s.user_id=u;
 if result is null then raise exception 'Your workspace has not been initialized.'; end if; return result;
end;
$$;

create function public.fintrack_contract_exit_mutate(p_action text, p_id uuid default null, p_draft jsonb default '{}', p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb; existing public.operation_requests; end_date date; salary numeric; saving numeric; bpjs_opening numeric; bpjs_addition numeric; debt_uuid uuid; cycle_date date; amount numeric;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0)); select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then return jsonb_build_object('result',existing.result,'data',public.get_finance_data()); end if;
 if p_action='saveContractExitPlan' then
  if not exists(select 1 from public.finance_settings where user_id=u and cycle_mode='pay_cycle') then raise exception 'Contract Exit Plan requires Pay cycle.'; end if;
  end_date:=(p_draft->>'contractEndDate')::date; salary:=(p_draft->>'expectedSalary')::numeric; saving:=(p_draft->>'expectedSaving')::numeric; bpjs_opening:=(p_draft->>'bpjsOpeningBalance')::numeric; bpjs_addition:=(p_draft->>'bpjsContribution')::numeric;
  if end_date is null or salary is null or saving is null or bpjs_opening is null or bpjs_addition is null or salary<0 or saving<0 or bpjs_opening<0 or bpjs_addition<0 then raise exception 'Enter valid Contract Exit Plan amounts.'; end if;
  insert into public.contract_exit_plans(user_id,contract_end_date,expected_salary,expected_saving,bpjs_opening_balance,bpjs_contribution) values(u,end_date,salary,saving,bpjs_opening,bpjs_addition) on conflict(user_id) do update set contract_end_date=excluded.contract_end_date,expected_salary=excluded.expected_salary,expected_saving=excluded.expected_saving,bpjs_opening_balance=excluded.bpjs_opening_balance,bpjs_contribution=excluded.bpjs_contribution,updated_at=now();
 elsif p_action='setFinancialAccountGroup' then
  if p_id is null or (p_draft->>'financialGroup') not in ('cash_daily','savings','investment','other') then raise exception 'Choose a valid financial account group.'; end if;
  update public.accounts set financial_group=p_draft->>'financialGroup' where id=p_id and user_id=u and account_type='asset' and not is_group;
  if not found then raise exception 'Financial account not found.'; end if;
 elsif p_action='saveDebtPaymentPlan' then
  debt_uuid:=(p_draft->>'debtId')::uuid; cycle_date:=(p_draft->>'cycleStartDate')::date; amount:=(p_draft->>'amount')::numeric;
  if not exists(select 1 from public.debts where id=debt_uuid and user_id=u) or cycle_date is null or amount is null or amount<0 then raise exception 'Enter a valid debt payment plan.'; end if;
  insert into public.debt_payment_plan_overrides(user_id,debt_id,cycle_start_date,amount) values(u,debt_uuid,cycle_date,amount) on conflict(user_id,debt_id,cycle_start_date) do update set amount=excluded.amount;
 else raise exception 'Unknown Contract Exit Plan operation.'; end if;
 result:=jsonb_build_object('id',coalesce(p_id,u)); insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
 return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;
revoke all on function public.fintrack_mutate(text,uuid,jsonb,uuid),public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_mutate(text,uuid,jsonb,uuid),public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) to authenticated;
commit;
