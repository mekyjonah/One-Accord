-- One account per church (Bea 2026-12-21). Run once on the live database.
-- Safety copy of all data before this: schema backup_20261221.

-- 1. Churches and their two sign-ins (admin + shared members login)
create table if not exists public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique check (code ~ '^[a-z0-9-]{3,30}$'),
  storage_limit_mb int not null default 1024,
  plan text not null default 'free',
  contact_email text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.church_logins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  church_id uuid not null references public.churches(id) on delete cascade,
  role text not null check (role in ('admin', 'members'))
);
alter table public.churches enable row level security;
alter table public.church_logins enable row level security;

create or replace function public.my_church() returns uuid
language sql stable security definer set search_path = public as $$
  select church_id from public.church_logins where user_id = auth.uid()
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.church_logins where user_id = auth.uid() and role = 'admin')
$$;
grant execute on function public.my_church() to anon, authenticated;

drop policy if exists "own church" on public.churches;
create policy "own church" on public.churches for select to authenticated using (id = public.my_church());
drop policy if exists "admin renames church" on public.churches;
create policy "admin renames church" on public.churches for update to authenticated using (id = public.my_church() and public.is_admin()) with check (id = public.my_church());
drop policy if exists "own login" on public.church_logins;
create policy "own login" on public.church_logins for select to authenticated using (user_id = auth.uid());
grant select, update (name) on public.churches to authenticated;
grant select on public.church_logins to authenticated;

-- Newlife = the first church; the two existing sign-ins belong to it
insert into public.churches (name, code, contact_email) values ('Newlife', 'newlife', '') on conflict (code) do nothing;
insert into public.church_logins (user_id, church_id, role)
  select u.id, (select id from public.churches where code = 'newlife'), case when u.email = 'admin@newlife-choir.app' then 'admin' else 'members' end
  from auth.users u where u.email in ('admin@newlife-choir.app', 'choir@newlife-choir.app')
on conflict (user_id) do nothing;

-- 2. Every table belongs to a church; nobody sees another church's rows
do $$ declare t text; nl uuid := (select id from public.churches where code = 'newlife'); begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('churches', 'church_logins', 'push_keys') loop
    execute format('alter table public.%I add column if not exists church_id uuid references public.churches(id) on delete cascade', t);
    execute format('update public.%I set church_id = %L where church_id is null', t, nl);
    execute format('alter table public.%I alter column church_id set not null', t);
    execute format('alter table public.%I alter column church_id set default public.my_church()', t);
    execute format('create index if not exists %I on public.%I (church_id)', t || '_church', t);
    execute format('drop policy if exists "only own church" on public.%I', t);
    execute format('create policy "only own church" on public.%I as restrictive for all to public using (church_id = public.my_church()) with check (church_id = public.my_church())', t);
  end loop;
end $$;

-- Unique keys now per church
alter table public.sundays drop constraint if exists sundays_date_key;
alter table public.sundays add constraint sundays_church_date_key unique (church_id, date);
alter table public.settings drop constraint if exists settings_pkey;
alter table public.settings add primary key (church_id, id);
alter table public.notif_log drop constraint if exists notif_log_pkey;
alter table public.notif_log add primary key (church_id, rule, member_key, ref);

-- 3. Functions that work with one member: only members of your own church
create or replace function public.in_my_church(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where id = p_member and church_id = public.my_church())
$$;
create or replace function public.my_member() returns uuid
language sql stable security definer set search_path = public as $$
  select ls.member_id from public.leader_sessions ls join public.members m on m.id = ls.member_id
  where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and m.active and m.church_id = public.my_church()
$$;
create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
    where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and p = any(m.permissions) and m.active and m.church_id = public.my_church())
$$;
create or replace function public.is_leader() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
    where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and cardinality(m.permissions) > 0 and m.active and m.church_id = public.my_church())
