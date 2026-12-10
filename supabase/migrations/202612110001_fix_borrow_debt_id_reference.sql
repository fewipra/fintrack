-- Repair the Borrow RPC for databases that ran the first Borrow migration.
-- The explicit aliases avoid a PL/pgSQL conflict with the local debt_id variable.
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
