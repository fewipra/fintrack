-- Year is the nominal payday month, even when payday falls in December for January.
begin;
create or replace function private.plan_month(d date, pay integer) returns date
language sql immutable strict set search_path='' as $$
  select case when private.regular_pay_cycle_start((m + interval '1 month')::date,pay) <= d then (m + interval '1 month')::date
    when private.regular_pay_cycle_start(m,pay) > d then (m - interval '1 month')::date else m end
  from (select date_trunc('month',d)::date m) x;
$$;
create or replace function private.effective_pay_start(u uuid,m date,pay integer) returns date
language sql stable set search_path='' as $$
  select coalesce((select effective_start from public.pay_cycle_adjustments where user_id=u and nominal_month=m and payday=pay),private.regular_pay_cycle_start(m,pay));
$$;

alter table public.financial_plans add column if not exists plan_year integer check(plan_year between 1 and 9999);
alter table public.financial_plan_items add column if not exists plan_year integer, add column if not exists override_only boolean not null default false;
alter table public.financial_plan_cycle_overrides add column if not exists plan_year integer;
update public.financial_plans p set plan_year=extract(year from private.plan_month(p.start_cycle_date,coalesce(s.payday,25)))
from public.finance_settings s where s.user_id=p.user_id and p.plan_year is null;
-- A legacy item belongs to the user's single original plan. A scalar lookup also
-- prevents choosing an arbitrary year if an inconsistent installation is encountered.
update public.financial_plan_items i
set plan_year=(select p.plan_year from public.financial_plans p where p.user_id=i.user_id)
where i.plan_year is null;
update public.financial_plan_cycle_overrides o set plan_year=extract(year from private.plan_month(o.cycle_start_date,coalesce(s.payday,25)))
from public.finance_settings s where s.user_id=o.user_id and o.plan_year is null;
alter table public.financial_plan_items drop constraint if exists financial_plan_items_user_id_fkey, alter column plan_year set not null;
alter table public.financial_plan_cycle_overrides drop constraint if exists financial_plan_cycle_overrides_user_id_fkey, alter column plan_year set not null;
do $$
begin
  if exists (select 1 from pg_constraint where conrelid='public.financial_plans'::regclass
             and contype='p' and conkey=array[(select attnum from pg_attribute
               where attrelid='public.financial_plans'::regclass and attname='user_id')]) then
    alter table public.financial_plans drop constraint financial_plans_pkey;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.financial_plans'::regclass and contype='p') then
    alter table public.financial_plans add primary key(user_id,plan_year);
  end if;
end;
$$;

-- Preserve explicit overrides outside the template's original year without carrying its recurring bills.
insert into public.financial_plans(user_id,plan_year,start_cycle_date,end_cycle_date,income_category_id,expected_income)
select distinct o.user_id,o.plan_year,private.regular_pay_cycle_start(make_date(o.plan_year,1,1),coalesce(s.payday,25)),
 private.regular_pay_cycle_start(make_date(o.plan_year,12,1),coalesce(s.payday,25)),p.income_category_id,0
from public.financial_plan_cycle_overrides o join public.financial_plans p using(user_id)
join public.finance_settings s using(user_id) where o.plan_year<>p.plan_year
and not exists (select 1 from public.financial_plans dest where dest.user_id=o.user_id and dest.plan_year=o.plan_year);
-- Assign one new item per original item and destination year, shared by every override in that year.
with destination_items as (
  select distinct i.id as old_id, i.user_id, o.plan_year, i.name, i.sort_order
  from public.financial_plan_items i
  join public.financial_plan_item_overrides io on io.item_id=i.id and io.user_id=i.user_id
  join public.financial_plan_cycle_overrides o on o.user_id=io.user_id and o.cycle_start_date=io.cycle_start_date
  where o.plan_year<>i.plan_year
), item_map as materialized (
  select d.*, gen_random_uuid() as new_id from destination_items d
), inserted_items as (
  insert into public.financial_plan_items(id,user_id,plan_year,name,planned_amount,sort_order,override_only)
  select new_id,user_id,plan_year,name,0,sort_order,true from item_map
  returning id
)
update public.financial_plan_item_overrides io
set item_id=m.new_id
from item_map m
join inserted_items n on n.id=m.new_id
join public.financial_plan_cycle_overrides o on o.user_id=m.user_id and o.plan_year=m.plan_year
where io.user_id=m.user_id and io.item_id=m.old_id and io.cycle_start_date=o.cycle_start_date;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.financial_plan_items'::regclass
                 and conname='financial_plan_items_user_id_plan_year_fkey') then
    alter table public.financial_plan_items add constraint financial_plan_items_user_id_plan_year_fkey
      foreign key(user_id,plan_year) references public.financial_plans(user_id,plan_year) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.financial_plan_cycle_overrides'::regclass
                 and conname='financial_plan_cycle_overrides_user_id_plan_year_fkey') then
    alter table public.financial_plan_cycle_overrides add constraint financial_plan_cycle_overrides_user_id_plan_year_fkey
      foreign key(user_id,plan_year) references public.financial_plans(user_id,plan_year) on delete cascade;
  end if;
