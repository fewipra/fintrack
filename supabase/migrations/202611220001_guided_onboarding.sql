-- FinTrack: resumable five-step setup, product tour, and contextual tips.
begin;

alter table public.profiles
  drop constraint if exists profiles_onboarding_step_check,
  add constraint profiles_onboarding_step_check check (onboarding_step between 1 and 5),
  add column if not exists product_tour_status text not null default 'not_started' check (product_tour_status in ('not_started','in_progress','completed','skipped')),
  add column if not exists product_tour_step integer not null default 0 check (product_tour_step between 0 and 4),
  add column if not exists dismissed_product_tips jsonb not null default '[]'::jsonb check (jsonb_typeof(dismissed_product_tips) = 'array');

-- Do not interrupt people who had already completed the older setup flow.
-- They can still use "Replay quick tour" from Settings at any time.
update public.profiles
set product_tour_status = 'skipped', product_tour_step = 0
where onboarding_completed_at is not null
  and product_tour_status = 'not_started';

create or replace function public.get_fintrack_user_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.require_user(); p public.profiles;
begin
  select * into p from public.profiles where id=u;
  if not found then raise exception 'Your workspace has not been initialized.'; end if;
  return jsonb_build_object(
    'onboardingStep', p.onboarding_step,
    'onboardingCompleted', p.onboarding_completed_at is not null,
    'productTourStatus', p.product_tour_status,
    'productTourStep', p.product_tour_step,
    'dismissedProductTips', p.dismissed_product_tips
  );
end;
$$;

create or replace function public.set_fintrack_onboarding_step(p_step integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if p_step < 1 or p_step > 5 then raise exception 'Invalid onboarding step.'; end if;
  update public.profiles set onboarding_step=p_step where id=u and onboarding_completed_at is null;
  return public.get_fintrack_user_state();
end;
$$;

create or replace function public.complete_fintrack_onboarding() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if not exists(select 1 from public.finance_settings where user_id=u and is_configured) then
    raise exception 'Choose a financial cycle first.';
  end if;
  update public.profiles
    set onboarding_completed_at=coalesce(onboarding_completed_at,now()), onboarding_step=5
    where id=u;
  return public.get_fintrack_user_state();
end;
$$;

create or replace function public.update_fintrack_product_tour(p_status text, p_step integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user();
begin
  if p_status not in ('not_started','in_progress','completed','skipped') then raise exception 'Invalid product tour status.'; end if;
  if (p_status='in_progress' and (p_step < 1 or p_step > 4)) or (p_status<>'in_progress' and p_step<>0) then
    raise exception 'Invalid product tour step.';
  end if;
  update public.profiles set product_tour_status=p_status,product_tour_step=p_step where id=u;
  return public.get_fintrack_user_state();
end;
$$;

create or replace function public.dismiss_fintrack_product_tip(p_tip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.require_user(); tips jsonb;
begin
  if p_tip not in ('debt','insights','assets') then raise exception 'Invalid product tip.'; end if;
  select dismissed_product_tips into tips from public.profiles where id=u for update;
  update public.profiles set dismissed_product_tips=(
    select jsonb_agg(value order by value)
    from (select distinct value from jsonb_array_elements_text(tips || to_jsonb(p_tip)) as value) unique_tips
  ) where id=u;
  return public.get_fintrack_user_state();
end;
$$;

revoke all on function public.get_fintrack_user_state() from public,anon;
revoke all on function public.set_fintrack_onboarding_step(integer) from public,anon;
revoke all on function public.complete_fintrack_onboarding() from public,anon;
revoke all on function public.update_fintrack_product_tour(text,integer) from public,anon;
revoke all on function public.dismiss_fintrack_product_tip(text) from public,anon;
grant execute on function public.get_fintrack_user_state(), public.set_fintrack_onboarding_step(integer), public.complete_fintrack_onboarding(), public.update_fintrack_product_tour(text,integer), public.dismiss_fintrack_product_tip(text) to authenticated;

commit;
