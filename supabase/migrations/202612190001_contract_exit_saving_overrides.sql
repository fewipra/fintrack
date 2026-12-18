-- Manual per-cycle Savings targets for Contract Exit Plan scenarios.
begin;

create table if not exists public.contract_exit_saving_overrides (
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_start_date date not null,
  amount numeric(18,0) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, cycle_start_date)
);

alter table public.contract_exit_saving_overrides enable row level security;
revoke all on public.contract_exit_saving_overrides from public, anon, authenticated;
grant select on public.contract_exit_saving_overrides to authenticated;
drop policy if exists owner_read on public.contract_exit_saving_overrides;
create policy owner_read on public.contract_exit_saving_overrides for select to authenticated
  using (user_id = auth.uid() and private.session_valid());

-- Keep bootstrap payload aligned with the latest Borrow/Debt schedule migration.
create or replace function public.get_finance_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb;
begin
 select jsonb_build_object(
  'accounts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',account_type,'subtype',account_subtype,'role',role,'parentAccountId',parent_account_id,'isGroup',is_group,'financialGroup',financial_group,'openingBalance',opening_balance,'icon',icon,'color',color) order by sort_order,created_at,id) from public.accounts where user_id=u),'[]'::jsonb),
  'categories',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',category_type,'icon',icon,'color',color,'isDefault',is_default,'isArchived',is_archived,'defaultAccountId',default_account_id,'defaultFundingAccountId',default_funding_account_id,'defaultInvestmentAccountId',default_investment_account_id) order by sort_order,created_at,id) from public.categories where user_id=u),'[]'::jsonb),
  'debts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'accountId',account_id,'providerName',provider_name,'type',debt_type,'dueDate',due_date,'monthlyPayment',monthly_payment) order by created_at,id) from public.debts where user_id=u),'[]'::jsonb),
  'transactions',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'type',f.transaction_type,'amount',f.amount,'date',f.transaction_date,'note',f.note,'categoryId',f.category_id,'debtId',f.debt_id,'debtActivity',f.debt_activity,'investmentActivity',f.investment_activity,'sourceAccountId',f.source_account_id,'destinationAccountId',f.destination_account_id,'accountLabel',case when src.id is not null and dest.id is not null then src.name||' → '||dest.name else coalesce(src.name,dest.name,'') end,'entries',(select jsonb_agg(jsonb_build_object('accountId',e.account_id,'signedAmount',e.signed_amount) order by e.id) from public.transaction_entries e where e.transaction_id=f.id and e.user_id=u)) order by f.transaction_date desc,f.created_at desc,f.id) from public.financial_transactions f left join public.accounts src on src.id=f.source_account_id left join public.accounts dest on dest.id=f.destination_account_id where f.user_id=u),'[]'::jsonb),
  'personalAssets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',asset_type,'marketValue',market_value,'liquidationValue',liquidation_value,'isLiquidatable',is_liquidatable,'status',status) order by created_at,id) from public.personal_assets where user_id=u),'[]'::jsonb),
  'exitPlan',(select jsonb_build_object('startMonth',to_char(p.start_month,'YYYY-MM'),'monthCount',p.month_count,'lastSalaryDefault',p.last_salary_default,'accountIds',coalesce((select jsonb_agg(account_id order by account_id) from public.exit_plan_accounts where user_id=u),'[]'::jsonb),'funds',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'openingBalance',opening_balance,'monthlyContribution',monthly_contribution) order by sort_order,created_at,id) from public.exit_plan_funds where user_id=u),'[]'::jsonb),'salaryOverrides',coalesce((select jsonb_agg(jsonb_build_object('month',to_char(month,'YYYY-MM'),'amount',amount) order by month) from public.exit_plan_salary_overrides where user_id=u),'[]'::jsonb)) from public.exit_plans p where p.user_id=u),
  'contractExitPlan',(select jsonb_build_object('contractEndDate',contract_end_date,'expectedSalary',expected_salary,'expectedSaving',expected_saving,'bpjsOpeningBalance',bpjs_opening_balance,'bpjsContribution',bpjs_contribution,'savingOverrides',coalesce((select jsonb_agg(jsonb_build_object('cycleStartDate',cycle_start_date,'amount',amount) order by cycle_start_date) from public.contract_exit_saving_overrides where user_id=u),'[]'::jsonb)) from public.contract_exit_plans where user_id=u),
  'debtPaymentPlans',coalesce((select jsonb_agg(jsonb_build_object('debtId',debt_id,'cycleStartDate',cycle_start_date,'amount',amount) order by cycle_start_date,debt_id) from public.debt_payment_plan_overrides where user_id=u),'[]'::jsonb),
  'debtScheduleReviewIds',coalesce((select jsonb_agg(debt_id order by debt_id) from public.debt_schedule_reviews where user_id=u),'[]'::jsonb),
  'financialPlans',coalesce((select jsonb_agg(jsonb_build_object('year',p.plan_year,'startCycleDate',p.start_cycle_date,'endCycleDate',p.end_cycle_date,'incomeCategoryId',p.income_category_id,'expectedIncome',p.expected_income,'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'amount',i.planned_amount,'sortOrder',i.sort_order,'overrideOnly',i.override_only) order by i.sort_order,i.created_at,id) from public.financial_plan_items i where i.user_id=u and i.plan_year=p.plan_year),'[]'::jsonb),'cycleOverrides',coalesce((select jsonb_agg(jsonb_build_object('cycleStartDate',o.cycle_start_date,'expectedIncome',o.expected_income,'itemOverrides',coalesce((select jsonb_agg(jsonb_build_object('itemId',io.item_id,'amount',io.planned_amount,'isExcluded',io.is_excluded) order by io.item_id) from public.financial_plan_item_overrides io where io.user_id=u and io.cycle_start_date=o.cycle_start_date),'[]'::jsonb)) order by o.cycle_start_date) from public.financial_plan_cycle_overrides o where o.user_id=u and o.plan_year=p.plan_year),'[]'::jsonb)) order by p.plan_year) from public.financial_plans p where p.user_id=u),'[]'::jsonb),
  'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured,'cycleStarts',coalesce((select jsonb_object_agg(to_char(a.nominal_month,'YYYY-MM'),a.effective_start) from public.pay_cycle_adjustments a where a.user_id=u and s.cycle_mode='pay_cycle' and a.payday=s.payday),'{}'::jsonb)),
  'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
 ) into result from public.finance_settings s where s.user_id=u;
 if result is null then raise exception 'Your workspace has not been initialized.'; end if;
 return result || jsonb_build_object('financialPlan', result->'financialPlans'->0);
end;
$$;

-- The annual-plan migration wraps the original Contract Exit RPC in private.
-- Handle the new action here and delegate all existing actions unchanged.
create or replace function public.fintrack_contract_exit_mutate(p_action text,p_id uuid default null,p_draft jsonb default '{}',p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.require_user(); existing public.operation_requests; cycle_date date; target_amount numeric; default_amount numeric; result jsonb;
begin
 if p_action <> 'setContractExitSavingOverride' then
  return private.fintrack_contract_exit_mutate(p_action,p_id,p_draft,p_request_id);
 end if;

 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then return jsonb_build_object('result',existing.result,'data',public.get_finance_data()); end if;

 cycle_date:=nullif(p_draft->>'cycleStartDate','')::date;
 target_amount:=(p_draft->>'amount')::numeric;
 select expected_saving into default_amount from public.contract_exit_plans where user_id=u for update;
 if default_amount is null then raise exception 'Save a Contract Exit Plan before adjusting a Savings target.'; end if;
 if cycle_date is null or target_amount is null or target_amount < 0 or target_amount <> trunc(target_amount) then
  raise exception 'Enter a non-negative whole-rupiah Savings target.';
 end if;

 if target_amount = default_amount then
  delete from public.contract_exit_saving_overrides where user_id=u and cycle_start_date=cycle_date;
 else
  insert into public.contract_exit_saving_overrides(user_id,cycle_start_date,amount) values(u,cycle_date,target_amount)
  on conflict(user_id,cycle_start_date) do update set amount=excluded.amount,updated_at=now();
 end if;
 result:=jsonb_build_object('id',u);
 insert into public.operation_requests(user_id,request_id,action,payload,result)
 values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
 return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;

revoke all on function public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_contract_exit_mutate(text,uuid,jsonb,uuid) to authenticated;
commit;
