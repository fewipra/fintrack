-- User-initiated reset: keep the account, profile, account structure, categories,
-- debt definitions, and settings. Remove only the user's posted transaction history.
begin;

create or replace function public.reset_fintrack_transactions(p_confirmation text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid:=private.require_user(); removed_count integer;
begin
  if p_confirmation <> 'DELETE' then raise exception 'Type DELETE to confirm this reset.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  select count(*) into removed_count from public.financial_transactions where user_id=u;
  delete from public.financial_transactions where user_id=u;
  return jsonb_build_object('deletedTransactions',removed_count);
end;
$$;

revoke all on function public.reset_fintrack_transactions(text) from public, anon;
grant execute on function public.reset_fintrack_transactions(text) to authenticated;
commit;
