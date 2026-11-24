-- FinTrack: personal assets and one saved Exit Plan per user.
begin;

create table public.personal_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  asset_type text not null check (asset_type in ('vehicle','gadget','other')),
  market_value numeric(18,0) not null check (market_value >= 0),
  liquidation_value numeric(18,0) not null check (liquidation_value >= 0 and liquidation_value <= market_value),
  is_liquidatable boolean not null default false,
  status text not null default 'active' check (status in ('active','disposed')),
  created_at timestamptz not null default now(),
  unique(id,user_id)
);

create table public.exit_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  start_month date not null check (extract(day from start_month) = 1),
  month_count integer not null check (month_count between 1 and 60),
  last_salary_default numeric(18,0) not null default 0 check (last_salary_default >= 0),
  updated_at timestamptz not null default now()
);
create table public.exit_plan_accounts (
  user_id uuid not null references public.exit_plans(user_id) on delete cascade,
  account_id uuid not null,
  primary key (user_id,account_id),
  foreign key (account_id,user_id) references public.accounts(id,user_id) on delete cascade
);
create table public.exit_plan_funds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.exit_plans(user_id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  opening_balance numeric(18,0) not null default 0 check (opening_balance >= 0),
  monthly_contribution numeric(18,0) not null default 0 check (monthly_contribution >= 0),
  sort_order integer not null default 1000,
  created_at timestamptz not null default now(),
  unique(id,user_id)
);
create table public.exit_plan_salary_overrides (
  user_id uuid not null references public.exit_plans(user_id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount numeric(18,0) not null check (amount >= 0),
  primary key(user_id,month)
);

do $$
declare t text;
begin
  foreach t in array array['personal_assets','exit_plans','exit_plan_accounts','exit_plan_funds','exit_plan_salary_overrides'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy owner_read on public.%I for select to authenticated using (user_id = auth.uid() and private.session_valid())',t);
  end loop;
end;
$$;

create or replace function public.get_finance_data() returns jsonb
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
    'personalAssets', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',asset_type,'marketValue',market_value,'liquidationValue',liquidation_value,'isLiquidatable',is_liquidatable,'status',status) order by created_at,id) from public.personal_assets where user_id=u),'[]'::jsonb),
    'exitPlan', (select jsonb_build_object(
      'startMonth',to_char(p.start_month,'YYYY-MM'),'monthCount',p.month_count,'lastSalaryDefault',p.last_salary_default,
      'accountIds',coalesce((select jsonb_agg(account_id order by account_id) from public.exit_plan_accounts where user_id=u),'[]'::jsonb),
      'funds',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'openingBalance',opening_balance,'monthlyContribution',monthly_contribution) order by sort_order,created_at,id) from public.exit_plan_funds where user_id=u),'[]'::jsonb),
      'salaryOverrides',coalesce((select jsonb_agg(jsonb_build_object('month',to_char(month,'YYYY-MM'),'amount',amount) order by month) from public.exit_plan_salary_overrides where user_id=u),'[]'::jsonb)
    ) from public.exit_plans p where p.user_id=u),
    'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured),
    'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),
    'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,
    'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
  ) into result from public.finance_settings s where s.user_id=u;
  if result is null then raise exception 'Your workspace has not been initialized.'; end if;
  return result;
end;
$$;

