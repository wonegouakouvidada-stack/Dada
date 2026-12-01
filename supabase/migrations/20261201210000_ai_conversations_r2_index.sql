create table if not exists public.ai_conversation_objects (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  object_key text not null unique,
  title text not null default 'Nouvelle conversation',
  language text not null default 'fr' check (language in ('fr','en')),
  message_count integer not null default 0 check (message_count >= 0),
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_conversation_objects_user_updated_idx on public.ai_conversation_objects(user_id, updated_at desc);
alter table public.ai_conversation_objects enable row level security;
grant select, insert, update, delete on public.ai_conversation_objects to authenticated;
create policy "Users read their conversation indexes" on public.ai_conversation_objects for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users create their conversation indexes" on public.ai_conversation_objects for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update their conversation indexes" on public.ai_conversation_objects for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete their conversation indexes" on public.ai_conversation_objects for delete to authenticated using ((select auth.uid()) = user_id);
