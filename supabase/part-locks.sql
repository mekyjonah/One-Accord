-- A lock for every song list of a service instead of one for the whole day (Bea 2027-01-01).
-- Run after locks-favourites-swaps.sql. Safe to run more than once.

alter table public.sunday_parts add column if not exists locked_at timestamptz;
alter table public.sunday_parts add column if not exists locked_by text not null default '';

create or replace function public.set_part_lock(p_part uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.has_perm('lock') then raise exception 'You may not lock or unlock song lists'; end if;
  if public.is_admin() then select value into who from public.settings where id = 'admin_name' and church_id = public.my_church();
  else select name into who from public.members where id = public.my_member(); end if;
  perform set_config('choir.lock', 'on', true);
  update public.sunday_parts set locked_at = case when p_on then now() end, locked_by = case when p_on then coalesce(nullif(trim(who), ''), 'Admin') else '' end
    where id = p_part and church_id = public.my_church() and coalesce(kind, 'choir') = 'choir';
  if not found then raise exception 'This service has changed. Please open it again.'; end if;
  perform set_config('choir.lock', '', true);
end $$;
revoke execute on function public.set_part_lock(uuid, boolean) from public, anon;
grant execute on function public.set_part_lock(uuid, boolean) to authenticated;

-- Phones that still have the version before this one: their button locks every list of the day.
create or replace function public.set_list_lock(p_sunday uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid;
begin
  if not public.has_perm('lock') then raise exception 'You may not lock or unlock song lists'; end if;
  for p in select id from public.sunday_parts where sunday_id = p_sunday and church_id = public.my_church() and coalesce(kind, 'choir') = 'choir' loop
    perform public.set_part_lock(p, p_on);
  end loop;
end $$;

create or replace function public.day_locked(p_sunday uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sunday_parts where sunday_id = p_sunday and locked_at is not null) $$;
create or replace function public.part_locked(p_part uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sunday_parts where id = p_part and locked_at is not null) $$;

-- A day with a locked list can only be deleted after unlocking it.
create or replace function public.guard_lock_sundays() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if pg_trigger_depth() < 2 and public.day_locked(old.id) then raise exception 'This song list is locked. Unlock it first.'; end if;
    return old;
  end if;
  return new;
end $$;

-- The singer, the colour and the place in the order may still change (roster, swaps).
create or replace function public.guard_lock_parts() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() or pg_trigger_depth() > 1 or current_setting('choir.lock', true) is not distinct from 'on' then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then new.locked_at := null; new.locked_by := ''; return new; end if;
  if tg_op = 'UPDATE' then new.locked_at := old.locked_at; new.locked_by := old.locked_by; end if;
  if old.locked_at is null then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and (new.sunday_id, new.name, new.kind, new.band_key, new.notes) is not distinct from (old.sunday_id, old.name, old.kind, old.band_key, old.notes) then return new; end if;
  raise exception 'This song list is locked. Unlock it first.';
end $$;

-- Days that were locked as a whole: lock each of their lists.
update public.sunday_parts p set locked_at = s.locked_at, locked_by = s.locked_by from public.sundays s
  where s.id = p.sunday_id and s.locked_at is not null and p.locked_at is null and coalesce(p.kind, 'choir') = 'choir';
update public.sundays set locked_at = null, locked_by = '' where locked_at is not null;
