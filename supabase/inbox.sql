-- One Accord: inbox (messages from the admin / leaders, Monday encouragement). Run once in the Supabase SQL editor.
create table if not exists public.inbox_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'message' check (kind in ('message','encourage')),
  title text not null default '',
  body text not null default '',
  roles text[] not null default '{}',          -- empty = everyone
  send_at timestamptz not null default now(),   -- planned messages stay hidden until then
  author_name text not null default '',
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.inbox_messages enable row level security;
drop policy if exists "read inbox" on public.inbox_messages;
create policy "read inbox" on public.inbox_messages for select to authenticated using (send_at <= now() or public.is_leader());
drop policy if exists "write inbox" on public.inbox_messages;
create policy "write inbox" on public.inbox_messages for all to authenticated using (public.is_leader()) with check (public.is_leader());
grant select, insert, update, delete on public.inbox_messages to authenticated;

create table if not exists public.inbox_reads (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.inbox_messages(id) on delete cascade,
  member_key text not null,
  name text not null default '',
  created_at timestamptz not null default now(),
  unique (message_id, member_key)
);
alter table public.inbox_reads enable row level security;
drop policy if exists "see reads" on public.inbox_reads;
create policy "see reads" on public.inbox_reads for select to authenticated using (member_key = public.my_author() or public.is_leader());
drop policy if exists "mark read" on public.inbox_reads;
create policy "mark read" on public.inbox_reads for insert to authenticated with check (member_key = public.my_author());
drop policy if exists "unmark read" on public.inbox_reads;
create policy "unmark read" on public.inbox_reads for delete to authenticated using (member_key = public.my_author());
grant select, insert, delete on public.inbox_reads to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.inbox_messages; exception when others then null; end;
  begin alter publication supabase_realtime add table public.inbox_reads; exception when others then null; end;
end $$;
select 'inbox ready: ' || (select count(*) from information_schema.tables where table_schema='public' and table_name in ('inbox_messages','inbox_reads'))::text || ' tables' as result;
-- Personal inbox messages (automatic Monday encouragement with the person's name)
alter table public.inbox_messages add column if not exists to_member text;  -- null = for everyone (by roles); else my_author() of one person
drop policy if exists "read inbox" on public.inbox_messages;
create policy "read inbox" on public.inbox_messages for select to authenticated using (
  (to_member is null and (send_at <= now() or public.is_leader())) or (to_member = public.my_author() and send_at <= now()));
select 'personal inbox ready: ' || (select count(*) from information_schema.columns where table_name='inbox_messages' and column_name='to_member')::text as result;
