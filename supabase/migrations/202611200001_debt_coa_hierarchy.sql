-- FinTrack: turn the existing Debt parent into a three-level chart of accounts.
begin;

create or replace function private.ensure_debt_type_group(p_user uuid, p_type text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare root_id uuid; group_id uuid; group_name text;
begin
  if p_type not in ('credit_card','paylater','personal_loan','installment','personal_debt') then
    raise exception 'Invalid debt type group.';
  end if;
  root_id:=private.ensure_debt_group(p_user);
  group_name:=case p_type
    when 'credit_card' then 'Credit Card'
    when 'paylater' then 'PayLater'
    when 'personal_loan' then 'Personal Loan'
    when 'installment' then 'Installment'
    when 'personal_debt' then 'Personal Debt'
  end;
  insert into public.accounts(user_id,name,account_type,account_subtype,role,parent_account_id,opening_balance,icon,color,is_group,sort_order)
  values(p_user,group_name,'liability','debt_group','debt_type_' || p_type,root_id,0,'landmark','rose',true,910)
  on conflict(user_id,role) do update set name=excluded.name,parent_account_id=root_id,is_group=true,opening_balance=0
  returning id into group_id;
  return group_id;
end;
$$;

create or replace function private.assign_debt_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare type_name text;
begin
  -- Root and type accounts are system-owned aggregation nodes. They are allowed
  -- to be touched by the idempotent ensure_* helpers, but not repurposed through
  -- the general account editor (which changes one of the protected attributes).
  if tg_op = 'UPDATE' and old.is_group and (
    new.name is distinct from old.name or
    new.account_type is distinct from old.account_type or
    new.account_subtype is distinct from old.account_subtype or
    new.role is distinct from old.role or
    new.opening_balance is distinct from old.opening_balance or
    new.icon is distinct from old.icon or
    new.color is distinct from old.color
  ) then
    raise exception 'Debt group accounts are managed automatically.';
  end if;

  if new.is_group then
    new.opening_balance:=0;
    if new.role='debt_root' then
      new.parent_account_id:=null;
    elsif new.role like 'debt_type_%' then
      type_name:=substr(new.role,length('debt_type_')+1);
      new.parent_account_id:=private.ensure_debt_group(new.user_id);
      new.account_type:='liability';
      new.account_subtype:='debt_group';
      new.name:=case type_name
        when 'credit_card' then 'Credit Card'
        when 'paylater' then 'PayLater'
        when 'personal_loan' then 'Personal Loan'
        when 'installment' then 'Installment'
        when 'personal_debt' then 'Personal Debt'
        else new.name
      end;
    else
      new.parent_account_id:=null;
    end if;
  elsif new.account_type='liability' and new.account_subtype in ('credit_card','paylater','personal_loan','installment','personal_debt') then
    new.parent_account_id:=private.ensure_debt_type_group(new.user_id,new.account_subtype);
  end if;
  return new;
end;
$$;

-- The parent pointers are structural: a root has no parent, a type group belongs
-- to the root, and debt leaves belong to their matching type group. Prevent a
-- manual re-parent even if a future account editor exposes this column.
create or replace function private.prevent_manual_debt_group_reparent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.is_group and new.parent_account_id is distinct from old.parent_account_id then
    raise exception 'Debt group accounts are managed automatically.';
  end if;
  return new;
end;
$$;

drop trigger if exists accounts_prevent_manual_debt_group_reparent on public.accounts;
create trigger accounts_prevent_manual_debt_group_reparent
before update on public.accounts
for each row execute function private.prevent_manual_debt_group_reparent();

-- Re-parent every existing debt leaf under its own type group. Ledger rows retain
-- their leaf account IDs, so balances and history remain unchanged.
do $$
declare debt_row record; group_id uuid;
begin
  for debt_row in select user_id,account_id,debt_type from public.debts loop
    group_id:=private.ensure_debt_type_group(debt_row.user_id,debt_row.debt_type);
    update public.accounts set parent_account_id=group_id
      where id=debt_row.account_id and user_id=debt_row.user_id;
  end loop;
end;
$$;

commit;
