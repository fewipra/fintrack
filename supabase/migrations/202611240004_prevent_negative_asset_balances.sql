-- Asset accounts represent real available funds. Ledger posts must not overdraw them.
begin;

create or replace function private.reject_negative_asset_balance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare account_type text; account_name text; available numeric;
begin
  select a.account_type,a.name,a.opening_balance + coalesce((
    select sum(e.signed_amount)
    from public.transaction_entries e
    where e.account_id=new.account_id and e.user_id=new.user_id and e.id is distinct from new.id
  ),0) into account_type,account_name,available
  from public.accounts a
  where a.id=new.account_id and a.user_id=new.user_id;

  if account_type='asset' and new.signed_amount < 0 and available + new.signed_amount < 0 then
    raise exception 'Insufficient balance in %.', account_name;
  end if;
  return new;
end;
$$;

drop trigger if exists transaction_entries_reject_negative_asset_balance on public.transaction_entries;
create trigger transaction_entries_reject_negative_asset_balance
before insert or update on public.transaction_entries
for each row execute function private.reject_negative_asset_balance();

commit;
