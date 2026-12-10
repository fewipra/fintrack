-- FinTrack: record borrowed funds as an asset inflow and a debt increase.
begin;

alter table public.financial_transactions
  add column if not exists debt_activity text check (debt_activity in ('borrow','payment'));

-- Every historical debt-linked transfer was a payment before this feature.
update public.financial_transactions
set debt_activity='payment'
where transaction_type='transfer' and debt_id is not null and debt_activity is null;

create table if not exists public.debt_schedule_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,debt_id)
);
alter table public.debt_schedule_reviews enable row level security;

-- Keep the bootstrap payload complete so browser state always follows the server.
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
  'contractExitPlan',(select jsonb_build_object('contractEndDate',contract_end_date,'expectedSalary',expected_salary,'expectedSaving',expected_saving,'bpjsOpeningBalance',bpjs_opening_balance,'bpjsContribution',bpjs_contribution) from public.contract_exit_plans where user_id=u),
  'debtPaymentPlans',coalesce((select jsonb_agg(jsonb_build_object('debtId',debt_id,'cycleStartDate',cycle_start_date,'amount',amount) order by cycle_start_date,debt_id) from public.debt_payment_plan_overrides where user_id=u),'[]'::jsonb),
  'debtScheduleReviewIds',coalesce((select jsonb_agg(debt_id order by debt_id) from public.debt_schedule_reviews where user_id=u),'[]'::jsonb),
  'financialPlans',coalesce((select jsonb_agg(jsonb_build_object('year',p.plan_year,'startCycleDate',p.start_cycle_date,'endCycleDate',p.end_cycle_date,'incomeCategoryId',p.income_category_id,'expectedIncome',p.expected_income,'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'amount',i.planned_amount,'sortOrder',i.sort_order,'overrideOnly',i.override_only) order by i.sort_order,i.created_at,i.id) from public.financial_plan_items i where i.user_id=u and i.plan_year=p.plan_year),'[]'::jsonb),'cycleOverrides',coalesce((select jsonb_agg(jsonb_build_object('cycleStartDate',o.cycle_start_date,'expectedIncome',o.expected_income,'itemOverrides',coalesce((select jsonb_agg(jsonb_build_object('itemId',io.item_id,'amount',io.planned_amount,'isExcluded',io.is_excluded) order by io.item_id) from public.financial_plan_item_overrides io where io.user_id=u and io.cycle_start_date=o.cycle_start_date),'[]'::jsonb)) order by o.cycle_start_date) from public.financial_plan_cycle_overrides o where o.user_id=u and o.plan_year=p.plan_year),'[]'::jsonb)) order by p.plan_year) from public.financial_plans p where p.user_id=u),'[]'::jsonb),
  'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured,'cycleStarts',coalesce((select jsonb_object_agg(to_char(a.nominal_month,'YYYY-MM'),a.effective_start) from public.pay_cycle_adjustments a where a.user_id=u and s.cycle_mode='pay_cycle' and a.payday=s.payday),'{}'::jsonb)),
  'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
 ) into result from public.finance_settings s where s.user_id=u;
 if result is null then raise exception 'Your workspace has not been initialized.'; end if; return result || jsonb_build_object('financialPlan', result->'financialPlans'->0);
end;
$$;

create or replace function public.fintrack_borrow_mutate(p_action text, p_id uuid default null, p_draft jsonb default '{}', p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.require_user(); existing public.operation_requests; txn uuid:=coalesce(p_id,gen_random_uuid()); debt public.debts; destination public.accounts; old_debt uuid; target_debt_id uuid; debt_account uuid; amount numeric:=(p_draft->>'amount')::numeric; dt date:=(p_draft->>'date')::date; name text; kind text; due date; monthly numeric; result jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then
   if existing.action<>p_action or existing.payload<>jsonb_build_object('id',p_id,'draft',p_draft) then raise exception 'Request identifier was reused for a different operation.'; end if;
   return jsonb_build_object('result',existing.result,'data',public.get_finance_data());
 end if;
 if p_action='deleteBorrowDebt' then
   select transaction_row.debt_id into old_debt from public.financial_transactions transaction_row where transaction_row.id=p_id and transaction_row.user_id=u and transaction_row.debt_activity='borrow';
   if not found then raise exception 'Borrowing transaction not found.'; end if;
   delete from public.financial_transactions where id=p_id and user_id=u;
   insert into public.debt_schedule_reviews(user_id,debt_id) values(u,old_debt) on conflict(user_id,debt_id) do update set created_at=now();
   result:=jsonb_build_object('id',p_id);
 else
   if p_action not in ('borrowDebt','updateBorrowDebt') or amount is null or amount<=0 or amount<>trunc(amount) or dt is null then raise exception 'Enter a positive whole-rupiah amount and date.'; end if;
   select * into destination from public.accounts where id=nullif(p_draft->>'toAccountId','')::uuid and user_id=u;
   if not found or destination.account_type<>'asset' or destination.is_group then raise exception 'Choose an individual asset account to receive the loan.'; end if;
   if p_action='updateBorrowDebt' then
     select transaction_row.debt_id into old_debt from public.financial_transactions transaction_row where transaction_row.id=p_id and transaction_row.user_id=u and transaction_row.debt_activity='borrow';
     if not found then raise exception 'Borrowing transaction not found.'; end if;
     target_debt_id:=coalesce(nullif(p_draft->>'debtId','')::uuid,old_debt);
     delete from public.financial_transactions where id=p_id and user_id=u;
   else
     target_debt_id:=nullif(p_draft->>'debtId','')::uuid;
   end if;
   if target_debt_id is null then
     name:=btrim(p_draft->'newDebt'->>'providerName'); kind:=p_draft->'newDebt'->>'type'; due:=nullif(p_draft->'newDebt'->>'dueDate','')::date; monthly:=nullif(p_draft->'newDebt'->>'monthlyPayment','')::numeric;
     if name is null or name='' or kind not in ('credit_card','paylater','personal_loan','installment','personal_debt') or (monthly is not null and (monthly<0 or monthly<>trunc(monthly))) then raise exception 'Enter a valid name, debt type, and optional monthly payment.'; end if;
     insert into public.accounts(user_id,name,account_type,account_subtype,opening_balance,icon,color) values(u,name,'liability',kind,0,'bank-card','rose') returning id into debt_account;
     insert into public.debts(user_id,account_id,provider_name,debt_type,due_date,monthly_payment,schedule_anchor) values(u,debt_account,name,kind,due,monthly,due) returning id into target_debt_id;
   end if;
   select * into debt from public.debts where id=target_debt_id and user_id=u;
   if not found then raise exception 'Debt not found.'; end if;
   insert into public.financial_transactions(id,user_id,transaction_type,amount,transaction_date,note,debt_id,debt_activity,source_account_id,destination_account_id)
   values(txn,u,'transfer',amount,dt,nullif(btrim(p_draft->>'note'),''),debt.id,'borrow',debt.account_id,destination.id);
   insert into public.transaction_entries(user_id,transaction_id,account_id,signed_amount) values (u,txn,debt.account_id,amount),(u,txn,destination.id,amount);
   insert into public.debt_schedule_reviews(user_id,debt_id) values(u,debt.id) on conflict(user_id,debt_id) do update set created_at=now();
   if old_debt is not null and old_debt<>debt.id then insert into public.debt_schedule_reviews(user_id,debt_id) values(u,old_debt) on conflict(user_id,debt_id) do update set created_at=now(); end if;
   result:=jsonb_build_object('id',txn);
 end if;
 insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
 return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;
revoke all on function public.fintrack_borrow_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_borrow_mutate(text,uuid,jsonb,uuid) to authenticated;

-- Saving a complete schedule is the explicit acknowledgement that clears the warning.
create or replace function public.replace_debt_schedule(p_action text, p_id uuid, p_draft jsonb, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.require_user(); debt uuid:=(p_draft->>'debtId')::uuid; balance numeric; pay integer; today date; m date; first_month date; next_month date; raw jsonb; target numeric; paid numeric; allocated numeric:=0; existing public.operation_requests; previous jsonb; result jsonb:=jsonb_build_object('id',debt);
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,0)); select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
 if found then if existing.action<>p_action or existing.payload is distinct from p_draft then raise exception 'Request already used.'; end if; return jsonb_build_object('result',existing.result,'data',public.get_finance_data()); end if;
 select b.current_balance into balance from public.debts d join public.account_balances b on b.id=d.account_id and b.user_id=d.user_id where d.id=debt and d.user_id=u;
 if not found then raise exception 'Debt not found.'; end if; select coalesce(payday,25),timezone(time_zone,now())::date into pay,today from public.finance_settings where user_id=u and cycle_mode='pay_cycle'; if pay is null then raise exception 'Choose a pay cycle first.'; end if;
 m:=date_trunc('month',today)::date; if private.effective_pay_start(u,m,pay)>today then m:=(m-interval '1 month')::date; end if; while private.effective_pay_start(u,(m+interval '1 month')::date,pay)<=today loop m:=(m+interval '1 month')::date; end loop; first_month:=m;
 select coalesce(jsonb_agg(jsonb_build_object('debtId',debt,'cycleStartDate',cycle_start_date,'amount',amount) order by cycle_start_date),'[]') into previous from public.debt_payment_plan_overrides where user_id=u and debt_id=debt;
 if balance is distinct from (p_draft->>'expectedBalance')::numeric or previous is distinct from p_draft->'previous' or to_char(m,'YYYY-MM') is distinct from p_draft->>'startMonth' then raise exception 'Schedule or balance changed. Reopen the schedule to review it.'; end if;
 if p_action is distinct from 'replaceDebtSchedule' or jsonb_typeof(p_draft->'amounts') is distinct from 'array' then raise exception 'Invalid schedule.'; end if;
 delete from public.debt_payment_plan_overrides where user_id=u and debt_id=debt and cycle_start_date>=private.regular_pay_cycle_start(first_month,pay);
 for raw in select value from jsonb_array_elements(p_draft->'amounts') loop
   if allocated>=balance or jsonb_typeof(raw)<>'number' then raise exception 'Invalid schedule row.'; end if; target:=(raw#>>'{}')::numeric; if target<0 or target<>trunc(target) then raise exception 'Enter whole-rupiah targets.'; end if; next_month:=(m+interval '1 month')::date;
   select coalesce(sum(amount),0) into paid from public.financial_transactions where user_id=u and debt_id=debt and transaction_type='transfer' and debt_activity is distinct from 'borrow' and transaction_date>=private.effective_pay_start(u,m,pay) and transaction_date<private.effective_pay_start(u,next_month,pay);
   allocated:=allocated+greatest(0,target-paid); insert into public.debt_payment_plan_overrides(user_id,debt_id,cycle_start_date,amount) values(u,debt,private.regular_pay_cycle_start(m,pay),target); m:=next_month;
 end loop;
 if allocated<>balance or balance<=0 then raise exception 'The remaining schedule must equal the current outstanding debt.'; end if;
 delete from public.debt_schedule_reviews where user_id=u and debt_id=debt;
 insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,p_draft,result); return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;
revoke all on function public.replace_debt_schedule(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.replace_debt_schedule(text,uuid,jsonb,uuid) to authenticated;
commit;
