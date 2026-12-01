create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  country_code text,
  preferred_language text not null default 'fr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_language_check check (preferred_language in ('fr','en'))
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name jsonb not null,
  description jsonb not null default '{}'::jsonb,
  billing_interval text not null check (billing_interval in ('none','month','year')),
  price_minor bigint,
  currency text,
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint plans_price_nonnegative check (price_minor is null or price_minor >= 0),
  constraint plans_currency_format check (currency is null or currency ~ '^[A-Z]{3}$'),
  constraint plans_free_price check (billing_interval <> 'none' or coalesce(price_minor,0) = 0)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status text not null default 'pending'
    check (status in ('pending','trialing','active','past_due','cancelled','expired')),
  provider text,
  provider_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider, provider_subscription_id)
);
create index subscriptions_user_status_idx on public.subscriptions(user_id, status);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  provider text not null,
  provider_payment_id text,
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending'
    check (status in ('pending','succeeded','failed','refunded','cancelled')),
  description text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider, provider_payment_id)
);
create index payments_user_created_idx on public.payments(user_id, created_at desc);

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  units integer not null default 1 check (units > 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index usage_events_user_created_idx on public.usage_events(user_id, created_at desc);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nouvelle conversation',
  language text not null default 'fr' check (language in ('fr','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_updated_idx on public.ai_conversations(user_id, updated_at desc);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('system','user','assistant','tool')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index ai_messages_conversation_created_idx on public.ai_messages(conversation_id, created_at);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger subscriptions_set_updated_at before update on public.subscriptions
for each row execute function public.set_updated_at();
create trigger ai_conversations_set_updated_at before update on public.ai_conversations
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.plans (code, name, description, billing_interval, price_minor, currency, features, is_active, sort_order)
values
  ('free', '{"fr":"Gratuit","en":"Free"}', '{"fr":"Accès de découverte à DADA WORLD","en":"Explore DADA WORLD"}', 'none', 0, null, '{"limits":"to_configure"}', true, 0),
  ('premium_monthly', '{"fr":"Premium mensuel","en":"Premium monthly"}', '{"fr":"Abonnement mensuel DADA WORLD","en":"DADA WORLD monthly subscription"}', 'month', null, null, '{"limits":"to_configure"}', false, 1),
  ('premium_yearly', '{"fr":"Premium annuel","en":"Premium yearly"}', '{"fr":"Abonnement annuel DADA WORLD","en":"DADA WORLD yearly subscription"}', 'year', null, null, '{"limits":"to_configure"}', false, 2)
on conflict (code) do nothing;

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.usage_events enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select on public.plans to anon, authenticated;
grant select on public.subscriptions, public.payments, public.usage_events to authenticated;
grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert, update, delete on public.ai_messages to authenticated;

create policy "Users can read their profile" on public.profiles
for select to authenticated using ((select auth.uid()) = id);
create policy "Users can create their profile" on public.profiles
for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users can update their profile" on public.profiles
for update to authenticated using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Active plans are public" on public.plans
for select to anon, authenticated using (is_active = true);

create policy "Users can read their subscriptions" on public.subscriptions
for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can read their payments" on public.payments
for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can read their usage" on public.usage_events
for select to authenticated using ((select auth.uid()) = user_id);

create policy "Users manage their conversations" on public.ai_conversations
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users manage messages in their conversations" on public.ai_messages
for all to authenticated
using (
  exists (
    select 1 from public.ai_conversations c
    where c.id = conversation_id and c.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.ai_conversations c
    where c.id = conversation_id and c.user_id = (select auth.uid())
  )
);
