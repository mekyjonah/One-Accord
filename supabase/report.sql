-- Faithfulness report (Bea 2026-12-26). Safe to run more than once. Only adds; changes no existing data.
-- Readable only by the admin and leaders with the right 'report' (roll_call also by 'rehearsals').

-- 1. When was a song list first put in? Written only by the trigger below, so nobody can change the time.
create table if not exists public.list_times (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null unique references public.sunday_parts(id) on delete cascade,
  first_at timestamptz not null default now(),
  church_id uuid not null default public.my_church() references public.churches(id) on delete cascade
);
create index if not exists list_times_church on public.list_times (church_id);
alter table public.list_times enable row level security;
drop policy if exists "only own church" on public.list_times;
create policy "only own church" on public.list_times as restrictive for all to public using (church_id = public.my_church()) with check (church_id = public.my_church());
drop policy if exists "report reads list times" on public.list_times;
create policy "report reads list times" on public.list_times for select to authenticated using (public.has_perm('report'));
revoke all on public.list_times from anon, authenticated;
grant select on public.list_times to authenticated;

create or replace function public.note_list_time() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.list_times (part_id, church_id) values (new.part_id, new.church_id) on conflict (part_id) do nothing;
  return null;
end $$;
revoke execute on function public.note_list_time() from public, anon, authenticated;
drop trigger if exists note_list_time on public.sunday_songs;
create trigger note_list_time after insert on public.sunday_songs for each row execute function public.note_list_time();
-- Lists that are already in count as put in now.
insert into public.list_times (part_id, church_id)
  select distinct p.id, p.church_id from public.sunday_songs s join public.sunday_parts p on p.id = s.part_id
  on conflict (part_id) do nothing;

-- 2. Who was really there (ticked by the admin or a leader after a service or rehearsal)
create table if not exists public.roll_call (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  event_id uuid not null,                  -- a rehearsal id or a service id
  present boolean not null,
  marked_at timestamptz not null default now(),
  church_id uuid not null default public.my_church() references public.churches(id) on delete cascade,
  unique (member_id, event_id)
);
create index if not exists roll_call_church on public.roll_call (church_id);
alter table public.roll_call enable row level security;
drop policy if exists "only own church" on public.roll_call;
create policy "only own church" on public.roll_call as restrictive for all to public using (church_id = public.my_church()) with check (church_id = public.my_church());
drop policy if exists "leaders keep the roll call" on public.roll_call;
create policy "leaders keep the roll call" on public.roll_call for all to authenticated
  using (public.has_perm('report') or public.has_perm('rehearsals'))
  with check ((public.has_perm('report') or public.has_perm('rehearsals')) and public.in_my_church(member_id));
revoke all on public.roll_call from anon;
grant select, insert, update, delete on public.roll_call to authenticated;

create or replace function public.clean_roll_call() returns trigger
language plpgsql security definer set search_path = public as $$
begin delete from public.roll_call where event_id = old.id; return old; end $$;
revoke execute on function public.clean_roll_call() from public, anon, authenticated;
drop trigger if exists clean_roll_call_r on public.rehearsals;
drop trigger if exists clean_roll_call_s on public.sundays;
create trigger clean_roll_call_r after delete on public.rehearsals for each row execute function public.clean_roll_call();
create trigger clean_roll_call_s after delete on public.sundays for each row execute function public.clean_roll_call();

do $$ begin
  begin alter publication supabase_realtime add table public.list_times; exception when others then null; end;
  begin alter publication supabase_realtime add table public.roll_call; exception when others then null; end;
end $$;
