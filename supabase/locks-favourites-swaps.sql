-- Locked song lists, favourite song lists, swap history (Bea 2027-01-01). Only adds things; safe to run more than once.

-- 1. Lock the song lists of a day. New right 'lock' (members.permissions), given per person by the admin.
alter table public.sundays add column if not exists locked_at timestamptz;
alter table public.sundays add column if not exists locked_by text not null default '';

create or replace function public.set_list_lock(p_sunday uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.has_perm('lock') then raise exception 'You may not lock or unlock song lists'; end if;
  if public.is_admin() then select value into who from public.settings where id = 'admin_name' and church_id = public.my_church();
  else select name into who from public.members where id = public.my_member(); end if;
  perform set_config('choir.lock', 'on', true);
  update public.sundays set locked_at = case when p_on then now() end, locked_by = case when p_on then coalesce(nullif(trim(who), ''), 'Admin') else '' end
    where id = p_sunday and church_id = public.my_church();
  if not found then raise exception 'This service has changed. Please open it again.'; end if;
  perform set_config('choir.lock', '', true);
end $$;
revoke execute on function public.set_list_lock(uuid, boolean) from public, anon;
grant execute on function public.set_list_lock(uuid, boolean) to authenticated;

-- The admin sign-in (backup, undo) and work on the database itself are never stopped; the app asks the admin to unlock first.
create or replace function public.lock_free() returns boolean
language sql stable security definer set search_path = public as $$ select auth.uid() is null or public.is_admin() $$;
create or replace function public.day_locked(p_sunday uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sundays where id = p_sunday and locked_at is not null) $$;
create or replace function public.part_locked(p_part uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sunday_parts p join public.sundays s on s.id = p.sunday_id where p.id = p_part and s.locked_at is not null) $$;

create or replace function public.guard_lock_sundays() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() or current_setting('choir.lock', true) is not distinct from 'on' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.locked_at is not null and pg_trigger_depth() < 2 then raise exception 'This song list is locked. Unlock it first.'; end if;
    return old;
  elsif tg_op = 'INSERT' then new.locked_at := null; new.locked_by := '';
  else new.locked_at := old.locked_at; new.locked_by := old.locked_by; end if;
  return new;
end $$;
drop trigger if exists guard_lock_sundays on public.sundays;
create trigger guard_lock_sundays before insert or update or delete on public.sundays for each row execute function public.guard_lock_sundays();

create or replace function public.guard_lock_songs() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() or pg_trigger_depth() > 1 then return coalesce(new, old); end if; -- deeper: the whole day, part or song is being deleted
  -- two copies of one song are joined in the library: the list keeps its song
  if tg_op = 'UPDATE' and new.part_id = old.part_id and new.position = old.position and public.has_perm('songs') then return new; end if;
  if (tg_op <> 'INSERT' and public.part_locked(old.part_id)) or (tg_op <> 'DELETE' and public.part_locked(new.part_id)) then
    raise exception 'This song list is locked. Unlock it first.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists guard_lock_songs on public.sunday_songs;
create trigger guard_lock_songs before insert or update or delete on public.sunday_songs for each row execute function public.guard_lock_songs();

-- Song parts: the singer may still change (roster, swaps); moderator, pastor and media rows are not song lists.
create or replace function public.guard_lock_parts() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if coalesce(case when tg_op = 'INSERT' then new.kind else old.kind end, 'choir') <> 'choir' then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and (new.sunday_id, new.name, new.color, new.position, new.kind, new.band_key, new.notes)
     is not distinct from (old.sunday_id, old.name, old.color, old.position, old.kind, old.band_key, old.notes) then return new; end if;
  if (tg_op <> 'INSERT' and public.day_locked(old.sunday_id)) or (tg_op <> 'DELETE' and public.day_locked(new.sunday_id)) then
    raise exception 'This song list is locked. Unlock it first.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists guard_lock_parts on public.sunday_parts;
create trigger guard_lock_parts before insert or update or delete on public.sunday_parts for each row execute function public.guard_lock_parts();

-- 2. Favourite song lists: everyone sees and adds; the person who saved it, the admin and people with the songs right change it.
create table if not exists public.favorite_lists (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default public.my_church() references public.churches(id) on delete cascade,
  name text not null default '',
  from_date date,                            -- the day it was sung
  parts jsonb not null default '[]',         -- [{ name, color, key, notes, songs: [{ id, title }] }]
  author text not null default '',
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists favorite_lists_church on public.favorite_lists (church_id);
alter table public.favorite_lists enable row level security;
drop policy if exists "only own church" on public.favorite_lists;
create policy "only own church" on public.favorite_lists as restrictive for all to public
  using (church_id = public.my_church()) with check (church_id = public.my_church());
drop policy if exists "read favorites" on public.favorite_lists;
create policy "read favorites" on public.favorite_lists for select to authenticated using (true);
drop policy if exists "add favorites" on public.favorite_lists;
create policy "add favorites" on public.favorite_lists for insert to authenticated with check (author = public.my_author() or public.is_admin());
drop policy if exists "change favorites" on public.favorite_lists;
create policy "change favorites" on public.favorite_lists for update to authenticated
  using (author = public.my_author() or public.has_perm('songs')) with check (author = public.my_author() or public.has_perm('songs'));
drop policy if exists "delete favorites" on public.favorite_lists;
create policy "delete favorites" on public.favorite_lists for delete to authenticated using (author = public.my_author() or public.has_perm('songs'));
revoke all on public.favorite_lists from anon;
grant select, insert, update, delete on public.favorite_lists to authenticated;
grant select on public.favorite_lists to service_role;

-- 3. Names are compared like in the app: no accents, capitals or dots ("Béatrice" = "Beatrice", "P. M" = "P.M").
create or replace function public.fold_name(x text) returns text
language sql immutable set search_path = public as $$
  select trim(regexp_replace(regexp_replace(lower(regexp_replace(normalize(coalesce(x, ''), NFD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9 ]', ' ', 'g'), '\s+', ' ', 'g')) $$;

create or replace function public.accept_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests; newname text; cur text; d date; tok text; pos int; at int := 1; hit int;
begin
  select * into r from public.swap_requests where id = p_id and status = 'pending' and church_id = public.my_church();
  if not found then raise exception 'This request is no longer open'; end if;
  select s.date into d from public.sunday_parts p join public.sundays s on s.id = p.sunday_id where p.id = r.part_id;
  if d < current_date then raise exception 'This service is over'; end if;
  if r.to_member_id is distinct from public.my_member() and not public.has_perm('roster') then raise exception 'Only the asked person can accept'; end if;
  select name into newname from public.members where id = r.to_member_id;
  select singer into cur from public.sunday_parts where id = r.part_id for update;
  foreach tok in array regexp_split_to_array(coalesce(cur, ''), '\s*(?:,|&|/|\yand\y)\s*', 'i') loop
    continue when tok = '';
    pos := at + strpos(substr(cur, at), tok) - 1;
    if public.fold_name(tok) = public.fold_name(r.from_name) then hit := pos; exit; end if;
    at := pos + length(tok);
  end loop;
  if hit is null then raise exception 'That person is no longer on this part'; end if;
  perform set_config('choir.swap', 'on', true);
  update public.sunday_parts set singer = trim(overlay(cur placing newname from hit for length(tok))) where id = r.part_id;
  update public.swap_requests set status = 'accepted' where id = p_id;
end $$;

-- 4. Swap history. Written only by the database; it stays when a request is cancelled or a service is changed or deleted.
create table if not exists public.swap_log (
  id uuid primary key,                       -- the same as the swap request
  church_id uuid not null references public.churches(id) on delete cascade,
  from_member uuid references public.members(id) on delete set null,
  to_member uuid references public.members(id) on delete set null,
  from_name text not null default '',
  to_name text not null default '',
  service_date date,
  service_name text not null default '',
  part_name text not null default '',
  status text not null default 'pending',    -- pending, accepted, declined, cancelled
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists swap_log_church on public.swap_log (church_id);
alter table public.swap_log enable row level security;
drop policy if exists "only own church" on public.swap_log;
create policy "only own church" on public.swap_log as restrictive for all to public
  using (church_id = public.my_church()) with check (church_id = public.my_church());
drop policy if exists "read own swaps" on public.swap_log;
create policy "read own swaps" on public.swap_log for select to authenticated
  using (from_member = public.my_member() or to_member = public.my_member() or public.has_perm('roster'));
revoke all on public.swap_log from anon, authenticated;
grant select on public.swap_log to authenticated, service_role;

create or replace function public.log_swap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update public.swap_log set status = 'cancelled', answered_at = now() where id = old.id and status = 'pending';
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      update public.swap_log set status = new.status, answered_at = case when new.status <> 'pending' then now() end where id = new.id;
    end if;
  else
    insert into public.swap_log (id, church_id, from_member, to_member, from_name, to_name, service_date, service_name, part_name, status, created_at, answered_at)
    select new.id, new.church_id, (select m.id from public.members m where m.church_id = new.church_id and public.fold_name(m.name) = public.fold_name(new.from_name) limit 1),
      new.to_member_id, new.from_name, coalesce((select name from public.members where id = new.to_member_id), ''),
      s.date, coalesce(nullif(s.title, ''), s.subtitle, ''), p.name, new.status, coalesce(new.created_at, now()), null
    from public.sunday_parts p join public.sundays s on s.id = p.sunday_id where p.id = new.part_id
    on conflict (id) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists log_swap on public.swap_requests;
create trigger log_swap after insert or update or delete on public.swap_requests for each row execute function public.log_swap();

-- The swaps made so far
insert into public.swap_log (id, church_id, from_member, to_member, from_name, to_name, service_date, service_name, part_name, status, created_at)
select w.id, w.church_id, (select m.id from public.members m where m.church_id = w.church_id and public.fold_name(m.name) = public.fold_name(w.from_name) limit 1),
  w.to_member_id, w.from_name, t.name, s.date, coalesce(nullif(s.title, ''), s.subtitle, ''), p.name, w.status, w.created_at
from public.swap_requests w join public.members t on t.id = w.to_member_id join public.sunday_parts p on p.id = w.part_id join public.sundays s on s.id = p.sunday_id
on conflict (id) do nothing;

-- The backup brings the swap history back too
create or replace function public.restore_extra(p_table text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; mine jsonb;
begin
  if not public.is_admin() then raise exception 'Only the admin can bring back a backup'; end if;
  if p_table not in ('inbox_messages', 'inbox_reads', 'vocal_sessions', 'list_times', 'song_week_learned', 'swap_log') then raise exception 'Unknown table'; end if;
  select jsonb_agg(x || jsonb_build_object('church_id', public.my_church())) into mine from jsonb_array_elements(p_rows) x;
  if mine is null then return 0; end if;
  perform set_config('choir.restore', 'on', true);
  execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', p_table, p_table) using mine;
  get diagnostics n = row_count;
  perform set_config('choir.restore', '', true);
  return n;
end $$;

do $$ begin
  begin alter publication supabase_realtime add table public.favorite_lists; exception when others then null; end;
  begin alter publication supabase_realtime add table public.swap_log; exception when others then null; end;
end $$;
