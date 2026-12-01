alter table public.plans drop constraint if exists plans_billing_interval_check;
alter table public.plans add constraint plans_billing_interval_check check (billing_interval in ('none','week','month','year'));

insert into public.plans(code,name,description,billing_interval,price_minor,currency,features,is_active,sort_order)
values ('premium_weekly','{"fr":"Premium hebdomadaire","en":"Weekly Premium"}'::jsonb,'{"fr":"Abonnement Premium valable 7 jours","en":"Premium subscription valid for 7 days"}'::jsonb,'week',700,'XOF','{"limits":"to_configure"}'::jsonb,true,1)
on conflict(code) do update set billing_interval='week',price_minor=coalesce(public.plans.price_minor,700),currency=coalesce(public.plans.currency,'XOF'),is_active=true;
update public.plans set sort_order=2 where code='premium_monthly';
update public.plans set sort_order=3 where code='premium_yearly';

create or replace function public.admin_set_plan_price(p_plan_code text,p_price_minor bigint,p_currency text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare changed public.plans;
begin
 if not private.is_dada_admin() then raise exception 'Accès administrateur requis' using errcode='42501'; end if;
 if p_plan_code not in ('premium_weekly','premium_monthly','premium_yearly') or p_price_minor is null or p_price_minor<=0 or p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception 'Prix ou devise invalide'; end if;
 update public.plans set price_minor=p_price_minor,currency=p_currency,is_active=true where code=p_plan_code returning * into changed;
 if not found then raise exception 'Offre introuvable'; end if;
 return jsonb_build_object('code',changed.code,'price_minor',changed.price_minor,'currency',changed.currency,'is_active',changed.is_active);
end;
$$;

create or replace function public.admin_activate_subscription(p_user_email text,p_plan_code text,p_provider text default 'whatsapp')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare target_user uuid; chosen_plan public.plans; new_subscription public.subscriptions; start_at timestamptz:=now(); end_at timestamptz;
begin
 if not private.is_dada_admin() then raise exception 'Accès administrateur requis' using errcode='42501'; end if;
 if p_provider not in ('whatsapp','fedapay') then raise exception 'Moyen de paiement invalide'; end if;
 select id into target_user from auth.users where lower(email)=lower(trim(p_user_email)) and email_confirmed_at is not null;
 if target_user is null then raise exception 'Compte introuvable ou e-mail non vérifié'; end if;
 select * into chosen_plan from public.plans where code=p_plan_code and is_active=true and price_minor is not null and currency is not null;
 if not found or chosen_plan.billing_interval not in ('week','month','year') then raise exception 'Configurez d’abord le prix de cette offre'; end if;
 end_at:=case chosen_plan.billing_interval when 'week' then start_at+interval '7 days' when 'month' then start_at+interval '1 month' when 'year' then start_at+interval '1 year' else null end;
 update public.subscriptions set status='expired',updated_at=now() where user_id=target_user and status='active';
 insert into public.subscriptions(user_id,plan_id,status,provider,current_period_start,current_period_end) values(target_user,chosen_plan.id,'active',p_provider,start_at,end_at) returning * into new_subscription;
 insert into public.payments(user_id,subscription_id,provider,amount_minor,currency,status,description,paid_at) values(target_user,new_subscription.id,p_provider,chosen_plan.price_minor,chosen_plan.currency,'succeeded','Abonnement '||chosen_plan.code||' confirmé manuellement par un administrateur',now());
 return jsonb_build_object('subscription_id',new_subscription.id,'email',lower(trim(p_user_email)),'plan_code',chosen_plan.code,'status','active','period_end',end_at,'provider',p_provider);
end;
$$;
revoke all on function public.admin_set_plan_price(text,bigint,text) from public,anon;
grant execute on function public.admin_set_plan_price(text,bigint,text) to authenticated;
revoke all on function public.admin_activate_subscription(text,text,text) from public,anon;
grant execute on function public.admin_activate_subscription(text,text,text) to authenticated;
