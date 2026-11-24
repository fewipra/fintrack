-- Financial Plan: recurring pay-cycle forecast with per-cycle overrides.
begin;

create table public.financial_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  start_cycle_date date not null,
  end_cycle_date date not null,
  income_category_id uuid not null,
  expected_income numeric(18,0) not null check (expected_income >= 0),
  updated_at timestamptz not null default now(),
  check (end_cycle_date >= start_cycle_date),
  foreign key (income_category_id,user_id) references public.categories(id,user_id)
);
create table public.financial_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.financial_plans(user_id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  planned_amount numeric(18,0) not null check (planned_amount >= 0),
  sort_order integer not null default 1000,
  created_at timestamptz not null default now(),
  unique(id,user_id)
);
create table public.financial_plan_cycle_overrides (
  user_id uuid not null references public.financial_plans(user_id) on delete cascade,
  cycle_start_date date not null,
  expected_income numeric(18,0) check (expected_income >= 0),
  primary key(user_id,cycle_start_date)
);
create table public.financial_plan_item_overrides (
  user_id uuid not null,
  cycle_start_date date not null,
  item_id uuid not null,
  planned_amount numeric(18,0) check (planned_amount >= 0),
  is_excluded boolean not null default false,
  primary key(user_id,cycle_start_date,item_id),
  foreign key(user_id,cycle_start_date) references public.financial_plan_cycle_overrides(user_id,cycle_start_date) on delete cascade,
  foreign key(item_id,user_id) references public.financial_plan_items(id,user_id) on delete cascade
);

