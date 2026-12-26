-- Weekly vocal training (Bea 2026-12-26). Only adds things; safe to run more than once.
-- One row per lesson a person started. No sound is stored, only counts.
create table if not exists public.vocal_sessions (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default public.my_church() references public.churches(id) on delete cascade,
  member_key text not null default public.my_author(),  -- members.id as text, or 'admin'
  week date not null,                                    -- Monday of the training week (German time)
  lesson text not null check (lesson in ('warmup', 'five', 'scale', 'jumps', 'ear')),
  voice text not null default '',
  seconds int not null default 0,                        -- training time that counted (rounds where a voice was heard)
  notes int not null default 0,                          -- notes asked for in those rounds
  heard int not null default 0,                          -- notes where a voice was heard
  hits int not null default 0,                           -- notes sung right (green)
  done_at timestamptz,                                   -- set by the database only, after 20 minutes that counted
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vocal_sessions_week on public.vocal_sessions (church_id, week, member_key);

-- The database decides who, which week and whether it is done. The time can't grow faster than the clock.
create or replace function public.guard_vocal_session() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.member_key := public.my_author();
    if new.member_key is null then raise exception 'Please sign in with your name first'; end if;
    new.week := date_trunc('week', now() at time zone 'Europe/Berlin')::date;
    new.created_at := now();
    new.seconds := 0; new.notes := 0; new.heard := 0; new.hits := 0;
    new.done_at := null;
  else
    new.id := old.id; new.church_id := old.church_id; new.member_key := old.member_key; new.week := old.week; new.lesson := old.lesson; new.created_at := old.created_at;
    new.seconds := greatest(old.seconds, least(new.seconds, old.seconds + ceil(extract(epoch from now() - old.updated_at))::int + 5, 7200));
    new.notes := greatest(old.notes, new.notes);
    new.heard := least(new.notes, greatest(old.heard, new.heard));
    new.hits := least(new.heard, greatest(old.hits, new.hits));
    new.done_at := coalesce(old.done_at, case when new.seconds >= 1200 and new.notes >= 100 and new.heard * 2 >= new.notes then now() end);
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists guard_vocal_session on public.vocal_sessions;
create trigger guard_vocal_session before insert or update on public.vocal_sessions for each row execute function public.guard_vocal_session();

alter table public.vocal_sessions enable row level security;
drop policy if exists "only own church" on public.vocal_sessions;
create policy "only own church" on public.vocal_sessions as restrictive for all to public
  using (church_id = public.my_church()) with check (church_id = public.my_church());
drop policy if exists "read vocal" on public.vocal_sessions;
create policy "read vocal" on public.vocal_sessions for select to authenticated
  using (member_key = public.my_author() or public.has_perm('report'));
drop policy if exists "start vocal" on public.vocal_sessions;
create policy "start vocal" on public.vocal_sessions for insert to authenticated with check (member_key = public.my_author());
drop policy if exists "save vocal" on public.vocal_sessions;
create policy "save vocal" on public.vocal_sessions for update to authenticated
  using (member_key = public.my_author()) with check (member_key = public.my_author());
revoke all on public.vocal_sessions from anon;
grant select, insert, update on public.vocal_sessions to authenticated;
grant select on public.vocal_sessions to service_role;
do $$ begin
  begin alter publication supabase_realtime add table public.vocal_sessions; exception when others then null; end;
end $$;