create function public.fintrack_assets_mutate(p_action text, p_id uuid default null, p_draft jsonb default '{}', p_request_id uuid default gen_random_uuid()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user(); result jsonb:='{}'; existing public.operation_requests; out_id uuid:=p_id;
  v_name text; v_type text; market numeric; liquidation numeric; v_status text; entry jsonb; source_account uuid;
  start_value text; start_month date; month_count integer; salary numeric; order_no integer:=0;
begin
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select * into existing from public.operation_requests where user_id=u and request_id=p_request_id;
  if found then
    if existing.action<>p_action or existing.payload<>jsonb_build_object('id',p_id,'draft',p_draft) then raise exception 'Request identifier was reused for a different operation.'; end if;
    return jsonb_build_object('result',existing.result,'data',public.get_finance_data());
  end if;
  if p_action in ('createPersonalAsset','updatePersonalAsset') then
    v_name:=btrim(p_draft->>'name'); v_type:=p_draft->>'type'; market:=(p_draft->>'marketValue')::numeric; liquidation:=(p_draft->>'liquidationValue')::numeric; v_status:=coalesce(p_draft->>'status','active');
    if v_name is null or v_name='' or v_type not in ('vehicle','gadget','other') or market is null or liquidation is null or market<0 or liquidation<0 or liquidation>market or market<>trunc(market) or liquidation<>trunc(liquidation) then raise exception 'Enter a valid asset name, type, market value, and liquidation value.'; end if;
    if v_status not in ('active','disposed') then raise exception 'Invalid asset status.'; end if;
    if p_action='createPersonalAsset' then
      insert into public.personal_assets(user_id,name,asset_type,market_value,liquidation_value,is_liquidatable,status) values(u,v_name,v_type,market,liquidation,coalesce((p_draft->>'isLiquidatable')::boolean,false),v_status) returning id into out_id;
    else
      update public.personal_assets set name=v_name,asset_type=v_type,market_value=market,liquidation_value=liquidation,is_liquidatable=coalesce((p_draft->>'isLiquidatable')::boolean,false),status=v_status where id=p_id and user_id=u;
      if not found then raise exception 'Asset not found.'; end if;
    end if;
  elsif p_action='disposePersonalAsset' then
    update public.personal_assets set status='disposed' where id=p_id and user_id=u;
    if not found then raise exception 'Asset not found.'; end if;
  elsif p_action='deletePersonalAsset' then
    delete from public.personal_assets where id=p_id and user_id=u;
    if not found then raise exception 'Asset not found.'; end if;
  elsif p_action='saveExitPlan' then
    start_value:=p_draft->>'startMonth'; month_count:=(p_draft->>'monthCount')::integer; salary:=(p_draft->>'lastSalaryDefault')::numeric;
    if start_value !~ '^\d{4}-\d{2}$' then raise exception 'Choose a valid starting month.'; end if;
    start_month:=to_date(start_value || '-01','YYYY-MM-DD');
    if month_count is null or month_count<1 or month_count>60 or salary is null or salary<0 or salary<>trunc(salary) then raise exception 'Enter a valid timeline and whole-rupiah Last Salary.'; end if;
    insert into public.exit_plans(user_id,start_month,month_count,last_salary_default) values(u,start_month,month_count,salary)
      on conflict(user_id) do update set start_month=excluded.start_month,month_count=excluded.month_count,last_salary_default=excluded.last_salary_default,updated_at=now();
    delete from public.exit_plan_accounts where user_id=u;
    for entry in select value from jsonb_array_elements(coalesce(p_draft->'accountIds','[]'::jsonb)) loop
      source_account:=nullif(entry #>> '{}','')::uuid;
      if not exists(select 1 from public.accounts where id=source_account and user_id=u and account_type='asset') then raise exception 'Exit Plan can only use your asset accounts.'; end if;
      insert into public.exit_plan_accounts(user_id,account_id) values(u,source_account) on conflict do nothing;
    end loop;
    delete from public.exit_plan_funds where user_id=u;
    order_no:=0;
    for entry in select value from jsonb_array_elements(coalesce(p_draft->'funds','[]'::jsonb)) loop
      v_name:=btrim(entry->>'name'); market:=(entry->>'openingBalance')::numeric; liquidation:=(entry->>'monthlyContribution')::numeric;
      if v_name is null or v_name='' or market is null or liquidation is null or market<0 or liquidation<0 or market<>trunc(market) or liquidation<>trunc(liquidation) then raise exception 'Each fund needs a name and non-negative whole-rupiah values.'; end if;
      order_no:=order_no+1;
      insert into public.exit_plan_funds(user_id,name,opening_balance,monthly_contribution,sort_order) values(u,v_name,market,liquidation,order_no);
    end loop;
    delete from public.exit_plan_salary_overrides where user_id=u;
    for entry in select value from jsonb_array_elements(coalesce(p_draft->'salaryOverrides','[]'::jsonb)) loop
      start_value:=entry->>'month'; salary:=(entry->>'amount')::numeric;
      if start_value !~ '^\d{4}-\d{2}$' or salary is null or salary<0 or salary<>trunc(salary) then raise exception 'Invalid Last Salary override.'; end if;
      insert into public.exit_plan_salary_overrides(user_id,month,amount) values(u,to_date(start_value || '-01','YYYY-MM-DD'),salary);
    end loop;
  else raise exception 'Unknown asset or Exit Plan operation.'; end if;
  result:=result || jsonb_build_object('id',out_id);
  insert into public.operation_requests(user_id,request_id,action,payload,result) values(u,p_request_id,p_action,jsonb_build_object('id',p_id,'draft',p_draft),result);
  return jsonb_build_object('result',result,'data',public.get_finance_data());
end;
$$;

revoke all on function public.fintrack_assets_mutate(text,uuid,jsonb,uuid) from public,anon;
grant execute on function public.fintrack_assets_mutate(text,uuid,jsonb,uuid) to authenticated;
commit;
