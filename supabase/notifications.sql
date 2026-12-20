-- One Accord: phone notifications (push). Run once in the Supabase SQL editor.
-- 1. Phones that allowed notifications
create table if not exists public.push_subs (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  member_key text not null,          -- 'admin' or the member uuid (my_author())
  agent text not null default '',
  created_at timestamptz not null default now(),
  last_ok timestamptz
);
alter table public.push_subs enable row level security;
drop policy if exists "admin reads phones" on public.push_subs;
create policy "admin reads phones" on public.push_subs for select using (public.is_admin());

create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_agent text default '')
returns boolean language plpgsql security definer set search_path = public as $$
declare k text := public.my_author();
begin
  if k is null or k = '' then return false; end if;
  insert into public.push_subs(endpoint, p256dh, auth, member_key, agent)
  values (p_endpoint, p_p256dh, p_auth, k, left(coalesce(p_agent, ''), 200))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, member_key = excluded.member_key, agent = excluded.agent;
  return true;
end $$;
create or replace function public.delete_push_sub(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;
grant execute on function public.save_push_sub(text, text, text, text) to anon, authenticated;
grant execute on function public.delete_push_sub(text) to anon, authenticated;

-- 2. What was already sent (so nothing goes out twice). Only the server reads it.
create table if not exists public.notif_log (
  rule text not null,
  member_key text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (rule, member_key, ref)
);
alter table public.notif_log enable row level security;

-- 3. The server's signing keys for push (made by the server itself, nobody sees them)
create table if not exists public.push_keys (id int primary key, keys jsonb not null);
alter table public.push_keys enable row level security;

-- 4. Timer: every 10 minutes the server checks which reminders are due
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.unschedule('send-reminders') where exists (select 1 from cron.job where jobname = 'send-reminders');
select cron.schedule('send-reminders', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://uwivbetcjvpaedqngpvn.supabase.co/functions/v1/send-reminders',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"run":"cron"}'::jsonb,
    timeout_milliseconds := 30000)
$$);

select 'notifications ready: ' || (select count(*) from cron.job where jobname = 'send-reminders') as result;

-- 5. "I listened and learned it" ticks for the song of the week
create table if not exists public.song_week_learned (
  id uuid primary key default gen_random_uuid(),
  song_week_id uuid not null references public.song_week(id) on delete cascade,
  member_key text not null,
  name text not null default '',
  created_at timestamptz not null default now(),
  unique (song_week_id, member_key)
);
alter table public.song_week_learned enable row level security;
drop policy if exists "read learned" on public.song_week_learned;
create policy "read learned" on public.song_week_learned for select using (true);
drop policy if exists "tick learned" on public.song_week_learned;
create policy "tick learned" on public.song_week_learned for insert with check (member_key = public.my_author());
drop policy if exists "untick learned" on public.song_week_learned;
create policy "untick learned" on public.song_week_learned for delete using (member_key = public.my_author());
grant select, insert, delete on public.song_week_learned to anon, authenticated;
grant select on public.push_subs to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.song_week_learned; exception when others then null; end;
end $$;
select 'learned ticks ready, cron jobs: ' || (select count(*) from cron.job where jobname = 'send-reminders') as result;
