-- Newlife Choir app: database setup.
-- Run this once in Supabase: SQL Editor > New query > paste > Run.

-- Who is the admin? The admin signs in with this fixed address (created in Authentication > Users).
create or replace function public.is_admin() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'admin@newlife-choir.app'
$$;

-- Song library -------------------------------------------------------------
create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  version_label text not null default '',
  language text not null default 'English',
  default_key text not null default '',
  sheet text not null default '',          -- number/chord lines + lyric lines, blank line = new part, "> " = translation
  notes text not null default '',
  status text not null default 'ready' check (status in ('ready','pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Template of service parts (only admin edits) -----------------------------
create table if not exists public.template_parts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default '#6B2E6B',
  position int not null default 0
);

-- Sundays ------------------------------------------------------------------
create table if not exists public.sundays (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  subtitle text not null default ''
);

create table if not exists public.sunday_parts (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  name text not null,
  color text not null default '#6B2E6B',
  position int not null default 0,
  singer text not null default '',
  notes text not null default '',          -- formatted text (bold, colours, sizes)
  band_key text not null default ''
);

create table if not exists public.sunday_songs (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.sunday_parts(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  position int not null default 0
);

-- Choir members may fill in singer / notes / key, but not change the boxes.
create or replace function public.guard_sunday_parts() returns trigger
language plpgsql as $$
begin
  if public.is_admin() then return coalesce(new, old); end if;
  if tg_op <> 'UPDATE' then raise exception 'Only the admin can add or remove service parts'; end if;
  if new.name is distinct from old.name or new.color is distinct from old.color
     or new.position is distinct from old.position or new.sunday_id is distinct from old.sunday_id then
    raise exception 'Only the admin can change service parts';
  end if;
  return new;
end $$;
drop trigger if exists guard_sunday_parts on public.sunday_parts;
create trigger guard_sunday_parts before insert or update or delete on public.sunday_parts
  for each row execute function public.guard_sunday_parts();

-- New songs from the choir always wait for the admin.
create or replace function public.guard_songs() returns trigger
language plpgsql as $$
begin
  if not public.is_admin() then new.status := 'pending'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists guard_songs on public.songs;
create trigger guard_songs before insert or update on public.songs
  for each row execute function public.guard_songs();

-- Row level security ---------------------------------------------------------
alter table public.songs enable row level security;
alter table public.template_parts enable row level security;
alter table public.sundays enable row level security;
alter table public.sunday_parts enable row level security;
alter table public.sunday_songs enable row level security;

drop policy if exists "read songs" on public.songs;
drop policy if exists "add songs" on public.songs;
drop policy if exists "admin edits songs" on public.songs;
drop policy if exists "admin deletes songs" on public.songs;
create policy "read songs" on public.songs for select to authenticated using (true);
create policy "add songs" on public.songs for insert to authenticated with check (true);
create policy "admin edits songs" on public.songs for update to authenticated using (public.is_admin());
create policy "admin deletes songs" on public.songs for delete to authenticated using (public.is_admin());

drop policy if exists "read template" on public.template_parts;
drop policy if exists "admin template" on public.template_parts;
create policy "read template" on public.template_parts for select to authenticated using (true);
create policy "admin template" on public.template_parts for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read sundays" on public.sundays;
drop policy if exists "admin sundays" on public.sundays;
create policy "read sundays" on public.sundays for select to authenticated using (true);
create policy "admin sundays" on public.sundays for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "all parts" on public.sunday_parts;
create policy "all parts" on public.sunday_parts for all to authenticated using (true) with check (true);

drop policy if exists "all list songs" on public.sunday_songs;
create policy "all list songs" on public.sunday_songs for all to authenticated using (true) with check (true);

-- Live updates for everyone
do $$ begin
  begin alter publication supabase_realtime add table public.songs; exception when others then null; end;
  begin alter publication supabase_realtime add table public.sundays; exception when others then null; end;
  begin alter publication supabase_realtime add table public.sunday_parts; exception when others then null; end;
  begin alter publication supabase_realtime add table public.sunday_songs; exception when others then null; end;
  begin alter publication supabase_realtime add table public.template_parts; exception when others then null; end;
end $$;

-- Default service parts
insert into public.template_parts (name, color, position)
select * from (values
  ('Chargeup songs', '#3F5BA9', 1),
  ('Opening songs', '#B4602B', 2),
  ('Worship songs', '#6B2E6B', 3),
  ('Special song', '#2F6A9E', 4),
  ('Praise songs', '#2D7A5C', 5),
  ('Thanksgiving praise', '#A23B5A', 6)
) v(name, color, position)
where not exists (select 1 from public.template_parts);

-- Members, rehearsals, attendance ------------------------------------------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  section text not null default '',        -- Soprano, Alto, Tenor, Bass, Band, Media
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.rehearsals (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time text not null default '',
  place text not null default '',
  notes text not null default ''
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  event_id uuid not null,                  -- a rehearsal id or a Sunday id
  status text not null check (status in ('yes','maybe','no')),
  note text not null default '',
  updated_at timestamptz not null default now(),
  unique (member_id, event_id)
);

alter table public.members enable row level security;
alter table public.rehearsals enable row level security;
alter table public.attendance enable row level security;

drop policy if exists "read members" on public.members;
drop policy if exists "admin members" on public.members;
create policy "read members" on public.members for select to authenticated using (true);
create policy "admin members" on public.members for insert to authenticated with check (public.is_admin());
drop policy if exists "admin delete members" on public.members;
drop policy if exists "update members" on public.members;
create policy "admin delete members" on public.members for delete to authenticated using (public.is_admin());
create policy "update members" on public.members for update to authenticated using (true) with check (true);

-- Members may switch their own "always there" setting; everything else only the admin.
alter table public.members add column if not exists reliable boolean not null default false;
create or replace function public.guard_members() returns trigger
language plpgsql as $$
begin
  if public.is_admin() then return new; end if;
  if new.name is distinct from old.name or new.section is distinct from old.section or new.active is distinct from old.active then
    raise exception 'Only the admin can change members';
  end if;
  return new;
end $$;
drop trigger if exists guard_members on public.members;
create trigger guard_members before update on public.members for each row execute function public.guard_members();

drop policy if exists "read rehearsals" on public.rehearsals;
drop policy if exists "admin rehearsals" on public.rehearsals;
create policy "read rehearsals" on public.rehearsals for select to authenticated using (true);
create policy "admin rehearsals" on public.rehearsals for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "all attendance" on public.attendance;
create policy "all attendance" on public.attendance for all to authenticated using (true) with check (true);

do $$ begin
  begin alter publication supabase_realtime add table public.members; exception when others then null; end;
  begin alter publication supabase_realtime add table public.rehearsals; exception when others then null; end;
  begin alter publication supabase_realtime add table public.attendance; exception when others then null; end;
end $$;

-- Leaders: members with extra rights, unlocked on a phone with their personal PIN ----------
create extension if not exists pgcrypto;
alter table public.members add column if not exists permissions text[] not null default '{}';

create table if not exists public.leader_pins (member_id uuid primary key references public.members(id) on delete cascade, pin_hash text not null);
create table if not exists public.leader_sessions (session_id text primary key, member_id uuid not null references public.members(id) on delete cascade, created_at timestamptz not null default now());
alter table public.leader_pins enable row level security;      -- no policies: nobody reads these directly
alter table public.leader_sessions enable row level security;

create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
    where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and p = any(m.permissions) and m.active)
$$;

create or replace function public.set_leader_pin(p_member uuid, p_pin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can set leader PINs'; end if;
  insert into public.leader_pins(member_id, pin_hash) values (p_member, crypt(p_pin, gen_salt('bf')))
  on conflict (member_id) do update set pin_hash = excluded.pin_hash;
  delete from public.leader_sessions where member_id = p_member;
end $$;

create or replace function public.unlock_leader(p_member uuid, p_pin text) returns text[]
language plpgsql security definer set search_path = public as $$
declare perms text[];
begin
  if not exists (select 1 from public.leader_pins where member_id = p_member and pin_hash = crypt(p_pin, pin_hash)) then
    raise exception 'Wrong PIN';
  end if;
  insert into public.leader_sessions(session_id, member_id) values (auth.jwt() ->> 'session_id', p_member)
  on conflict (session_id) do update set member_id = excluded.member_id, created_at = now();
  select permissions into perms from public.members where id = p_member;
  return perms;
end $$;

create or replace function public.lock_leader() returns void
language sql security definer set search_path = public as $$
  delete from public.leader_sessions where session_id = auth.jwt() ->> 'session_id'
$$;

-- Use the rights in the rules
create or replace function public.guard_members() returns trigger
language plpgsql as $$
begin
  if public.is_admin() then return new; end if;
  if new.permissions is distinct from old.permissions then raise exception 'Only the admin can give rights'; end if;
  if public.has_perm('members') then return new; end if;
  if new.name is distinct from old.name or new.section is distinct from old.section or new.active is distinct from old.active then
    raise exception 'Only the admin can change members';
  end if;
  return new;
end $$;

create or replace function public.guard_sunday_parts() returns trigger
language plpgsql as $$
begin
  if public.has_perm('parts') then return coalesce(new, old); end if;
  if tg_op <> 'UPDATE' then raise exception 'You may not add or remove service parts'; end if;
  if new.name is distinct from old.name or new.color is distinct from old.color
     or new.position is distinct from old.position or new.sunday_id is distinct from old.sunday_id then
    raise exception 'You may not change service parts';
  end if;
  if new.singer is distinct from old.singer and not public.has_perm('roster') and current_setting('choir.swap', true) is distinct from 'on' then
    raise exception 'Only the roster planners can change who is singing';
  end if;
  return new;
end $$;

create or replace function public.guard_songs() returns trigger
language plpgsql as $$
begin
  if not public.has_perm('songs') then new.status := 'pending'; end if;
  new.updated_at := now();
  return new;
end $$;

drop policy if exists "admin edits songs" on public.songs;
drop policy if exists "admin deletes songs" on public.songs;
create policy "admin edits songs" on public.songs for update to authenticated using (public.has_perm('songs'));
create policy "admin deletes songs" on public.songs for delete to authenticated using (public.has_perm('songs'));
drop policy if exists "admin sundays" on public.sundays;
create policy "admin sundays" on public.sundays for all to authenticated using (public.has_perm('services')) with check (public.has_perm('services'));
drop policy if exists "admin rehearsals" on public.rehearsals;
create policy "admin rehearsals" on public.rehearsals for all to authenticated using (public.has_perm('rehearsals')) with check (public.has_perm('rehearsals'));
drop policy if exists "admin members" on public.members;
drop policy if exists "admin delete members" on public.members;
create policy "admin members" on public.members for insert to authenticated with check (public.has_perm('members'));
create policy "admin delete members" on public.members for delete to authenticated using (public.has_perm('members'));

-- Swap requests ------------------------------------------------------------------------
create table if not exists public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.sunday_parts(id) on delete cascade,
  from_name text not null,
  to_member_id uuid not null references public.members(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now()
);
alter table public.swap_requests enable row level security;
drop policy if exists "all swaps" on public.swap_requests;
create policy "all swaps" on public.swap_requests for all to authenticated using (true) with check (true);
do $$ begin begin alter publication supabase_realtime add table public.swap_requests; exception when others then null; end; end $$;

-- Accepting puts the new name into the roster
create or replace function public.accept_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests; newname text;
begin
  select * into r from public.swap_requests where id = p_id and status = 'pending';
  if not found then raise exception 'This request is no longer open'; end if;
  select name into newname from public.members where id = r.to_member_id;
  perform set_config('choir.swap', 'on', true);
  update public.sunday_parts set singer = trim(regexp_replace(singer, r.from_name, newname, 'i')) where id = r.part_id;
  update public.swap_requests set status = 'accepted' where id = p_id;
end $$;

-- Personal one-time sign-in codes ------------------------------------------------------
-- After the shared choir password, each person picks their name and types a one-time code from the admin.
-- The phone is then linked to that member until they sign out. Leaders get their rights this way too.
create table if not exists public.member_codes (
  member_id uuid primary key references public.members(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null
);
alter table public.member_codes enable row level security;   -- no policies

create or replace function public.my_member() returns uuid
language sql stable security definer set search_path = public as $$
  select member_id from public.leader_sessions where session_id = coalesce(auth.jwt() ->> 'session_id', '')
$$;

create or replace function public.generate_member_code(p_member uuid) returns text
language plpgsql security definer set search_path = public as $$
declare code text := lpad((floor(random() * 1000000))::int::text, 6, '0');
begin
  if not public.has_perm('members') then raise exception 'Only the admin can make sign-in codes'; end if;
  insert into public.member_codes(member_id, code_hash, expires_at) values (p_member, crypt(code, gen_salt('bf')), now() + interval '7 days')
  on conflict (member_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return code;
end $$;

create or replace function public.redeem_member_code(p_member uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.member_codes where member_id = p_member and code_hash = crypt(p_code, code_hash) and expires_at > now()) then
    raise exception 'Wrong or expired code';
  end if;
  delete from public.member_codes where member_id = p_member;            -- one use only
  insert into public.leader_sessions(session_id, member_id) values (auth.jwt() ->> 'session_id', p_member)
  on conflict (session_id) do update set member_id = excluded.member_id, created_at = now();
end $$;

-- People answer only for themselves (leaders with the rehearsal right can answer for others)
drop policy if exists "all attendance" on public.attendance;
drop policy if exists "read attendance" on public.attendance;
drop policy if exists "write own attendance" on public.attendance;
create policy "read attendance" on public.attendance for select to authenticated using (true);
create policy "write own attendance" on public.attendance for all to authenticated
  using (member_id = public.my_member() or public.has_perm('rehearsals'))
  with check (member_id = public.my_member() or public.has_perm('rehearsals'));

-- Only the asked person can accept a swap
create or replace function public.accept_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests; newname text;
begin
  select * into r from public.swap_requests where id = p_id and status = 'pending';
  if not found then raise exception 'This request is no longer open'; end if;
  if r.to_member_id is distinct from public.my_member() and not public.has_perm('roster') then raise exception 'Only the asked person can accept'; end if;
  select name into newname from public.members where id = r.to_member_id;
  perform set_config('choir.swap', 'on', true);
  update public.sunday_parts set singer = trim(regexp_replace(singer, r.from_name, newname, 'i')) where id = r.part_id;
  update public.swap_requests set status = 'accepted' where id = p_id;
end $$;

-- Absences: a person marks a period when they are away (counts as "not coming") ---------
create table if not exists public.absences (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.absences enable row level security;
drop policy if exists "read absences" on public.absences;
drop policy if exists "write own absences" on public.absences;
create policy "read absences" on public.absences for select to authenticated using (true);
create policy "write own absences" on public.absences for all to authenticated
  using (member_id = public.my_member() or public.has_perm('rehearsals'))
  with check (member_id = public.my_member() or public.has_perm('rehearsals'));
do $$ begin
  begin alter publication supabase_realtime add table public.absences; exception when others then null; end;
end $$;

-- Safety fixes (review 2026-12-12) ------------------------------------------------------
-- 1. Sign-in codes: after 5 wrong tries the code stops working (no guessing).
alter table public.member_codes add column if not exists tries int not null default 0;
create or replace function public.redeem_member_code(p_member uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.member_codes;
begin
  select * into c from public.member_codes where member_id = p_member;
  if not found or c.expires_at <= now() or c.tries >= 5 then raise exception 'Wrong or expired code'; end if;
  if c.code_hash <> crypt(p_code, c.code_hash) then
    update public.member_codes set tries = tries + 1 where member_id = p_member;
    raise exception 'Wrong or expired code';
  end if;
  delete from public.member_codes where member_id = p_member;            -- one use only
  insert into public.leader_sessions(session_id, member_id) values (auth.jwt() ->> 'session_id', p_member)
  on conflict (session_id) do update set member_id = excluded.member_id, created_at = now();
end $$;

-- 2. A member who is "Not active" is no longer anyone on any phone.
create or replace function public.my_member() returns uuid
language sql stable security definer set search_path = public as $$
  select ls.member_id from public.leader_sessions ls join public.members m on m.id = ls.member_id
  where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and m.active
$$;

-- 3. Lost phone: the admin signs a person out on all their phones.
create or replace function public.sign_out_member(p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm('members') then raise exception 'Only the admin can do this'; end if;
  delete from public.leader_sessions where member_id = p_member;
  delete from public.member_codes where member_id = p_member;
end $$;

-- 4. Only you (or the members right) can tick "always there" for you.
create or replace function public.guard_members() returns trigger
language plpgsql as $$
begin
  if public.is_admin() then return new; end if;
  if new.permissions is distinct from old.permissions then raise exception 'Only the admin can give rights'; end if;
  if public.has_perm('members') then return new; end if;
  if new.name is distinct from old.name or new.section is distinct from old.section or new.active is distinct from old.active then
    raise exception 'Only the admin can change members';
  end if;
  if new.reliable is distinct from old.reliable and old.id is distinct from public.my_member() then
    raise exception 'You can only change this for yourself';
  end if;
  return new;
end $$;

-- 5. Swap requests: only the scheduled person (or roster planners) can ask; only the asked person can answer.
drop policy if exists "all swaps" on public.swap_requests;
drop policy if exists "read swaps" on public.swap_requests;
drop policy if exists "ask swaps" on public.swap_requests;
drop policy if exists "answer swaps" on public.swap_requests;
drop policy if exists "cancel swaps" on public.swap_requests;
create policy "read swaps" on public.swap_requests for select to authenticated using (true);
create policy "ask swaps" on public.swap_requests for insert to authenticated with check (
  public.has_perm('roster') or lower(from_name) = (select lower(name) from public.members where id = public.my_member()));
create policy "answer swaps" on public.swap_requests for update to authenticated using (
  public.has_perm('roster') or to_member_id = public.my_member()
  or lower(from_name) = (select lower(name) from public.members where id = public.my_member()));
create policy "cancel swaps" on public.swap_requests for delete to authenticated using (
  public.has_perm('roster') or lower(from_name) = (select lower(name) from public.members where id = public.my_member()));
-- and the name swap no longer treats names as patterns
create or replace function public.accept_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests; newname text; pos int; cur text;
begin
  select * into r from public.swap_requests where id = p_id and status = 'pending';
  if not found then raise exception 'This request is no longer open'; end if;
  if r.to_member_id is distinct from public.my_member() and not public.has_perm('roster') then raise exception 'Only the asked person can accept'; end if;
  select name into newname from public.members where id = r.to_member_id;
  select singer into cur from public.sunday_parts where id = r.part_id;
  pos := strpos(lower(cur), lower(r.from_name));
  if pos = 0 then raise exception 'That person is no longer on this part'; end if;
  perform set_config('choir.swap', 'on', true);
  update public.sunday_parts set singer = trim(overlay(cur placing newname from pos for length(r.from_name))) where id = r.part_id;
  update public.swap_requests set status = 'accepted' where id = p_id;
end $$;

-- 6. Deleting a rehearsal or service also deletes its attendance answers.
create or replace function public.clean_attendance() returns trigger
language plpgsql security definer set search_path = public as $$
begin delete from public.attendance where event_id = old.id; return old; end $$;
drop trigger if exists clean_attendance_r on public.rehearsals;
drop trigger if exists clean_attendance_s on public.sundays;
create trigger clean_attendance_r after delete on public.rehearsals for each row execute function public.clean_attendance();
create trigger clean_attendance_s after delete on public.sundays for each row execute function public.clean_attendance();

-- Review round 2 -------------------------------------------------------------------------
-- Deleted songs that are still in old lists are hidden, not removed.
alter table public.songs add column if not exists archived boolean not null default false;
-- A swap can't be accepted after the service day (unanswered requests expire).
create or replace function public.accept_swap(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.swap_requests; newname text; pos int; cur text; d date;
begin
  select * into r from public.swap_requests where id = p_id and status = 'pending';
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

-- Events (concerts, weddings, church events) with a flyer ----------------------------------
-- An event is a row in "sundays" with kind = 'event'. choir_sings = false: church event without a choir programme.
alter table public.sundays add column if not exists kind text not null default 'service' check (kind in ('service','event'));
alter table public.sundays add column if not exists title text not null default '';
alter table public.sundays add column if not exists time text not null default '';
alter table public.sundays add column if not exists place text not null default '';
alter table public.sundays add column if not exists description text not null default '';
alter table public.sundays add column if not exists flyer_url text not null default '';
alter table public.sundays add column if not exists choir_sings boolean not null default true;
alter table public.rehearsals add column if not exists event_id uuid references public.sundays(id) on delete set null;
-- Flyer pictures: anyone with the link can see them (so they can be shared), only "services" can upload.
insert into storage.buckets (id, name, public) values ('flyers', 'flyers', true) on conflict (id) do nothing;
drop policy if exists "upload flyers" on storage.objects;
create policy "upload flyers" on storage.objects for insert to authenticated with check (bucket_id = 'flyers' and public.has_perm('services'));
drop policy if exists "delete flyers" on storage.objects;
create policy "delete flyers" on storage.objects for delete to authenticated using (bucket_id = 'flyers' and public.has_perm('services'));

-- ---------------------------------------------------------------
-- Access for the app (signed-in users only). Row Level Security
-- above still decides which rows each person may see or change.
-- ---------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Fix (2026-12-12): on Supabase, pgcrypto (crypt, gen_salt) lives in the "extensions" schema.
-- Without this, making and using sign-in codes fails.
alter function public.generate_member_code(uuid) set search_path = public, extensions;
alter function public.redeem_member_code(uuid, text) set search_path = public, extensions;
alter function public.set_leader_pin(uuid, text) set search_path = public, extensions;
alter function public.unlock_leader(uuid, text) set search_path = public, extensions;
-- Sign-in code lock: a wrong try must be counted. Raising an error undid the count,
-- so the function now answers true (signed in) or false (wrong code) instead.
drop function if exists public.redeem_member_code(uuid, text);
create function public.redeem_member_code(p_member uuid, p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare c public.member_codes;
begin
  select * into c from public.member_codes where member_id = p_member;
  if not found or c.expires_at <= now() or c.tries >= 5 then return false; end if;
  if c.code_hash <> crypt(p_code, c.code_hash) then
    update public.member_codes set tries = tries + 1 where member_id = p_member;
    return false;
  end if;
  delete from public.member_codes where member_id = p_member;            -- one use only
  insert into public.leader_sessions(session_id, member_id) values (auth.jwt() ->> 'session_id', p_member)
  on conflict (session_id) do update set member_id = excluded.member_id, created_at = now();
  return true;
end $$;
grant execute on function public.redeem_member_code(uuid, text) to authenticated;
revoke execute on function public.redeem_member_code(uuid, text) from anon, public;
-- A new sign-in code starts with 0 wrong tries (before, a locked person stayed locked).
create or replace function public.generate_member_code(p_member uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare code text := lpad((floor(random() * 1000000))::int::text, 6, '0');
begin
  if not public.has_perm('members') then raise exception 'Only the admin can make sign-in codes'; end if;
  insert into public.member_codes(member_id, code_hash, expires_at, tries) values (p_member, crypt(code, gen_salt('bf')), now() + interval '7 days', 0)
  on conflict (member_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0;
  return code;
end $$;
-- Deleting a flyer needs read access to it too (the bucket is public anyway).
drop policy if exists "read flyers" on storage.objects;
create policy "read flyers" on storage.objects for select to authenticated using (bucket_id = 'flyers');

-- App settings (2026-12-13): e.g. the choir/church name shown under "One Accord". Everyone can read, only the admin changes.
create table if not exists public.settings (id text primary key, value text not null default '');
alter table public.settings enable row level security;
drop policy if exists "read settings" on public.settings;
drop policy if exists "admin writes settings" on public.settings;
create policy "read settings" on public.settings for select to anon, authenticated using (true);
create policy "admin writes settings" on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.settings to anon, authenticated;
grant insert, update, delete on public.settings to authenticated;
insert into public.settings (id, value) values ('choir_name', 'Newlife Choir') on conflict (id) do nothing;
do $$ begin begin alter publication supabase_realtime add table public.settings; exception when others then null; end; end $$;

-- =====================================================================================
-- Moderators (2026-12-14): moderator roster, running order, scripts, teleprompter,
-- announcements, live notes to media & band. Safe to run more than once.
-- =====================================================================================
-- 1. Moderator roster: a "Moderator" row among the parts of each service, so My roster,
--    By person, the table, swaps and the "planned twice" warning work for moderators too.
alter table public.sunday_parts add column if not exists kind text not null default 'choir';
alter table public.template_parts add column if not exists kind text not null default 'choir';
insert into public.template_parts (name, color, position, kind)
select 'Moderator', '#8C6A1E', 0, 'moderator'
where not exists (select 1 from public.template_parts where kind = 'moderator');
-- Existing services and choir events get their Moderator row (the guard trigger is paused for this one insert).
alter table public.sunday_parts disable trigger guard_sunday_parts;
insert into public.sunday_parts (sunday_id, name, color, position, kind, singer, band_key, notes)
select s.id, 'Moderator', '#8C6A1E', 0, 'moderator', '', '', ''
from public.sundays s
where exists (select 1 from public.sunday_parts p where p.sunday_id = s.id)
  and not exists (select 1 from public.sunday_parts p where p.sunday_id = s.id and p.kind = 'moderator');
alter table public.sunday_parts enable trigger guard_sunday_parts;

create or replace function public.guard_sunday_parts() returns trigger
language plpgsql as $$
begin
  if public.has_perm('parts') then return coalesce(new, old); end if;
  if tg_op <> 'UPDATE' then raise exception 'You may not add or remove service parts'; end if;
  if new.name is distinct from old.name or new.color is distinct from old.color or new.kind is distinct from old.kind
     or new.position is distinct from old.position or new.sunday_id is distinct from old.sunday_id then
    raise exception 'You may not change service parts';
  end if;
  if new.singer is distinct from old.singer and not public.has_perm('roster') and current_setting('choir.swap', true) is distinct from 'on' then
    raise exception 'Only the roster planners can change who is singing';
  end if;
  return new;
end $$;

-- Who may prepare a service: the admin, every leader (any right), and the people planned as its moderator.
create or replace function public.can_moderate(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
    or exists (select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
               where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and m.active and cardinality(m.permissions) > 0)
    or exists (select 1 from public.sunday_parts p join public.members m on m.id = public.my_member()
               where p.sunday_id = sid and p.kind = 'moderator' and strpos(lower(p.singer), lower(m.name)) > 0)
$$;
-- Personal notes belong to one person ('admin' for the admin).
create or replace function public.my_author() returns text
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then 'admin' else public.my_member()::text end
$$;

-- 2. Running order (programme) of a service or event
create table if not exists public.programme_items (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  position int not null default 0,
  title text not null default '',
  kind text not null default 'item' check (kind in ('item','part','announcements')),
  part_id uuid references public.sunday_parts(id) on delete set null,
  person text not null default '',
  start_time text not null default '',     -- 'HH:MM'; empty = right after the item before
  minutes int not null default 5,
  created_at timestamptz not null default now()
);
-- 3. What the moderator says for each item, and the people being introduced (only moderators/leaders/admin)
create table if not exists public.programme_scripts (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null unique references public.programme_items(id) on delete cascade,
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  script text not null default '',
  people jsonb not null default '[]'        -- [{name, title, say}]
);
create table if not exists public.moderator_notes (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  author text not null,
  text text not null default '',
  updated_at timestamptz not null default now(),
  unique (sunday_id, author)
);
-- 5. Announcements read out by the moderator
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  position int not null default 0,
  title text not null default '',
  body text not null default '',
  done boolean not null default false,
  event_id uuid references public.sundays(id) on delete set null,
  created_at timestamptz not null default now()
);
-- 6. Live: short notes to media & band, and which item is running now
create table if not exists public.live_notes (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  text text not null,
  from_name text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.service_live (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null unique references public.sundays(id) on delete cascade,
  item_id uuid references public.programme_items(id) on delete set null,
  started_at timestamptz not null default now()
);

alter table public.programme_items enable row level security;
alter table public.programme_scripts enable row level security;
alter table public.moderator_notes enable row level security;
alter table public.announcements enable row level security;
alter table public.live_notes enable row level security;
alter table public.service_live enable row level security;

drop policy if exists "read programme" on public.programme_items;
drop policy if exists "write programme" on public.programme_items;
create policy "read programme" on public.programme_items for select to authenticated using (true);
create policy "write programme" on public.programme_items for all to authenticated using (public.can_moderate(sunday_id)) with check (public.can_moderate(sunday_id));
drop policy if exists "moderators scripts" on public.programme_scripts;
create policy "moderators scripts" on public.programme_scripts for all to authenticated using (public.can_moderate(sunday_id)) with check (public.can_moderate(sunday_id));
drop policy if exists "own notes" on public.moderator_notes;
create policy "own notes" on public.moderator_notes for all to authenticated using (author = public.my_author()) with check (author = public.my_author());
drop policy if exists "read announcements" on public.announcements;
drop policy if exists "write announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated using (true);
create policy "write announcements" on public.announcements for all to authenticated using (public.can_moderate(sunday_id)) with check (public.can_moderate(sunday_id));
drop policy if exists "read live notes" on public.live_notes;
drop policy if exists "write live notes" on public.live_notes;
create policy "read live notes" on public.live_notes for select to authenticated using (true);
create policy "write live notes" on public.live_notes for all to authenticated using (public.can_moderate(sunday_id)) with check (public.can_moderate(sunday_id));
drop policy if exists "read live" on public.service_live;
drop policy if exists "write live" on public.service_live;
create policy "read live" on public.service_live for select to authenticated using (true);
create policy "write live" on public.service_live for all to authenticated using (public.can_moderate(sunday_id)) with check (public.can_moderate(sunday_id));

grant select, insert, update, delete on public.programme_items, public.programme_scripts, public.moderator_notes, public.announcements, public.live_notes, public.service_live to authenticated;
grant execute on function public.can_moderate(uuid), public.my_author() to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.programme_items; exception when others then null; end;
  begin alter publication supabase_realtime add table public.programme_scripts; exception when others then null; end;
  begin alter publication supabase_realtime add table public.moderator_notes; exception when others then null; end;
  begin alter publication supabase_realtime add table public.announcements; exception when others then null; end;
  begin alter publication supabase_realtime add table public.live_notes; exception when others then null; end;
  begin alter publication supabase_realtime add table public.service_live; exception when others then null; end;
end $$;

-- ---------- Roles given by the admin / leaders (2026-12-15) ----------
-- Which views a person may use (choir, media, band, moderator). Empty = from their section.
alter table public.members add column if not exists roles text[] not null default '{}';
update public.members set roles = case when section = 'Band' then '{band}'::text[] when section = 'Media' then '{media}'::text[] else '{choir}'::text[] end where roles = '{}';
create or replace function public.guard_members() returns trigger
language plpgsql as $$
begin
  if public.is_admin() then return new; end if;
  if new.permissions is distinct from old.permissions then raise exception 'Only the admin can give rights'; end if;
  if public.has_perm('members') then return new; end if;
  if new.name is distinct from old.name or new.section is distinct from old.section or new.active is distinct from old.active then
    raise exception 'Only the admin can change members';
  end if;
  if new.roles is distinct from old.roles then raise exception 'Only the admin and leaders can change roles'; end if;
  if new.reliable is distinct from old.reliable and old.id is distinct from public.my_member() then
    raise exception 'You can only change this for yourself';
  end if;
  return new;
end $$;

-- 2026-12-15 (Bea): nobody gets a role automatically; the admin / leaders tick them.
alter table public.members alter column roles set default '{}';
update public.members set roles = '{}';

-- =====================================================================================
-- Pastors & Bible (2026-12-15): Pastor roster row, sermon plan per service,
-- personal Bible highlights / underlines / notes, moderator item timers. Safe to re-run.
-- =====================================================================================
insert into public.template_parts (name, color, position, kind)
select 'Pastor', '#2E5C8A', -1, 'pastor'
where not exists (select 1 from public.template_parts where kind = 'pastor');
alter table public.sunday_parts disable trigger guard_sunday_parts;
insert into public.sunday_parts (sunday_id, name, color, position, kind, singer, band_key, notes)
select s.id, 'Pastor', '#2E5C8A', -1, 'pastor', '', '', ''
from public.sundays s
where exists (select 1 from public.sunday_parts p where p.sunday_id = s.id)
  and not exists (select 1 from public.sunday_parts p where p.sunday_id = s.id and p.kind = 'pastor');
alter table public.sunday_parts enable trigger guard_sunday_parts;

-- Who may prepare the sermon plan: admin, every leader, and the pastor planned for that day.
create or replace function public.can_preach(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
    or exists (select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
               where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and m.active and cardinality(m.permissions) > 0)
    or exists (select 1 from public.sunday_parts p join public.members m on m.id = public.my_member()
               where p.sunday_id = sid and p.kind = 'pastor' and strpos(lower(p.singer), lower(m.name)) > 0)
$$;

-- Sermon plan of a service: title, main text, readings (shown to media / moderator).
create table if not exists public.sermons (
  id uuid primary key default gen_random_uuid(),
  sunday_id uuid not null unique references public.sundays(id) on delete cascade,
  title text not null default '',
  main_text text not null default '',
  readings jsonb not null default '[]',
  outline text not null default '',
  created_at timestamptz not null default now()
);
alter table public.sermons enable row level security;
drop policy if exists "read sermons" on public.sermons;
drop policy if exists "write sermons" on public.sermons;
create policy "read sermons" on public.sermons for select to authenticated using (true);
create policy "write sermons" on public.sermons for all to authenticated using (public.can_preach(sunday_id)) with check (public.can_preach(sunday_id));

-- Personal Bible marks: only the person who made them sees them.
create table if not exists public.bible_marks (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  version text not null default '',
  book int not null,
  chapter int not null,
  verse int not null,
  style text not null default 'yellow',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists bible_marks_author on public.bible_marks (author, book, chapter);
alter table public.bible_marks enable row level security;
drop policy if exists "own marks" on public.bible_marks;
create policy "own marks" on public.bible_marks for all to authenticated using (author = public.my_author()) with check (author = public.my_author());

-- Moderator timers per running-order item (start / pause / stop), switched on in Admin.
alter table public.service_live add column if not exists timers jsonb not null default '{}';


grant select, insert, update, delete on public.sermons, public.bible_marks to authenticated;
grant execute on function public.can_preach(uuid) to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.sermons; exception when others then null; end;
end $$;

-- My songs (Dec 2026): each person's private space. Song ideas, favourite songs, a planned list
-- for their next turn and short voice notes. Only the person who made them can see them.
create table if not exists public.my_items (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  kind text not null check (kind in ('idea','fav','plan','voice')),
  title text not null default '',
  note text not null default '',
  song_key text not null default '',
  link text not null default '',
  song_id uuid references public.songs(id) on delete cascade,
  part_id uuid references public.sunday_parts(id) on delete set null,
  song_ids uuid[] not null default '{}',
  audio text not null default '',
  status text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists my_items_author on public.my_items (author, kind);
alter table public.my_items enable row level security;
drop policy if exists "own items" on public.my_items;
create policy "own items" on public.my_items for all to authenticated using (author = public.my_author()) with check (author = public.my_author());
grant select, insert, update, delete on public.my_items to authenticated;
-- Audio on song lists (Dec 2026): files under each part of a service, plus one page that lists them all.
create table if not exists public.part_audio (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.sunday_parts(id) on delete cascade,
  sunday_id uuid not null references public.sundays(id) on delete cascade,
  title text not null default '',
  url text not null default '',
  path text not null default '',
  size bigint not null default 0,
  mime text not null default '',
  author text not null default '',
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists part_audio_sunday on public.part_audio (sunday_id);
alter table public.part_audio enable row level security;
drop policy if exists "read audio rows" on public.part_audio;
create policy "read audio rows" on public.part_audio for select to authenticated using (true);
drop policy if exists "add audio rows" on public.part_audio;
create policy "add audio rows" on public.part_audio for insert to authenticated with check (author = public.my_author());
drop policy if exists "delete audio rows" on public.part_audio;
create policy "delete audio rows" on public.part_audio for delete to authenticated using (author = public.my_author() or public.is_admin() or public.has_perm('services'));
grant select, insert, delete on public.part_audio to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.part_audio; exception when others then null; end;
end $$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', true, 26214400, array['audio/*'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "upload audio" on storage.objects;
create policy "upload audio" on storage.objects for insert to authenticated with check (bucket_id = 'audio');
drop policy if exists "read audio" on storage.objects;
create policy "read audio" on storage.objects for select to authenticated using (bucket_id = 'audio');
drop policy if exists "delete audio" on storage.objects;
create policy "delete audio" on storage.objects for delete to authenticated using (bucket_id = 'audio');
-- Song of the week (Dec 2026): members suggest, the admin and leaders approve. Also: videos allowed in the audio bucket.
create or replace function public.is_leader() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.leader_sessions ls join public.members m on m.id = ls.member_id
    where ls.session_id = coalesce(auth.jwt() ->> 'session_id', '') and cardinality(m.permissions) > 0 and m.active)
$$;
create table if not exists public.song_week (
  id uuid primary key default gen_random_uuid(),
  week date not null,
  song_id uuid not null references public.songs(id) on delete cascade,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','declined','replaced')),
  author text not null default '',
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists song_week_week on public.song_week (week);
alter table public.song_week enable row level security;
drop policy if exists "read song week" on public.song_week;
create policy "read song week" on public.song_week for select to authenticated using (true);
drop policy if exists "suggest song week" on public.song_week;
create policy "suggest song week" on public.song_week for insert to authenticated with check (author = public.my_author() and (status = 'pending' or public.is_leader()));
drop policy if exists "approve song week" on public.song_week;
create policy "approve song week" on public.song_week for update to authenticated using (public.is_leader()) with check (public.is_leader());
drop policy if exists "remove song week" on public.song_week;
create policy "remove song week" on public.song_week for delete to authenticated using (public.is_leader() or author = public.my_author());
grant select, insert, update, delete on public.song_week to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.song_week; exception when others then null; end;
end $$;
update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array['audio/*','video/*'] where id = 'audio';

-- Song of the week link (2026-12-20)
alter table public.song_week add column if not exists link text not null default '';