end;
$$;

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
  'financialPlans',coalesce((select jsonb_agg(jsonb_build_object('year',p.plan_year,'startCycleDate',p.start_cycle_date,'endCycleDate',p.end_cycle_date,'incomeCategoryId',p.income_category_id,'expectedIncome',p.expected_income,'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'amount',i.planned_amount,'sortOrder',i.sort_order,'overrideOnly',i.override_only) order by i.sort_order,i.created_at,i.id) from public.financial_plan_items i where i.user_id=u and i.plan_year=p.plan_year),'[]'::jsonb),'cycleOverrides',coalesce((select jsonb_agg(jsonb_build_object('cycleStartDate',o.cycle_start_date,'expectedIncome',o.expected_income,'itemOverrides',coalesce((select jsonb_agg(jsonb_build_object('itemId',io.item_id,'amount',io.planned_amount,'isExcluded',io.is_excluded) order by io.item_id) from public.financial_plan_item_overrides io where io.user_id=u and io.cycle_start_date=o.cycle_start_date),'[]'::jsonb)) order by o.cycle_start_date) from public.financial_plan_cycle_overrides o where o.user_id=u and o.plan_year=p.plan_year),'[]'::jsonb)) order by p.plan_year) from public.financial_plans p where p.user_id=u),'[]'::jsonb),
  'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured,
    'cycleStarts', coalesce((select jsonb_object_agg(to_char(a.nominal_month,'YYYY-MM'), a.effective_start)
      from public.pay_cycle_adjustments a where a.user_id=u and s.cycle_mode='pay_cycle' and a.payday=s.payday),'{}'::jsonb)),'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
 ) into result from public.finance_settings s where s.user_id=u;
 if result is null then raise exception 'Your workspace has not been initialized.'; end if; return result || jsonb_build_object('financialPlan', result->'financialPlans'->0);
end;
$$;

create or replace function public.fintrack_financial_plan_mutate(p_action text, p_id uuid default null, p_draft jsonb default '{}', p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb; existing public.operation_requests; start_date date; end_date date; cycle_date date; income_category uuid; income_amount numeric; entry jsonb; item_uuid uuid; item_amount numeric; item_name text; excluded boolean; yr integer; order_no integer:=0; kept_ids uuid[]:='{}';
 m date; chosen date; regular_start date; prev_start date; next_start date; pay integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0)); select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then return jsonb_build_object('result',existing.result,'data',public.get_finance_data()); end if;
 if p_action='setCycleStart' then
  select coalesce(payday,25) into pay from public.finance_settings where user_id=u and cycle_mode='pay_cycle' for update;
  if pay is null then raise exception 'Adjustments require a pay cycle.'; end if;
  if coalesce(p_draft->>'month','') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or not (p_draft ? 'date') then raise exception 'Choose a valid cycle.'; end if;
  m := ((p_draft->>'month') || '-01')::date;
  regular_start := private.regular_pay_cycle_start(m,pay);
  chosen := (p_draft->>'date')::date;
  prev_start := (m - interval '1 month')::date;
  next_start := (m + interval '1 month')::date;
  prev_start := coalesce((select effective_start from public.pay_cycle_adjustments where user_id=u and nominal_month=prev_start and payday=pay), private.regular_pay_cycle_start(prev_start,pay));
  next_start := coalesce((select effective_start from public.pay_cycle_adjustments where user_id=u and nominal_month=next_start and payday=pay), private.regular_pay_cycle_start(next_start,pay));
  if chosen >= regular_start or coalesce(chosen,regular_start) <= prev_start or coalesce(chosen,regular_start) >= next_start then
    raise exception 'Choose an earlier start between the adjacent cycle starts.';
  end if;
  if chosen is null then
    delete from public.pay_cycle_adjustments where user_id=u and nominal_month=m and payday=pay;
  else
    insert into public.pay_cycle_adjustments(user_id,nominal_month,payday,effective_start) values(u,m,pay,chosen)
    on conflict(user_id,nominal_month) do update set payday=excluded.payday, effective_start=excluded.effective_start;
  end if;
 elsif p_action='saveFinancialPlan' then
  if not exists(select 1 from public.finance_settings where user_id=u and cycle_mode='pay_cycle') then raise exception 'Financial Plan requires Pay cycle.'; end if;
  start_date:=(p_draft->>'startCycleDate')::date; end_date:=(p_draft->>'endCycleDate')::date; income_category:=nullif(p_draft->>'incomeCategoryId','')::uuid; income_amount:=(p_draft->>'expectedIncome')::numeric;
  if start_date is null or end_date is null or end_date<start_date or income_amount is null or income_amount<0 or income_amount<>trunc(income_amount) or not exists(select 1 from public.categories where id=income_category and user_id=u and category_type='income' and not is_archived) then raise exception 'Enter a valid Financial Plan, income category, and whole-rupiah expected income.'; end if;
  select coalesce(payday,25) into pay from public.finance_settings where user_id=u;
  yr:=extract(year from private.plan_month(start_date,pay));
  if yr is distinct from coalesce((p_draft->>'year')::integer,yr) then raise exception 'Cycle belongs to another plan year.'; end if;
  insert into public.financial_plans(user_id,plan_year,start_cycle_date,end_cycle_date,income_category_id,expected_income) values(u,yr,start_date,end_date,income_category,income_amount) on conflict(user_id,plan_year) do update set start_cycle_date=excluded.start_cycle_date,end_cycle_date=excluded.end_cycle_date,income_category_id=excluded.income_category_id,expected_income=excluded.expected_income,updated_at=now();
  for entry in select value from jsonb_array_elements(coalesce(p_draft->'items','[]'::jsonb)) loop
    item_name:=btrim(entry->>'name'); item_amount:=(entry->>'amount')::numeric; order_no:=order_no+1;
    if item_name is null or item_name='' or item_amount is null or item_amount<0 or item_amount<>trunc(item_amount) then raise exception 'Each planned bill needs a name and non-negative whole-rupiah amount.'; end if;
    item_uuid:=nullif(entry->>'id','')::uuid;
    if item_uuid is null then insert into public.financial_plan_items(user_id,plan_year,name,planned_amount,sort_order) values(u,yr,item_name,item_amount,order_no) returning id into item_uuid;
    else update public.financial_plan_items set name=item_name,planned_amount=item_amount,sort_order=order_no where id=item_uuid and user_id=u and plan_year=yr and not override_only; if not found then raise exception 'Financial Plan item not found.'; end if; end if;
    kept_ids:=array_append(kept_ids,item_uuid);
  end loop;
  delete from public.financial_plan_items where user_id=u and plan_year=yr and not override_only and id<>all(kept_ids);
 elsif p_action='setFinancialPlanCycleOverride' then
  cycle_date:=(p_draft->>'cycleStartDate')::date; income_amount:=case when p_draft ? 'expectedIncome' then (p_draft->>'expectedIncome')::numeric else null end;
  select coalesce(payday,25) into pay from public.finance_settings where user_id=u;
  yr:=extract(year from private.plan_month(cycle_date,pay));
  if cycle_date is null or not exists(select 1 from public.financial_plans where user_id=u and plan_year=yr and cycle_date >= start_cycle_date) or (income_amount is not null and (income_amount<0 or income_amount<>trunc(income_amount))) then raise exception 'Enter a valid Financial Plan cycle override.'; end if;
  insert into public.financial_plan_cycle_overrides(user_id,plan_year,cycle_start_date,expected_income) values(u,yr,cycle_date,income_amount) on conflict(user_id,cycle_start_date) do update set expected_income=excluded.expected_income;
  delete from public.financial_plan_item_overrides where user_id=u and cycle_start_date=cycle_date;
  for entry in select value from jsonb_array_elements(coalesce(p_draft->'itemOverrides','[]'::jsonb)) loop
    item_uuid:=nullif(entry->>'itemId','')::uuid; item_amount:=case when entry ? 'amount' then (entry->>'amount')::numeric else null end; excluded:=coalesce((entry->>'isExcluded')::boolean,false);
    if not exists(select 1 from public.financial_plan_items where id=item_uuid and user_id=u and plan_year=yr) or (not excluded and (item_amount is null or item_amount<0 or item_amount<>trunc(item_amount))) or (item_amount is not null and (item_amount<0 or item_amount<>trunc(item_amount))) then raise exception 'Enter valid bill overrides.'; end if;
    insert into public.financial_plan_item_overrides(user_id,cycle_start_date,item_id,planned_amount,is_excluded) values(u,cycle_date,item_uuid,item_amount,excluded);
  end loop;
 else raise exception 'Unknown Financial Plan operation.'; end if;
 result:=jsonb_build_object('id',u); insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
 return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;

revoke all on function public.fintrack_financial_plan_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_financial_plan_mutate(text,uuid,jsonb,uuid) to authenticated;

create or replace function public.replace_debt_schedule(p_action text, p_id uuid, p_draft jsonb, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=private.require_user(); debt uuid:=(p_draft->>'debtId')::uuid; balance numeric; pay integer; today date;
 m date; first_month date; next_month date; raw jsonb; target numeric; paid numeric; allocated numeric:=0;
 existing public.operation_requests; previous jsonb; result jsonb:=jsonb_build_object('id',debt);
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then
   if existing.action<>p_action or existing.payload is distinct from p_draft then raise exception 'Request already used.'; end if;
   return jsonb_build_object('result',existing.result,'data',public.get_finance_data());
 end if;
 select b.current_balance into balance from public.debts d join public.account_balances b on b.id=d.account_id and b.user_id=d.user_id
 where d.id=debt and d.user_id=u;
 if not found then raise exception 'Debt not found.'; end if;
 select coalesce(payday,25),timezone(time_zone,now())::date into pay,today from public.finance_settings where user_id=u and cycle_mode='pay_cycle';
 if pay is null then raise exception 'Choose a pay cycle first.'; end if;
 m:=date_trunc('month',today)::date;
 if private.effective_pay_start(u,m,pay)>today then m:=(m-interval '1 month')::date; end if;
 while private.effective_pay_start(u,(m+interval '1 month')::date,pay)<=today loop m:=(m+interval '1 month')::date; end loop;
 first_month:=m;
 select coalesce(jsonb_agg(jsonb_build_object('debtId',debt,'cycleStartDate',cycle_start_date,'amount',amount) order by cycle_start_date),'[]') into previous
 from public.debt_payment_plan_overrides where user_id=u and debt_id=debt;
 if balance is distinct from (p_draft->>'expectedBalance')::numeric or previous is distinct from p_draft->'previous' or to_char(m,'YYYY-MM') is distinct from p_draft->>'startMonth' then
   raise exception 'Schedule or balance changed. Reopen the schedule to review it.';
 end if;
 if p_action is distinct from 'replaceDebtSchedule' or jsonb_typeof(p_draft->'amounts') is distinct from 'array' then raise exception 'Invalid schedule.'; end if;
 delete from public.debt_payment_plan_overrides where user_id=u and debt_id=debt and cycle_start_date>=private.regular_pay_cycle_start(first_month,pay);
 for raw in select value from jsonb_array_elements(p_draft->'amounts') loop
   if allocated>=balance or jsonb_typeof(raw)<>'number' then raise exception 'Invalid schedule row.'; end if;
   target:=(raw#>>'{}')::numeric;
   if target<0 or target<>trunc(target) then raise exception 'Enter whole-rupiah targets.'; end if;
   next_month:=(m+interval '1 month')::date;
   select coalesce(sum(amount),0) into paid from public.financial_transactions where user_id=u and debt_id=debt and transaction_type='transfer'
     and transaction_date>=private.effective_pay_start(u,m,pay) and transaction_date<private.effective_pay_start(u,next_month,pay);
   allocated:=allocated+greatest(0,target-paid);
   insert into public.debt_payment_plan_overrides(user_id,debt_id,cycle_start_date,amount) values(u,debt,private.regular_pay_cycle_start(m,pay),target);
   m:=next_month;
 end loop;
 if allocated<>balance or balance<=0 then raise exception 'The remaining schedule must equal the current outstanding debt.'; end if;
 insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,p_draft,result);
 return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;
revoke all on function public.replace_debt_schedule(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.replace_debt_schedule(text,uuid,jsonb,uuid) to authenticated;
-- A distinct endpoint keeps newer clients from overwriting a single legacy template before migration.
create or replace function public.fintrack_annual_plan_mutate(p_action text,p_id uuid,p_draft jsonb,p_request_id uuid) returns jsonb
language sql security invoker set search_path='' as $$
 select public.fintrack_financial_plan_mutate(p_action,p_id,p_draft,p_request_id);
$$;
revoke all on function public.fintrack_annual_plan_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_annual_plan_mutate(text,uuid,jsonb,uuid) to authenticated;

-- Move the original implementation once. On a retry the public name may already be the wrapper.
do $$
begin
  if to_regprocedure('private.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid)') is null then
    alter function public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) set schema private;
  end if;
end;
$$;
revoke all on function private.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) from public,anon,authenticated;
create or replace function public.fintrack_contract_exit_mutate(p_action text,p_id uuid default null,p_draft jsonb default '{}',p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if p_action='saveDebtPaymentPlan' then raise exception 'Refresh FinTrack and save the full debt schedule.'; end if;
 return private.fintrack_contract_exit_mutate(p_action,p_id,p_draft,p_request_id);
end;
$$;
revoke all on function public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) to authenticated;
commit;
