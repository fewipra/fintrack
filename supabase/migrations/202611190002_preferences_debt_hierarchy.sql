-- FinTrack: persisted UI preferences and a non-posting parent account for debt.
begin;

alter table public.profiles
  add column if not exists theme_preference text not null default 'light' check (theme_preference in ('light','dark','system')),
  add column if not exists locale text not null default 'en' check (locale in ('en','id'));

alter table public.accounts
  add column if not exists parent_account_id uuid,
  add column if not exists is_group boolean not null default false;

alter table public.accounts
  add constraint accounts_parent_owner_fk foreign key (parent_account_id,user_id)
  references public.accounts(id,user_id) deferrable initially immediate;

create index if not exists accounts_parent_account_idx on public.accounts(user_id,parent_account_id);

create or replace function private.ensure_debt_group(p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare group_id uuid;
begin
  insert into public.accounts(user_id,name,account_type,account_subtype,role,opening_balance,icon,color,is_group,sort_order)
  values(p_user,'Debt','liability','debt_group','debt_root',0,'landmark','rose',true,900)
  on conflict(user_id,role) do update set is_group=true, parent_account_id=null
  returning id into group_id;
  return group_id;
end;
$$;

create or replace function private.assign_debt_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.account_type='liability' and new.account_subtype in ('credit_card','paylater','personal_loan','installment','personal_debt') and not new.is_group and new.parent_account_id is null then
    new.parent_account_id:=private.ensure_debt_group(new.user_id);
  end if;
  if new.is_group then
    new.opening_balance:=0;
    new.parent_account_id:=null;
  end if;
  return new;
end;
$$;

drop trigger if exists accounts_assign_debt_parent on public.accounts;
create trigger accounts_assign_debt_parent before insert or update on public.accounts
for each row execute function private.assign_debt_parent();

create or replace function private.reject_group_posting() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.accounts where id=new.account_id and user_id=new.user_id and is_group) then
    raise exception 'A group account cannot receive ledger entries.';
  end if;
  return new;
end;
$$;

drop trigger if exists transaction_entries_reject_group_posting on public.transaction_entries;
create trigger transaction_entries_reject_group_posting before insert or update on public.transaction_entries
for each row execute function private.reject_group_posting();

create or replace function private.prevent_group_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.is_group then raise exception 'Debt group accounts are managed automatically.'; end if;
  return old;
end;
$$;

drop trigger if exists accounts_prevent_group_delete on public.accounts;
create trigger accounts_prevent_group_delete before delete on public.accounts
for each row execute function private.prevent_group_delete();

-- Re-parent existing individual debt accounts without touching opening balances or entries.
do $$
declare owner_id uuid; group_id uuid;
begin
  for owner_id in select distinct user_id from public.debts loop
    group_id:=private.ensure_debt_group(owner_id);
    update public.accounts set parent_account_id=group_id
      where user_id=owner_id and id in (select account_id from public.debts where user_id=owner_id) and parent_account_id is null;
  end loop;
end;
$$;

create or replace function public.update_fintrack_preferences(p_theme text, p_locale text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user();
begin
  if p_theme not in ('light','dark','system') or p_locale not in ('en','id') then raise exception 'Invalid appearance preferences.'; end if;
  update public.profiles set theme_preference=p_theme,locale=p_locale where id=u;
  return jsonb_build_object('theme',p_theme,'locale',p_locale);
end;
$$;

create or replace function public.bootstrap_fintrack(p_timezone text default 'UTC') returns jsonb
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
  return jsonb_build_object('name',p.display_name,'onboardingStep',p.onboarding_step,'onboardingCompleted',p.onboarding_completed_at is not null,'theme',p.theme_preference,'locale',p.locale);
end;
$$;

create or replace function public.get_finance_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user(); result jsonb;
begin
  select jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',account_type,'subtype',account_subtype,'role',role,'parentAccountId',parent_account_id,'isGroup',is_group,'openingBalance',opening_balance,'icon',icon,'color',color) order by sort_order,created_at,id) from public.accounts where user_id=u),'[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',category_type,'icon',icon,'color',color,'isDefault',is_default,'isArchived',is_archived,'defaultAccountId',default_account_id,'defaultFundingAccountId',default_funding_account_id,'defaultInvestmentAccountId',default_investment_account_id) order by sort_order,created_at,id) from public.categories where user_id=u),'[]'::jsonb),
    'debts', coalesce((select jsonb_agg(jsonb_build_object('id',id,'accountId',account_id,'providerName',provider_name,'type',debt_type,'dueDate',due_date,'monthlyPayment',monthly_payment) order by created_at,id) from public.debts where user_id=u),'[]'::jsonb),
    'transactions', coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'type',f.transaction_type,'amount',f.amount,'date',f.transaction_date,'note',f.note,'categoryId',f.category_id,'debtId',f.debt_id,'investmentActivity',f.investment_activity,'sourceAccountId',f.source_account_id,'destinationAccountId',f.destination_account_id,'accountLabel',case when src.id is not null and dest.id is not null then src.name || ' → ' || dest.name else coalesce(src.name,dest.name,'') end,'entries',(select jsonb_agg(jsonb_build_object('accountId',e.account_id,'signedAmount',e.signed_amount) order by e.id) from public.transaction_entries e where e.transaction_id=f.id and e.user_id=u)) order by f.transaction_date desc,f.created_at desc,f.id) from public.financial_transactions f left join public.accounts src on src.id=f.source_account_id left join public.accounts dest on dest.id=f.destination_account_id where f.user_id=u),'[]'::jsonb),
    'personalAssets', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'type',asset_type,'marketValue',market_value,'liquidationValue',liquidation_value,'isLiquidatable',is_liquidatable,'status',status) order by created_at,id) from public.personal_assets where user_id=u),'[]'::jsonb),
    'exitPlan', (select jsonb_build_object('startMonth',to_char(p.start_month,'YYYY-MM'),'monthCount',p.month_count,'lastSalaryDefault',p.last_salary_default,'accountIds',coalesce((select jsonb_agg(account_id order by account_id) from public.exit_plan_accounts where user_id=u),'[]'::jsonb),'funds',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'openingBalance',opening_balance,'monthlyContribution',monthly_contribution) order by sort_order,created_at,id) from public.exit_plan_funds where user_id=u),'[]'::jsonb),'salaryOverrides',coalesce((select jsonb_agg(jsonb_build_object('month',to_char(month,'YYYY-MM'),'amount',amount) order by month) from public.exit_plan_salary_overrides where user_id=u),'[]'::jsonb)) from public.exit_plans p where p.user_id=u),
    'settings',jsonb_build_object('cycleMode',s.cycle_mode,'payday',s.payday,'isConfigured',s.is_configured),'referenceDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'budgets','[]'::jsonb,'budgetReallocations','[]'::jsonb,'budgetCycle',jsonb_build_object('startDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'),'endDate',to_char(timezone(s.time_zone,now()),'YYYY-MM-DD'))
  ) into result from public.finance_settings s where s.user_id=u;
  if result is null then raise exception 'Your workspace has not been initialized.'; end if;
  return result;
end;
$$;

revoke all on function public.update_fintrack_preferences(text,text) from public,anon;
grant execute on function public.update_fintrack_preferences(text,text) to authenticated;
commit;
