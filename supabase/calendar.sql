-- Church calendar (Bea 2026-12-25). Only adds things; safe to run more than once.
-- New right 'calendar' (members.permissions), given per person by the admin.
create table if not exists public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default public.my_church() references public.churches(id) on delete cascade,
  kind text not null default 'event' check (kind in ('event', 'announcement', 'prayer', 'meeting', 'theme')),
  title text not null default '',
  details text not null default '',
  place text not null default '',
  time text not null default '',            -- 'HH:MM' or empty = all day
  end_time text not null default '',
  start_date date not null,
  end_date date,                             -- announcements: last service that reads it out
  repeat text not null default 'none' check (repeat in ('none', 'weekly', 'biweekly', 'monthly', 'yearly')),
  repeat_until date,
  skip_dates text[] not null default '{}',  -- single days taken out of a repeating entry
  visible_from date,                         -- members see it from this day; empty = right away
  remind boolean not null default false,
  author text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists calendar_entries_church on public.calendar_entries (church_id);
alter table public.calendar_entries enable row level security;
drop policy if exists "only own church" on public.calendar_entries;
create policy "only own church" on public.calendar_entries as restrictive for all to public
  using (church_id = public.my_church()) with check (church_id = public.my_church());
drop policy if exists "read calendar" on public.calendar_entries;
create policy "read calendar" on public.calendar_entries for select to authenticated
  using (visible_from is null or visible_from <= (now() at time zone 'Europe/Berlin')::date or public.has_perm('calendar'));
drop policy if exists "write calendar" on public.calendar_entries;
create policy "write calendar" on public.calendar_entries for all to authenticated
  using (public.has_perm('calendar')) with check (public.has_perm('calendar'));
grant select, insert, update, delete on public.calendar_entries to authenticated;
grant select on public.calendar_entries to service_role;

-- Announcements from the calendar are copied to each service of their period
alter table public.announcements add column if not exists calendar_id uuid references public.calendar_entries(id) on delete cascade;
create index if not exists announcements_calendar on public.announcements (calendar_id);

-- People with the calendar right plan pastors and moderators (not the singers).
create or replace function public.set_calendar_person(p_part uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.has_perm('calendar') or public.has_perm('roster')) then raise exception 'You may not plan pastors and moderators'; end if;
  perform set_config('choir.swap', 'on', true);
  update public.sunday_parts set singer = trim(coalesce(p_name, ''))
    where id = p_part and kind in ('pastor', 'moderator') and church_id = public.my_church();
  if not found then raise exception 'This service has changed. Please open it again.'; end if;
  perform set_config('choir.swap', '', true);
end $$;
revoke execute on function public.set_calendar_person(uuid, text) from public, anon;
grant execute on function public.set_calendar_person(uuid, text) to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.calendar_entries; exception when others then null; end;
end $$;