do $$ declare t text; begin
  foreach t in array array['financial_plans','financial_plan_items','financial_plan_cycle_overrides','financial_plan_item_overrides'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy owner_read on public.%I for select to authenticated using (user_id=auth.uid() and private.session_valid())',t);
  end loop;
end $$;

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
  'financialPlan',(select jsonb_build_object('startCycleDate',p.start_cycle_date,'endCycleDate',p.end_cycle_date,'incomeCategoryId',p.income_category_id,'expectedIncome',p.expected_income,'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'amount',i.planned_amount,'sortOrder',i.sort_order) order by i.sort_order,i.created_at,i.id) from public.financial_plan_items i where i.user_id=u),'[]'::jsonb),'cycleOverrides',coalesce((select jsonb_agg(jsonb_build_object('cycleStartDate',o.cycle_start_date,'expectedIncome',o.expected_income,'itemOverrides',coalesce((select jsonb_agg(jsonb_build_object('itemId',io.item_id,'amount',io.planned_amount,'isExcluded',io.is_excluded) order by io.item_id) from public.financial_plan_item_overrides io where io.user_id=u and io.cycle_start_date=o.cycle_start_date),'[]'::jsonb)) order by o.cycle_start_date) from public.financial_plan_cycle_overrides o where o.user_id=u),'[]'::jsonb)) from public.financial_plans p where p.user_id=u),
  'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured),'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
 ) into result from public.finance_settings s where s.user_id=u;
 if result is null then raise exception 'Your workspace has not been initialized.'; end if; return result;
end;
$$;

create function public.fintrack_financial_plan_mutate(p_action text, p_id uuid default null, p_draft jsonb default '{}', p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb; existing public.operation_requests; start_date date; end_date date; cycle_date date; income_category uuid; income_amount numeric; entry jsonb; item_uuid uuid; item_amount numeric; item_name text; excluded boolean; order_no integer:=0; kept_ids uuid[]:='{}';
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0)); select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then return jsonb_build_object('result',existing.result,'data',public.get_finance_data()); end if;
 if p_action='saveFinancialPlan' then
  if not exists(select 1 from public.finance_settings where user_id=u and cycle_mode='pay_cycle') then raise exception 'Financial Plan requires Pay cycle.'; end if;
  start_date:=(p_draft->>'startCycleDate')::date; end_date:=(p_draft->>'endCycleDate')::date; income_category:=nullif(p_draft->>'incomeCategoryId','')::uuid; income_amount:=(p_draft->>'expectedIncome')::numeric;
  if start_date is null or end_date is null or end_date<start_date or income_amount is null or income_amount<0 or income_amount<>trunc(income_amount) or not exists(select 1 from public.categories where id=income_category and user_id=u and category_type='income' and not is_archived) then raise exception 'Enter a valid Financial Plan, income category, and whole-rupiah expected income.'; end if;
  insert into public.financial_plans(user_id,start_cycle_date,end_cycle_date,income_category_id,expected_income) values(u,start_date,end_date,income_category,income_amount) on conflict(user_id) do update set start_cycle_date=excluded.start_cycle_date,end_cycle_date=excluded.end_cycle_date,income_category_id=excluded.income_category_id,expected_income=excluded.expected_income,updated_at=now();
  for entry in select value from jsonb_array_elements(coalesce(p_draft->'items','[]'::jsonb)) loop
    item_name:=btrim(entry->>'name'); item_amount:=(entry->>'amount')::numeric; order_no:=order_no+1;
    if item_name is null or item_name='' or item_amount is null or item_amount<0 or item_amount<>trunc(item_amount) then raise exception 'Each planned bill needs a name and non-negative whole-rupiah amount.'; end if;
    item_uuid:=nullif(entry->>'id','')::uuid;
    if item_uuid is null then insert into public.financial_plan_items(user_id,name,planned_amount,sort_order) values(u,item_name,item_amount,order_no) returning id into item_uuid;
    else update public.financial_plan_items set name=item_name,planned_amount=item_amount,sort_order=order_no where id=item_uuid and user_id=u; if not found then raise exception 'Financial Plan item not found.'; end if; end if;
    kept_ids:=array_append(kept_ids,item_uuid);
  end loop;
  delete from public.financial_plan_items where user_id=u and id<>all(kept_ids);
 elsif p_action='setFinancialPlanCycleOverride' then
  cycle_date:=(p_draft->>'cycleStartDate')::date; income_amount:=case when p_draft ? 'expectedIncome' then (p_draft->>'expectedIncome')::numeric else null end;
  if cycle_date is null or not exists(select 1 from public.financial_plans where user_id=u and cycle_date between start_cycle_date and end_cycle_date) or (income_amount is not null and (income_amount<0 or income_amount<>trunc(income_amount))) then raise exception 'Enter a valid Financial Plan cycle override.'; end if;
  insert into public.financial_plan_cycle_overrides(user_id,cycle_start_date,expected_income) values(u,cycle_date,income_amount) on conflict(user_id,cycle_start_date) do update set expected_income=excluded.expected_income;
  delete from public.financial_plan_item_overrides where user_id=u and cycle_start_date=cycle_date;
  for entry in select value from jsonb_array_elements(coalesce(p_draft->'itemOverrides','[]'::jsonb)) loop
    item_uuid:=nullif(entry->>'itemId','')::uuid; item_amount:=case when entry ? 'amount' then (entry->>'amount')::numeric else null end; excluded:=coalesce((entry->>'isExcluded')::boolean,false);
    if not exists(select 1 from public.financial_plan_items where id=item_uuid and user_id=u) or (not excluded and (item_amount is null or item_amount<0 or item_amount<>trunc(item_amount))) or (item_amount is not null and (item_amount<0 or item_amount<>trunc(item_amount))) then raise exception 'Enter valid bill overrides.'; end if;
    insert into public.financial_plan_item_overrides(user_id,cycle_start_date,item_id,planned_amount,is_excluded) values(u,cycle_date,item_uuid,item_amount,excluded);
  end loop;
 else raise exception 'Unknown Financial Plan operation.'; end if;
 result:=jsonb_build_object('id',u); insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
 return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;

revoke all on function public.fintrack_financial_plan_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_financial_plan_mutate(text,uuid,jsonb,uuid) to authenticated;
commit;
