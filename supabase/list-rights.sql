-- Only the person planned on a part, the admin and people with the right 'lists' change its songs and audio (Bea 2027-01-01).
-- Run after part-locks.sql. Safe to run more than once.

create or replace function public.may_edit_list(p_part uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm('lists') or exists (
    select 1 from public.sunday_parts p join public.members m on m.id = public.my_member()
    cross join lateral regexp_split_to_table(coalesce(p.singer, ''), '\s*(?:,|&|/|\yand\y)\s*', 'i') n
    where p.id = p_part and p.church_id = public.my_church() and n <> '' and public.fold_name(n) = public.fold_name(m.name)) $$;

create or replace function public.guard_lock_songs() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() or pg_trigger_depth() > 1 then return coalesce(new, old); end if; -- deeper: the whole day, part or song is being deleted
  -- two copies of one song are joined in the library: the list keeps its song
  if tg_op = 'UPDATE' and new.part_id = old.part_id and new.position = old.position and public.has_perm('songs') then return new; end if;
  if (tg_op <> 'INSERT' and public.part_locked(old.part_id)) or (tg_op <> 'DELETE' and public.part_locked(new.part_id)) then
    raise exception 'This song list is locked. Unlock it first.';
  end if;
  if (tg_op <> 'INSERT' and not public.may_edit_list(old.part_id)) or (tg_op <> 'DELETE' and not public.may_edit_list(new.part_id)) then
    raise exception 'Only the planned person and the leaders can change this song list';
  end if;
  return coalesce(new, old);
end $$;

drop policy if exists "add audio rows" on public.part_audio;
create policy "add audio rows" on public.part_audio for insert to authenticated with check (author = public.my_author() and public.may_edit_list(part_id));
drop policy if exists "delete audio rows" on public.part_audio;
create policy "delete audio rows" on public.part_audio for delete to authenticated using (public.may_edit_list(part_id));

-- The sound file itself: voice notes only by their owner, recordings of a song list by whoever may change that list.
create or replace function public.may_delete_audio(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_church() is not null and (
    case when exists (select 1 from public.my_items where kind = 'voice' and church_id = public.my_church() and audio like '%/' || p_path)
      then exists (select 1 from public.my_items where kind = 'voice' and church_id = public.my_church() and audio like '%/' || p_path and author = public.my_author())
      else public.has_perm('lists') or exists (select 1 from public.part_audio where path = p_path and church_id = public.my_church() and public.may_edit_list(part_id))
    end) $$;

-- The key and the notes (corrections, arrangement) of a part follow the same rule. Name, colour, order and singer keep their own rights.
create or replace function public.guard_lock_parts() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.lock_free() or pg_trigger_depth() > 1 or current_setting('choir.lock', true) is not distinct from 'on' then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then new.locked_at := null; new.locked_by := ''; return new; end if;
  if tg_op = 'UPDATE' then new.locked_at := old.locked_at; new.locked_by := old.locked_by; end if;
  if old.locked_at is not null and (tg_op = 'DELETE' or (new.sunday_id, new.name, new.kind, new.band_key, new.notes) is distinct from (old.sunday_id, old.name, old.kind, old.band_key, old.notes)) then
    raise exception 'This song list is locked. Unlock it first.';
  end if;
  if tg_op = 'UPDATE' and coalesce(old.kind, 'choir') = 'choir' and (new.band_key, new.notes) is distinct from (old.band_key, old.notes) and not public.may_edit_list(old.id) then
    raise exception 'Only the planned person and the leaders can change this song list';
  end if;
  return coalesce(new, old);
end $$;
