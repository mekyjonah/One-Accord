-- Newlife: rehearsal every Friday of 2027 at 16:30, without the last Friday of a month and without public holidays
-- in NRW (1 January, Good Friday 26 March), and without Christmas Eve, 24 December (Bea, 2 Jan 2027). Runs once: days that already have a rehearsal are left alone.
insert into public.rehearsals (church_id, date, time)
select c.id, d::date, '16:30' from public.churches c, generate_series(date '2027-01-01', date '2027-12-31', interval '7 days') d
where c.code = 'newlife' and extract(month from d + interval '7 days') = extract(month from d)
  and d::date not in (date '2027-01-01', date '2027-03-26', date '2027-12-24')
  and not exists (select 1 from public.rehearsals r where r.church_id = c.id and r.date = d::date);

-- The saved reminder settings of Newlife: media is asked too.
update public.settings s set value = jsonb_set(s.value::jsonb, '{rehearsal,roles}', '["choir","band","media"]')::text
from public.churches c where c.id = s.church_id and c.code = 'newlife' and s.id = 'notifications' and s.value::jsonb ? 'rehearsal';
