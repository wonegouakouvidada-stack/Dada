create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admin_allowlist (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  created_at timestamptz not null default now()
);
revoke all on private.admin_allowlist from public, anon, authenticated;

insert into private.admin_allowlist(email) values
  ('princezapparro@gmail.com'),
  ('wonegouakouvidada@gmail.com')
on conflict (email) do nothing;

create or replace function private.is_dada_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from private.admin_allowlist a
    join auth.users u on lower(u.email) = a.email and u.email_confirmed_at is not null
    where a.email = lower(coalesce(auth.jwt() ->> 'email', '')) and u.id = auth.uid()
  );
$$;
revoke all on function private.is_dada_admin() from public, anon, authenticated;

create or replace function public.admin_dashboard()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not private.is_dada_admin() then raise exception 'Accès administrateur requis' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users', coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'created_at',u.created_at,'last_sign_in_at',u.last_sign_in_at,'display_name',p.display_name) order by u.created_at desc) from auth.users u left join public.profiles p on p.id=u.id),'[]'::jsonb),
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'user_id',s.user_id,'email',u.email,'plan_code',pl.code,'plan_name',pl.name,'status',s.status,'provider',s.provider,'current_period_start',s.current_period_start,'current_period_end',s.current_period_end,'created_at',s.created_at) order by s.created_at desc) from public.subscriptions s join auth.users u on u.id=s.user_id join public.plans pl on pl.id=s.plan_id),'[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'email',u.email,'provider',p.provider,'amount_minor',p.amount_minor,'currency',p.currency,'status',p.status,'description',p.description,'created_at',p.created_at,'paid_at',p.paid_at) order by p.created_at desc) from public.payments p join auth.users u on u.id=p.user_id),'[]'::jsonb),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,'billing_interval',billing_interval,'price_minor',price_minor,'currency',currency,'is_active',is_active,'features',features) order by sort_order) from public.plans),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;

create or replace function public.admin_set_plan_price(p_plan_code text,p_price_minor bigint,p_currency text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare changed public.plans;
begin
  if not private.is_dada_admin() then raise exception 'Accès administrateur requis' using errcode = '42501'; end if;
  if p_plan_code not in ('premium_monthly','premium_yearly') or p_price_minor is null or p_price_minor<=0 or p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception 'Prix ou devise invalide'; end if;
  update public.plans set price_minor=p_price_minor,currency=p_currency,is_active=true where code=p_plan_code returning * into changed;
  if not found then raise exception 'Offre introuvable'; end if;
  return jsonb_build_object('code',changed.code,'price_minor',changed.price_minor,'currency',changed.currency,'is_active',changed.is_active);
end;
$$;

create or replace function public.admin_activate_subscription(p_user_email text,p_plan_code text,p_provider text default 'whatsapp')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare target_user uuid; chosen_plan public.plans; new_subscription public.subscriptions; start_at timestamptz:=now(); end_at timestamptz;
begin
  if not private.is_dada_admin() then raise exception 'Accès administrateur requis' using errcode = '42501'; end if;
  if p_provider not in ('whatsapp','fedapay') then raise exception 'Moyen de paiement invalide'; end if;
  select id into target_user from auth.users where lower(email)=lower(trim(p_user_email)) and email_confirmed_at is not null;
  if target_user is null then raise exception 'Compte introuvable ou e-mail non vérifié'; end if;
  select * into chosen_plan from public.plans where code=p_plan_code and is_active=true and price_minor is not null and currency is not null;
  if not found or chosen_plan.billing_interval not in ('month','year') then raise exception 'Configurez d’abord le prix de cette offre'; end if;
  end_at:=case chosen_plan.billing_interval when 'month' then start_at+interval '1 month' when 'year' then start_at+interval '1 year' else null end;
  update public.subscriptions set status='expired',updated_at=now() where user_id=target_user and status='active';
  insert into public.subscriptions(user_id,plan_id,status,provider,current_period_start,current_period_end) values(target_user,chosen_plan.id,'active',p_provider,start_at,end_at) returning * into new_subscription;
  insert into public.payments(user_id,subscription_id,provider,amount_minor,currency,status,description,paid_at)
  values(target_user,new_subscription.id,p_provider,chosen_plan.price_minor,chosen_plan.currency,'succeeded','Abonnement '||chosen_plan.code||' confirmé manuellement par un administrateur',now());
  return jsonb_build_object('subscription_id',new_subscription.id,'email',lower(trim(p_user_email)),'plan_code',chosen_plan.code,'status','active','period_end',end_at,'provider',p_provider);
end;
$$;

revoke all on function public.admin_dashboard() from public,anon;
revoke all on function public.admin_set_plan_price(text,bigint,text) from public,anon;
revoke all on function public.admin_activate_subscription(text,text,text) from public,anon;
grant execute on function public.admin_dashboard() to authenticated;
grant execute on function public.admin_set_plan_price(text,bigint,text) to authenticated;
grant execute on function public.admin_activate_subscription(text,text,text) to authenticated;
