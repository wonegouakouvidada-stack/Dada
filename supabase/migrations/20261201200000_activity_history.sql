create table if not exists public.activity_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null check (action_type in ('ai_request','ai_result','file_upload','file_download','file_delete','subscription_request','account_event','document_tool')),
  title text not null,
  details text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_history_user_created_idx on public.activity_history (user_id, created_at desc);
alter table public.activity_history enable row level security;
grant select, insert, delete on public.activity_history to authenticated;
create policy "Users read their own activity history" on public.activity_history for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add their own activity history" on public.activity_history for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users delete their own activity history" on public.activity_history for delete to authenticated using ((select auth.uid()) = user_id);
