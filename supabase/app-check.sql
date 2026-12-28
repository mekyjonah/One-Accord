-- Fixes from the app check of 28 December 2026. Runs as one piece: all or nothing. Can be run again.
begin;

-- 1. A day can hold one service and any number of events (it was: one of both together).
create unique index if not exists sundays_one_service_a_day on public.sundays (church_id, date) where kind = 'service';
alter table public.sundays drop constraint if exists sundays_church_date_key;

-- 2. Rights of the planned moderator or pastor go by the whole name, not by a piece of a longer name.
create or replace function public.is_planned(p_singer text, p_name text) returns boolean
language sql immutable set search_path = public as $$
  select lower(trim(p_name)) = any (select lower(trim(x)) from regexp_split_to_table(coalesce(p_singer, ''), '\s*(?:,|&|/|\yand\y)\s*', 'i') x)
$$;
create or replace function public.can_moderate(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
    or exists (select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
               where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and m.active and cardinality(m.permissions) > 0)
    or exists (select 1 from public.sunday_parts p join public.members m on m.id = public.my_member()
               where p.sunday_id = sid and p.kind = 'moderator' and public.is_planned(p.singer, m.name))
$$;
create or replace function public.can_preach(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
    or exists (select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
               where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and m.active and cardinality(m.permissions) > 0)
    or exists (select 1 from public.sunday_parts p join public.members m on m.id = public.my_member()
               where p.sunday_id = sid and p.kind = 'pastor' and public.is_planned(p.singer, m.name))
$$;

-- 3. "Change the service parts" no longer lets someone change who is singing (that is the roster right).
--    And "Add and remove service days" may create a day with its parts, which was refused before.
create or replace function public.guard_sunday_parts() returns trigger
language plpgsql as $$
declare
  names boolean := public.has_perm('roster') or current_setting('choir.swap', true) is not distinct from 'on';
begin
  if tg_op = 'INSERT' then
    if not (public.has_perm('parts') or public.has_perm('services')) then raise exception 'You may not add or remove service parts'; end if;
    if coalesce(new.singer, '') <> '' and not names then raise exception 'Only the roster planners can change who is singing'; end if;
    return new;
  elsif tg_op = 'DELETE' then
    if public.has_perm('services') then return old; end if;
    if not public.has_perm('parts') then raise exception 'You may not add or remove service parts'; end if;
    if coalesce(old.singer, '') <> '' and not names then raise exception 'Someone is planned here. Ask a roster planner to take the name out first'; end if;
    return old;
  end if;
  if not public.has_perm('parts') and (new.name is distinct from old.name or new.color is distinct from old.color or new.kind is distinct from old.kind
     or new.position is distinct from old.position or new.sunday_id is distinct from old.sunday_id) then
    raise exception 'You may not change service parts';
  end if;
  if new.singer is distinct from old.singer and not names then raise exception 'Only the roster planners can change who is singing'; end if;
  return new;
end $$;

-- 4. Recordings: only the person who added a file, the admin and leaders with the services right may delete it.
create or replace function public.may_delete_audio(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_church() is not null and (
    case when exists (select 1 from public.my_items where kind = 'voice' and church_id = public.my_church() and audio like '%/' || p_path)
      then exists (select 1 from public.my_items where kind = 'voice' and church_id = public.my_church() and audio like '%/' || p_path and author = public.my_author())
      else public.has_perm('services') or exists (select 1 from public.part_audio where path = p_path and church_id = public.my_church() and author = public.my_author())
    end)
$$;
drop policy if exists "delete audio" on storage.objects;
create policy "delete audio" on storage.objects for delete to authenticated using (
  bucket_id = 'audio' and public.may_delete_audio(name)
  and ((storage.foldername(name))[1] = public.my_church()::text
    or (public.is_admin() and public.my_church() = (select id from public.churches where code = 'newlife') and (storage.foldername(name))[1] is null)));

-- 5. Bring back the parts of a backup that people normally can only write for themselves.
create or replace function public.restore_extra(p_table text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; mine jsonb;
begin
  if not public.is_admin() then raise exception 'Only the admin can bring back a backup'; end if;
  if p_table not in ('inbox_messages', 'inbox_reads', 'vocal_sessions', 'list_times', 'song_week_learned') then raise exception 'Unknown table'; end if;
  select jsonb_agg(x || jsonb_build_object('church_id', public.my_church())) into mine from jsonb_array_elements(p_rows) x;
  if mine is null then return 0; end if;
  perform set_config('choir.restore', 'on', true);
  execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', p_table, p_table) using mine;
  get diagnostics n = row_count;
  perform set_config('choir.restore', '', true);
  return n;
end $$;
revoke all on function public.restore_extra(text, jsonb) from public, anon;
grant execute on function public.restore_extra(text, jsonb) to authenticated;
drop trigger if exists guard_vocal_session on public.vocal_sessions;
create trigger guard_vocal_session before insert or update on public.vocal_sessions for each row
  when (current_setting('choir.restore', true) is distinct from 'on') execute function public.guard_vocal_session();

-- 6. The admin can change the shared church password in the app. Phones that are signed in stay signed in.
create or replace function public.set_members_password(p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can change the church password'; end if;
  if length(coalesce(p_password, '')) < 6 or octet_length(p_password) > 72 then raise exception 'The church password needs 6 to 72 characters'; end if;
  update auth.users u set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now()
    from public.church_logins l where l.user_id = u.id and l.church_id = public.my_church() and l.role = 'members';
  if not found then raise exception 'The church sign-in was not found'; end if;
end $$;
revoke all on function public.set_members_password(text) from public, anon;
grant execute on function public.set_members_password(text) to authenticated;

-- 7. Old sign-in with a leader PIN: not used any more (no PIN exists).
drop function if exists public.set_leader_pin(uuid, text);
drop function if exists public.unlock_leader(uuid, text);
revoke execute on function public.accept_swap(uuid), public.generate_member_code(uuid), public.sign_out_member(uuid), public.lock_leader() from public, anon;
grant execute on function public.accept_swap(uuid), public.generate_member_code(uuid), public.sign_out_member(uuid), public.lock_leader() to authenticated;

commit;
notify pgrst, 'reload schema';