$$;
create or replace function public.generate_member_code(p_member uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare code text := lpad((floor(random() * 1000000))::int::text, 6, '0');
begin
  if not public.has_perm('members') or not public.in_my_church(p_member) then raise exception 'Only the admin can make sign-in codes'; end if;
  insert into public.member_codes(member_id, code_hash, expires_at, tries, church_id) values (p_member, crypt(code, gen_salt('bf')), now() + interval '7 days', 0, public.my_church())
  on conflict (member_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0;
  return code;
end $$;
create or replace function public.redeem_member_code(p_member uuid, p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare c public.member_codes;
begin
  if not public.in_my_church(p_member) then return false; end if;
  select * into c from public.member_codes where member_id = p_member;
  if not found or c.expires_at <= now() or c.tries >= 5 then return false; end if;
  if c.code_hash <> crypt(p_code, c.code_hash) then update public.member_codes set tries = tries + 1 where member_id = p_member; return false; end if;
  delete from public.member_codes where member_id = p_member;
  insert into public.leader_sessions(session_id, member_id, church_id) values (auth.jwt() ->> 'session_id', p_member, public.my_church())
  on conflict (session_id) do update set member_id = excluded.member_id, created_at = now(), church_id = excluded.church_id;
  return true;
end $$;
create or replace function public.sign_out_member(p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm('members') or not public.in_my_church(p_member) then raise exception 'Only the admin can do this'; end if;
  delete from public.leader_sessions where member_id = p_member;
  delete from public.member_codes where member_id = p_member;
end $$;
create or replace function public.set_leader_pin(p_member uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() or not public.in_my_church(p_member) then raise exception 'Only the admin can set leader PINs'; end if;
  insert into public.leader_pins(member_id, pin_hash, church_id) values (p_member, crypt(p_pin, gen_salt('bf')), public.my_church())
  on conflict (member_id) do update set pin_hash = excluded.pin_hash;
  delete from public.leader_sessions where member_id = p_member;
end $$;
create or replace function public.unlock_leader(p_member uuid, p_pin text) returns text[]
language plpgsql security definer set search_path = public, extensions as $$
declare perms text[];
begin
  if not public.in_my_church(p_member) or not exists (select 1 from public.leader_pins where member_id = p_member and pin_hash = crypt(p_pin, pin_hash)) then raise exception 'Wrong PIN'; end if;
  insert into public.leader_sessions(session_id, member_id, church_id) values (auth.jwt() ->> 'session_id', p_member, public.my_church())
  on conflict (session_id) do update set member_id = excluded.member_id, created_at = now(), church_id = excluded.church_id;
  select permissions into perms from public.members where id = p_member;
  return perms;
end $$;
create or replace function public.accept_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests; newname text; pos int; cur text; d date;
begin
  select * into r from public.swap_requests where id = p_id and status = 'pending' and church_id = public.my_church();
  if not found then raise exception 'This request is no longer open'; end if;
  select s.date into d from public.sunday_parts p join public.sundays s on s.id = p.sunday_id where p.id = r.part_id;
  if d < current_date then raise exception 'This service is over'; end if;
  if r.to_member_id is distinct from public.my_member() and not public.has_perm('roster') then raise exception 'Only the asked person can accept'; end if;
  select name into newname from public.members where id = r.to_member_id;
  select singer into cur from public.sunday_parts where id = r.part_id;
  pos := strpos(lower(cur), lower(r.from_name));
  if pos = 0 then raise exception 'That person is no longer on this part'; end if;
  perform set_config('choir.swap', 'on', true);
  update public.sunday_parts set singer = trim(overlay(cur placing newname from pos for length(r.from_name))) where id = r.part_id;
  update public.swap_requests set status = 'accepted' where id = p_id;
end $$;
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_agent text default '') returns boolean
language plpgsql security definer set search_path = public as $$
declare k text := public.my_author();
begin
  if k is null or k = '' or public.my_church() is null then return false; end if;
  insert into public.push_subs(endpoint, p256dh, auth, member_key, agent, church_id) values (p_endpoint, p_p256dh, p_auth, k, left(coalesce(p_agent, ''), 200), public.my_church())
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, member_key = excluded.member_key, agent = excluded.agent, church_id = excluded.church_id;
  return true;
end $$;

-- 4. Files: each church in its own folder, with a storage limit
create or replace function public.church_storage_used() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(size), 0)::bigint from public.part_audio where church_id = public.my_church()
$$;
create or replace function public.guard_audio_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim bigint := (select storage_limit_mb from public.churches where id = new.church_id)::bigint * 1048576;
begin
  if (select coalesce(sum(size), 0) from public.part_audio where church_id = new.church_id) + new.size > lim then
    raise exception 'Your church''s storage is full. Free space in Admin tools › Free space.';
  end if;
  return new;
end $$;
drop trigger if exists guard_audio_limit on public.part_audio;
create trigger guard_audio_limit before insert on public.part_audio for each row execute function public.guard_audio_limit();
drop policy if exists "upload audio" on storage.objects;
create policy "upload audio" on storage.objects for insert to authenticated with check (bucket_id = 'audio' and (storage.foldername(name))[1] = public.my_church()::text);
drop policy if exists "delete audio" on storage.objects;
create policy "delete audio" on storage.objects for delete to authenticated using (bucket_id = 'audio' and ((storage.foldername(name))[1] = public.my_church()::text or (public.is_admin() and public.my_church() = (select id from public.churches where code = 'newlife'))));

select 'churches: ' || (select count(*) from public.churches) || ', logins: ' || (select count(*) from public.church_logins)
  || ', tables with church: ' || (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'church_id')
  || ', policies: ' || (select count(*) from pg_policies where schemaname = 'public' and policyname = 'only own church') as result;
