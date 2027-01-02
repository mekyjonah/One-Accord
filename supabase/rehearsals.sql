-- One Accord: cancel and postpone rehearsals (admin and leaders with the right 'rehearsals').
alter table public.rehearsals add column if not exists status text not null default 'planned' check (status in ('planned','cancelled'));
alter table public.rehearsals add column if not exists moved_from date;              -- the day it was first planned for
alter table public.rehearsals add column if not exists reason text not null default '';

-- Changes the rehearsal and writes the Inbox message in one go. Runs with the rights of the caller, so the
-- usual rules (own church, right 'rehearsals', leaders write to the Inbox) still apply.
create or replace function public.change_rehearsal(p_id uuid, p_action text, p_date date, p_time text, p_place text, p_reason text, p_title text, p_body text, p_author text)
returns void language plpgsql security invoker set search_path = public as $$
declare r public.rehearsals; today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if not public.has_perm('rehearsals') then raise exception 'You may not change rehearsals'; end if;
  select * into r from public.rehearsals where id = p_id for update;
  if not found then raise exception 'This rehearsal is no longer there'; end if;
  if r.date < today then raise exception 'This rehearsal is over'; end if;
  if p_action = 'cancel' then
    if r.status = 'cancelled' then raise exception 'This rehearsal is already cancelled'; end if;
    update public.rehearsals set status = 'cancelled', reason = coalesce(p_reason, '') where id = p_id;
  elsif p_action = 'restore' then
    if r.status = 'planned' then raise exception 'This rehearsal is already planned'; end if;
    update public.rehearsals set status = 'planned', reason = '' where id = p_id;
  elsif p_action = 'postpone' then
    if p_date is null or p_date < today then raise exception 'Please choose a day that is still to come'; end if;
    update public.rehearsals set status = 'planned', reason = coalesce(p_reason, ''), date = p_date, time = coalesce(p_time, ''), place = coalesce(p_place, ''),
      moved_from = nullif(coalesce(r.moved_from, r.date), p_date) where id = p_id;
    delete from public.attendance where event_id = p_id;  -- the answers were for the old day
  else raise exception 'Unknown action'; end if;
  insert into public.inbox_messages (kind, title, body, roles, author_name)
    values ('message', coalesce(p_title, ''), coalesce(p_body, ''), array['choir','band','media'], coalesce(p_author, ''));
end $$;
revoke all on function public.change_rehearsal(uuid, text, date, text, text, text, text, text, text) from public, anon;
grant execute on function public.change_rehearsal(uuid, text, date, text, text, text, text, text, text) to authenticated;
