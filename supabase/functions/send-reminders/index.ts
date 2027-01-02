// One Accord: sends the reminder notifications. Supabase Edge Function 'send-reminders' (JWT check off), called every 10 minutes by pg_cron.
// Rules below are a copy of src/lib/notifyRules.js and src/lib/encouragements.js.
// The reminders the server can send. Shared by Admin › Notifications (and copied into the server job).
// when.mode: weekly (day 0=Sun..6 + time), before (days before the service at time),
// daily (checks every day at time for the next `days` days), instant (as soon as it happens), hours (hours before).
const NOTIFY_RULES: any[] = [
  { id: 'song_week', title: 'Song of the week', group: 'Everyone', roles: ['choir', 'band'], when: { mode: 'weekly', day: 1, time: '18:00' },
    text: 'Song of the week: {song}. Take time this week to listen and learn it.', help: 'First reminder. Goes to everyone with the ticked roles, only when a song of the week is chosen.' },
  { id: 'song_week_2', title: 'Song of the week: second reminder', group: 'Not marked yet', roles: ['choir', 'band'], when: { mode: 'weekly', day: 3, time: '18:00' },
    text: 'Have you listened to {song} yet? Learn it and tick “I listened and learned it” in the app.', help: 'Only to people who have not ticked “I listened and learned it” yet.' },
  { id: 'song_week_3', title: 'Song of the week: last reminder', group: 'Not marked yet', roles: ['choir', 'band'], when: { mode: 'weekly', day: 5, time: '18:00' },
    text: 'Last reminder: {song} is the song of the week. Please listen, learn it and tick it in the app.', help: 'Only to people who have not ticked it yet.' },
  { id: 'list', title: 'Put your song list in', group: 'Singers', when: { mode: 'before', days: 6, time: '18:00' },
    text: '{part} on {day}: please put your song list into the app.', help: 'Only to the singer planned for a part whose list is still empty.' },
  { id: 'list_again', title: 'Song list still empty (second reminder)', group: 'Singers', when: { mode: 'before', days: 5, time: '18:00' },
    text: 'Still no songs for {part} on {day}. Please add your list so band and media can prepare.', help: 'Only if the list is still empty.' },
  { id: 'list_third', title: 'Song list still empty (third reminder)', group: 'Singers', when: { mode: 'before', days: 4, time: '18:00' },
    text: 'Your list for {part} on {day} is still empty. Please add your songs today.', help: 'Only if the list is still empty.' },
  { id: 'absent_swap', title: 'Swap your away days', group: 'Singers, band, media, pastors', when: { mode: 'daily', days: 21, time: '18:00' },
    text: 'You are planned for {part} on {day}, but you are away that day. Please ask someone to swap with you.', help: 'When someone is planned on a day they marked as away (or said “not coming”) and has not asked for a swap yet. Sent once per service.' },
  { id: 'rehearsal', title: 'Mark if you come to rehearsal', group: 'Choir, band and media', roles: ['choir', 'band', 'media'], when: { mode: 'before', days: 3, time: '18:00' },
    text: 'Rehearsal on {day} at {time}. Will you come? Tap to answer.', help: 'Only to people who have not answered yet.' },
  { id: 'mod_prepare', title: 'Prepare your moderation', group: 'Moderators', when: { mode: 'before', days: 4, time: '18:00' },
    text: 'You moderate on {day}. Please prepare the running order and the announcements.', help: 'To the moderator planned for that service.' },
  { id: 'mod_swap', title: 'Moderators: swap your away days', group: 'Moderators', when: { mode: 'daily', days: 21, time: '18:00' },
    text: 'You are planned to moderate on {day}, but you are away that day. Please ask another moderator to swap.', help: 'Sent once per service.' },
  { id: 'inbox', title: 'New message in the inbox', group: 'Who the message is for', when: { mode: 'instant' },
    text: '{title}', help: 'When a message or Monday encouragement from the admin goes out. The words are the message itself.' },
  { id: 'auto_encourage', title: 'Automatic Monday encouragement (with their name)', group: 'Every member', when: { mode: 'weekly', day: 1, time: '07:00' },
    text: '', help: 'A short personal word with the person’s name and a Bible verse, a different one each week. Comes as a notification, a pop-up and in their Inbox.' },
  { id: 'encourage_missing', title: 'Admin: plan the Monday encouragement (only while the automatic one is off)', group: 'Admin and leaders', when: { mode: 'weekly', day: 0, time: '18:00' },
    text: 'No encouraging message is planned for tomorrow. Open the Inbox to write one.', help: 'Only when nothing is planned for the coming Monday.' },
  { id: 'vocal', title: 'Weekly vocal training', group: 'Singers who have not done it yet', when: { mode: 'weekly', day: 2, time: '18:00' },
    text: 'Time for your vocal training this week: {title}, 20 minutes. Find a quiet place and tap to start.', help: 'Every week. Only to people who have not finished a lesson this week.' },
  { id: 'vocal_2', title: 'Vocal training: second reminder', group: 'Singers who have not done it yet', when: { mode: 'weekly', day: 4, time: '18:00' },
    text: 'Your vocal training for this week is still open. It takes 20 minutes. Tap to start.', help: 'Only if this week’s lesson is not finished.' },
  { id: 'vocal_3', title: 'Vocal training: last reminder', group: 'Singers who have not done it yet', when: { mode: 'weekly', day: 6, time: '10:00' },
    text: 'Last call: please do your vocal training before Sunday. Tap to start.', help: 'Only if this week’s lesson is not finished.' },
  { id: 'calendar', title: 'Church calendar: something is coming up', group: 'Everyone', roles: [], when: { mode: 'before', days: 1, time: '18:00' },
    text: '{title}: {day}{time}{place}', help: 'For calendar entries with “Remind everyone” ticked and for Upcoming events.' },
  // Extra ideas
  { id: 'serve_today', title: 'Today you serve', group: 'Everyone planned', extra: true, when: { mode: 'before', days: 0, time: '07:30' },
    text: 'Today you serve: {parts}. God bless your ministration!', help: 'Morning of the service, to everyone planned.' },
  { id: 'pastor_prepare', title: 'Pastor: add your sermon', group: 'Pastors', extra: true, when: { mode: 'before', days: 5, time: '18:00' },
    text: 'You preach on {day}. Please add your sermon title and Bible readings so media can prepare.', help: 'To the pastor planned for that service.' },
  { id: 'band_ready', title: 'Band: songs are ready', group: 'Band', extra: true, roles: ['band'], when: { mode: 'before', days: 3, time: '18:00' },
    text: 'Songs for {day} are in the app ({count} songs). Check the keys and chords.', help: 'Only when there are songs in the lists.' },
  { id: 'swap_asked', title: 'Someone asks you to swap', group: 'The person asked', extra: true, when: { mode: 'instant' },
    text: '{from} asks you to take {part} on {day}. Tap to answer.', help: 'Within 10 minutes of the request.' },
  { id: 'swap_answer', title: 'Your swap was answered', group: 'The person who asked', extra: true, when: { mode: 'instant' },
    text: '{to} {answer} your swap for {part} on {day}.', help: 'Within 10 minutes of the answer.' },
  { id: 'leader_empty', title: 'Leaders: empty song lists', group: 'Admin and leaders', extra: true, when: { mode: 'weekly', day: 4, time: '18:00' },
    text: '{count} song lists for {day} are still empty: {parts}.', help: 'Only when some lists for the next service are empty.' },
  { id: 'new_event', title: 'New event added', group: 'Everyone', extra: true, roles: [], when: { mode: 'instant' },
    text: 'New event: {title} on {day}. Tap to see the details.', help: 'When an event is added to Upcoming events.' },
  { id: 'rehearsal_today', title: 'Rehearsal today', group: 'Choir, band and media', extra: true, when: { mode: 'hours', hours: 3 },
    text: 'Rehearsal today at {time}{place}. See you there!', help: 'On the day of the rehearsal. To everyone who said yes or maybe, and to people who have not answered yet.' },
];
const DEFAULT_ON = ['inbox', 'vocal', 'vocal_2', 'vocal_3', 'auto_encourage', 'encourage_missing', 'song_week', 'song_week_2', 'song_week_3', 'list', 'list_again', 'list_third', 'absent_swap', 'rehearsal', 'mod_prepare', 'mod_swap', 'serve_today', 'rehearsal_today', 'swap_asked', 'swap_answer', 'leader_empty', 'calendar'];
const PLACEHOLDERS = { song: 'song title', part: 'part name', day: 'date', time: 'time', parts: 'list of parts', count: 'number', from: 'name', to: 'name', answer: 'accepted / declined', title: 'event or message title', place: 'place' };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Saved settings merged over the defaults
function mergeRules(saved?: string): any[] {
  let s: any = {};
  try { s = saved ? JSON.parse(saved) : {}; } catch { s = {}; }
  return NOTIFY_RULES.map((r) => {
    const o = s[r.id] || {};
    return { ...r, on: o.on ?? DEFAULT_ON.includes(r.id), roles: o.roles ?? r.roles, when: { ...r.when, ...(o.when || {}) }, text: o.text || r.text };
  });
}
// Automatic Monday encouragement: one short, personal word per person, a different one each week.
// {name} = the person's first name. Bible references are to the KJV (public domain).
const ENCOURAGEMENTS = [
  ['A new week, {name}', 'Good morning {name}! God goes before you into this week. Walk in it with peace and a song in your heart. (Deuteronomy 31:8)'],
  ['You are seen, {name}', '{name}, the Lord sees every quiet thing you do for Him, at church and at home. Nothing is wasted. Be encouraged this week. (Hebrews 6:10)'],
  ['Strength for today', '{name}, if this week feels heavy, remember: His strength is made perfect in weakness. Lean on Him, He will carry you. (2 Corinthians 12:9)'],
  ['Sing over your week', 'Good morning {name}! Start this week with praise. A thankful heart changes the whole day. (Psalm 118:24)'],
  ['He is with you, {name}', '{name}, be strong and of a good courage. Wherever you go this week, the Lord your God is with you. (Joshua 1:9)'],
  ['Your gift matters', '{name}, the gift God put in you blesses more people than you know. Thank you for serving with your whole heart.'],
  ['Peace for your mind', '{name}, bring every worry to God in prayer this week, and His peace will guard your heart and mind. (Philippians 4:6-7)'],
  ['New mercies, {name}', 'Good morning {name}! His mercies are new every morning, including this one. Great is His faithfulness. (Lamentations 3:22-23)'],
  ['Keep going', '{name}, do not grow weary in doing good. Your faithfulness will bear fruit in due season. (Galatians 6:9)'],
  ['A joyful noise', '{name}, whatever this week brings, make a joyful noise unto the Lord. Your praise is a weapon and a gift. (Psalm 100:1)'],
  ['You are loved', '{name}, before you do anything this week, remember: you are deeply loved by God, not for what you do, but for who you are in Him. (Jeremiah 31:3)'],
  ['One accord', 'Good morning {name}! When we serve together in one accord, God moves. Thank you for being part of this family. (Acts 2:1)'],
  ['Rest in Him', '{name}, if you are tired, come to Him. He gives rest to the weary. Take a quiet moment with Him today. (Matthew 11:28)'],
  ['Light for the path', '{name}, His Word is a lamp to your feet this week. Read a little each day and let it lead you. (Psalm 119:105)'],
  ['Be blessed, {name}', 'The Lord bless you and keep you, {name}. May His face shine on you and give you peace all week long. (Numbers 6:24-26)'],
  ['Fear not', '{name}, fear not, for He is with you. He will strengthen you and help you in everything you face this week. (Isaiah 41:10)'],
  ['Every good work', 'Good morning {name}! God who began a good work in you will finish it. Keep trusting the process. (Philippians 1:6)'],
  ['Your song counts', '{name}, your voice, your hands and your time are an offering to God. He delights in your worship.'],
  ['Wait on the Lord', '{name}, those who wait on the Lord renew their strength. You will run and not be weary. (Isaiah 40:31)'],
  ['Thank you, {name}', '{name}, thank you for all you give to this church. May God refill you this week with joy and strength.'],
  ['He hears you', '{name}, call on Him this week. He hears you, and He will answer. You are never alone. (Jeremiah 33:3)'],
  ['A good plan', 'Good morning {name}! God\'s plans for you are good, to give you hope and a future. Step into this week with faith. (Jeremiah 29:11)'],
  ['Shine, {name}', '{name}, let your light shine this week, at work, at school, at home. Someone needs to see Jesus in you. (Matthew 5:16)'],
  ['Joy is strength', '{name}, the joy of the Lord is your strength. Choose joy again today, even in small things. (Nehemiah 8:10)'],
  ['Cast your cares', '{name}, cast all your cares on Him, because He cares for you. Let Him hold what is too heavy for you. (1 Peter 5:7)'],
  ['Grace upon grace', 'Good morning {name}! His grace is enough for this week. Receive it fresh today. (John 1:16)'],
  ['Faithful in little', '{name}, every small thing you do faithfully matters to God. Keep showing up, He sees it. (Luke 16:10)'],
  ['Hidden in Him', '{name}, the Lord is your refuge and your strength, a very present help. Hide in Him this week. (Psalm 46:1)'],
  ['Praise first', '{name}, before you look at your to-do list, give God the first song of your week. Everything else will follow.'],
  ['More than a conqueror', '{name}, you are more than a conqueror through Him who loves you. Walk tall this week. (Romans 8:37)'],
  ['A heart of worship', 'Good morning {name}! Worship is not only on Sunday. Let your whole week be a song to Him. (Romans 12:1)'],
  ['He restores', '{name}, the Lord is your shepherd. He leads you beside still waters and restores your soul. (Psalm 23:1-3)'],
  ['Be still', '{name}, take a moment today to be still and know that He is God. He has everything in His hands. (Psalm 46:10)'],
  ['Together we stand', '{name}, you are not serving alone. We pray for one another and stand together. Have a blessed week!'],
  ['All things together', '{name}, all things work together for good to those who love God. Trust Him with this week. (Romans 8:28)'],
  ['Kind words', 'Good morning {name}! Your kind word this week could lift someone\'s whole day. Be a blessing. (Proverbs 16:24)'],
  ['Delight in Him', '{name}, delight yourself in the Lord and He will give you the desires of your heart. (Psalm 37:4)'],
  ['Courage, {name}', '{name}, God has not given you a spirit of fear, but of power, love and a sound mind. (2 Timothy 1:7)'],
  ['His presence', '{name}, in His presence is fullness of joy. Spend a few minutes with Him every day this week. (Psalm 16:11)'],
  ['Well done', '{name}, keep serving with love. One day you will hear: "Well done, good and faithful servant." (Matthew 25:21)'],
  ['Fresh start', 'Good morning {name}! Whatever last week was like, this is a fresh start. Old things pass away, all things become new. (2 Corinthians 5:17)'],
  ['He fights for you', '{name}, the Lord will fight for you this week. Hold your peace and watch Him work. (Exodus 14:14)'],
  ['Love one another', '{name}, let love lead everything you do this week. Love is patient, love is kind. (1 Corinthians 13:4)'],
  ['Trust Him', '{name}, trust in the Lord with all your heart. He will make your paths straight. (Proverbs 3:5-6)'],
  ['A new song', '{name}, God is putting a new song in your mouth this week. Sing it with confidence! (Psalm 40:3)'],
  ['Held by Him', 'Good morning {name}! His right hand holds you. You will not fall. Have a peaceful week. (Psalm 63:8)'],
  ['Bear fruit', '{name}, stay close to Jesus this week. Like a branch on the vine, you will bear much fruit. (John 15:5)'],
  ['Never forgotten', '{name}, God has written your name on the palms of His hands. You are never forgotten. (Isaiah 49:16)'],
  ['Pray without ceasing', '{name}, keep a little prayer in your heart all week. In everything give thanks. (1 Thessalonians 5:17-18)'],
  ['The best is coming', '{name}, eye has not seen what God has prepared for those who love Him. Expect good things! (1 Corinthians 2:9)'],
  ['Blessed to bless', 'Good morning {name}! You are blessed to be a blessing. Who can you encourage this week?'],
  ['Goodness and mercy', '{name}, goodness and mercy shall follow you all the days of your life, this week included. (Psalm 23:6)'],
];
// Stable choice: a different message each week, and different people get different ones the same week.

// Copy of src/lib/recur.js
// Dates of repeating calendar entries. Plain functions without imports:
// the reminder job (supabase/functions/send-reminders) holds a copy of this file.
const DAY = 864e5;
const ms = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const plus = (iso: string, n: number) => isoOf(ms(iso) + n * DAY);

// First days of an entry that touch from..to: [{ start, end }]. "monthly" keeps the weekday
// (e.g. every first Friday); months without a fifth one are left out.
function occurrences(e: any, from: string, to: string) {
  const length = e.end_date && e.end_date > e.start_date ? Math.round((ms(e.end_date) - ms(e.start_date)) / DAY) : 0;
  const last = e.repeat_until && e.repeat !== 'none' && e.repeat_until < to ? e.repeat_until : to;
  const skip = e.skip_dates || [];
  const out: { start: string; end: string }[] = [];
  const add = (start: string) => {
    const end = plus(start, length);
    if (start >= e.start_date && start <= last && end >= from && !skip.includes(start)) out.push({ start, end });
  };
  if (e.repeat === 'weekly' || e.repeat === 'biweekly') {
    const step = e.repeat === 'weekly' ? 7 : 14;
    const behind = Math.floor((ms(from) - length * DAY - ms(e.start_date)) / (step * DAY));
    for (let d = plus(e.start_date, Math.max(0, behind) * step); d <= last; d = plus(d, step)) add(d);
  } else if (e.repeat === 'monthly') {
    const first = new Date(ms(e.start_date));
    const nth = Math.floor((first.getUTCDate() - 1) / 7);
    const [fy, fm] = plus(from, -length).split('-').map(Number);
    let month = Math.max(first.getUTCFullYear() * 12 + first.getUTCMonth(), fy * 12 + fm - 1);
    for (;; month++) {
      const y = Math.floor(month / 12); const m = month % 12;
      if (isoOf(Date.UTC(y, m, 1)) > last) break;
      const day = 1 + ((first.getUTCDay() - new Date(Date.UTC(y, m, 1)).getUTCDay() + 7) % 7) + nth * 7;
      const t = Date.UTC(y, m, day);
      if (new Date(t).getUTCMonth() === m) add(isoOf(t));
    }
  } else if (e.repeat === 'yearly') {
    for (let y = Math.max(Number(e.start_date.slice(0, 4)), Number(from.slice(0, 4)) - 1); y <= Number(last.slice(0, 4)); y++) {
      const d = y + e.start_date.slice(4);
      if (isoOf(ms(d)) === d) add(d); // 29 February only in leap years
    }
  } else add(e.start_date);
  return out;
}

// ---- server job ----------------------------------------------------------
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const WINDOW = 360; // minutes: a reminder that is late (e.g. server paused) still goes out up to 6 hours later
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };

const fold = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const splitNames = (singer = '') => (singer || '').split(/\s*(?:,|&|\/|\band\b)\s*/i).map((x) => fold(x)).filter(Boolean);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toMin = (iso: string, hm = '00:00') => { const [y, m, d] = iso.split('-').map(Number); const [h, mi] = (hm || '00:00').split(':').map(Number); return Date.UTC(y, m - 1, d, h || 0, mi || 0) / 60000; };
const addDays = (iso: string, n: number) => new Date(toMin(iso) * 60000 + n * 864e5).toISOString().slice(0, 10);
const dow = (iso: string) => new Date(toMin(iso) * 60000).getUTCDay();
const dayLabel = (iso: string) => { const d = new Date(toMin(iso) * 60000); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const fill = (t: string, v: Record<string, unknown>) => t.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? '') + '');

function berlinNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, min: toMin(date, `${p.hour}:${p.minute}`) };
}

async function getKeys() {
  const { data } = await db.from('push_keys').select('keys').eq('id', 1).maybeSingle();
  let exported = data?.keys;
  if (!exported) {
    const pair = await webpush.generateVapidKeys({ extractable: true });
    exported = await webpush.exportVapidKeys(pair);
    await db.from('push_keys').upsert({ id: 1, keys: exported });
  }
  const keys = await webpush.importVapidKeys(exported, { extractable: false });
  const pub = await webpush.exportApplicationServerKey(keys);
  const server = await webpush.ApplicationServer.new({ contactInformation: 'mailto:noreply@one-accord.app', vapidKeys: keys });
  return { server, pub };
}

async function pushTo(server: webpush.ApplicationServer, sub: { endpoint: string; p256dh: string; auth: string }, payload: Record<string, unknown>) {
  try {
    await server.subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } })
      .pushTextMessage(JSON.stringify(payload), { ttl: 6 * 3600, urgency: webpush.Urgency.High });
    return 'ok';
  } catch (e) {
    if (e instanceof webpush.PushMessageError && e.isGone()) { await db.from('push_subs').delete().eq('endpoint', sub.endpoint); return 'gone'; }
    console.error('push failed', String(e));
    return 'fail';
  }
}

async function all(table: string, build?: (q: any) => any) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select('*').eq('church_id', CHURCH);
    if (build) q = build(q);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(table + ': ' + error.message);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

// Every church on its own: all() and the inserts below use CHURCH.
let CHURCH = '';
async function run() {
  const { server } = await getKeys();
  const now = berlinNow();
  const { data: churches } = await db.from('churches').select('id');
  let sent = 0; let phones = 0;
  for (const c of churches || []) {
    CHURCH = c.id;
    try { const r = await runChurch(server, now); sent += r.sent; phones += r.phones; } catch (e) { console.error('church', c.id, String(e)); }
  }
  return { at: now.date, churches: (churches || []).length, sent, phones };
}
async function runChurch(server: webpush.ApplicationServer, now: ReturnType<typeof berlinNow>) {
  const today = now.date;
  const [inboxAll, inboxReads, settings, subs, members, sundays, calendar, rehearsals, absences, attendance, swaps, log] = await Promise.all([
    all('inbox_messages', (q) => q.gte('send_at', new Date(Date.now() - 60 * 864e5).toISOString())), all('inbox_reads'),
    all('settings'), all('push_subs'), all('members', (q) => q.eq('active', true)),
    all('sundays', (q) => q.gte('date', addDays(today, -1)).lte('date', addDays(today, 30))),
    db.from('calendar_entries').select('*').eq('church_id', CHURCH).eq('remind', true).then((r) => r.data || []),
    all('rehearsals', (q) => q.gte('date', addDays(today, -1)).lte('date', addDays(today, 14))),
    all('absences', (q) => q.gte('end_date', today)), all('attendance'),
    all('swap_requests', (q) => q.gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString())),
    all('notif_log', (q) => q.gte('sent_at', new Date(Date.now() - 60 * 864e5).toISOString())),
  ]);
  const rules = mergeRules(settings.find((s) => s.id === 'notifications')?.value);
  const R = Object.fromEntries(rules.map((r) => [r.id, r]));
  const parts = sundays.length ? await all('sunday_parts', (q) => q.in('sunday_id', sundays.map((s) => s.id))) : [];
  const songs = parts.length ? await all('sunday_songs', (q) => q.in('part_id', parts.map((p) => p.id))) : [];
  const songCount = (pid: string) => songs.filter((x) => x.part_id === pid).length;
  const svc = Object.fromEntries(sundays.map((s) => [s.id, s]));
  const byName = (n: string) => members.find((m) => fold(m.name) === n);
  const leaders = members.filter((m) => (m.permissions || []).length > 0);
  const subsOf = (key: string) => subs.filter((s) => s.member_key === key);
  const done = new Set(log.map((l) => `${l.rule}|${l.member_key}|${l.ref}`));
  const kindOf = (p: any) => p.kind || 'choir';
  const away = (m: any, s: any) => absences.some((a) => a.member_id === m.id && a.start_date <= s.date && a.end_date >= s.date)
    || attendance.some((a) => a.member_id === m.id && a.event_id === s.id && a.status === 'no');
  const isService = (s: any) => (s.kind || 'service') === 'service' || s.choir_sings;
  const withRoles = (roles: string[]) => members.filter((m) => !roles?.length || (m.roles || []).some((r: string) => roles.includes(r)));
  const due = (iso: string, hm: string) => { const d = now.min - toMin(iso, hm); return d >= 0 && d < WINDOW; };
  const nowIso = new Date().toISOString();
  const inboxFor = (m: any, key: string) => { if (m.to_member) return m.to_member === key; if (key === 'admin') return true; const mem = members.find((x) => x.id === key); return !m.roles?.length || (mem?.roles || []).some((r: string) => m.roles.includes(r)); };
  const unreadCount = (key: string) => inboxAll.filter((m) => m.send_at <= nowIso && inboxFor(m, key) && !inboxReads.some((r) => r.message_id === m.id && r.member_key === key)).length;
  const sent: string[] = [];
  const logRows: any[] = [];

  async function send(rule: string, key: string, ref: string, body: string, url: string, title?: string) {
    const id = `${rule}|${key}|${ref}`;
    if (done.has(id)) return;
    const mine = subsOf(key);
    if (!mine.length) return; // no phone with notifications: try again next run (only inside the time window)
    done.add(id);
    const badge = unreadCount(key) + (rule === 'inbox' ? 0 : 1);
    const res = await Promise.all(mine.map((s) => pushTo(server, s, { title: title || 'One Accord', body, url, tag: rule + ref, badge })));
    if (res.includes('ok')) { logRows.push({ church_id: CHURCH, rule, member_key: key, ref }); sent.push(id); }
  }
  // "seen" markers for instant rules: on the very first run, mark everything as already known
  async function seenOnce(rule: string, ref: string) {
    const id = `${rule}|*|${ref}`;
    if (done.has(id)) return false;
    done.add(id); logRows.push({ church_id: CHURCH, rule, member_key: '*', ref });
    return log.some((l) => l.rule === rule && l.member_key === '*') || logRows.some((l) => l.rule === rule && l.member_key === '*' && l.ref === '__start');
  }
  for (const rule of ['swap_asked', 'swap_answer', 'new_event']) {
    if (!log.some((l) => l.rule === rule && l.member_key === '*')) {
      logRows.push({ church_id: CHURCH, rule, member_key: '*', ref: '__start' }); done.add(`${rule}|*|__start`);
      if (rule === 'new_event') sundays.forEach((s) => { done.add(`new_event|*|${s.id}`); logRows.push({ church_id: CHURCH, rule, member_key: '*', ref: s.id }); });
      else swaps.forEach((w) => { const ref = rule === 'swap_asked' ? w.id : w.id + w.status; done.add(`${rule}|*|${ref}`); logRows.push({ church_id: CHURCH, rule, member_key: '*', ref }); });
    }
  }

  // Service-based reminders
  for (const s of sundays) {
    if (!isService(s)) continue;
    const sp = parts.filter((p) => p.sunday_id === s.id);
    const link = `#/sunday/${s.id}`;
    const day = dayLabel(s.date);
    for (const id of ['list', 'list_again', 'list_third']) {
      const r = R[id];
      if (!r.on || !due(addDays(s.date, -r.when.days), r.when.time)) continue;
      for (const p of sp.filter((p) => kindOf(p) === 'choir' && p.singer && !songCount(p.id)))
        for (const n of splitNames(p.singer)) { const m = byName(n); if (m) await send(id, m.id, p.id, fill(r.text, { part: p.name, day }), link); }
    }
    const r = R.serve_today;
    if (r.on && due(addDays(s.date, -r.when.days), r.when.time)) {
      const mine: Record<string, string[]> = {};
      sp.forEach((p) => splitNames(p.singer).forEach((n) => { const m = byName(n); if (m && !away(m, s)) (mine[m.id] = mine[m.id] || []).push(p.name); }));
      for (const [mid, names] of Object.entries(mine)) await send('serve_today', mid, s.id, fill(r.text, { parts: names.join(', '), day }), link);
    }
    for (const [id, kind] of [['mod_prepare', 'moderator'], ['pastor_prepare', 'pastor']]) {
      const r = R[id];
      if (!r.on || !due(addDays(s.date, -r.when.days), r.when.time)) continue;
      for (const p of sp.filter((p) => kindOf(p) === kind))
        for (const n of splitNames(p.singer)) { const m = byName(n); if (m && !away(m, s)) await send(id, m.id, p.id, fill(r.text, { day }), kind === 'pastor' ? '#/pastor' : '#/moderator'); }
    }
    const b = R.band_ready;
    if (b.on && due(addDays(s.date, -b.when.days), b.when.time)) {
      const count = sp.reduce((n, p) => n + songCount(p.id), 0);
      if (count) for (const m of withRoles(b.roles)) await send('band_ready', m.id, s.id, fill(b.text, { day, count }), link);
    }
    for (const [id, mods] of [['absent_swap', false], ['mod_swap', true]] as const) {
      const r = R[id];
      if (!r.on || s.date < today || s.date > addDays(today, r.when.days)) continue;
      if (now.min < toMin(today, r.when.time)) continue; // once a day, from the chosen time on
      for (const p of sp.filter((p) => (kindOf(p) === 'moderator') === mods))
        for (const n of splitNames(p.singer)) {
          const m = byName(n);
          if (!m || !away(m, s)) continue;
          if (swaps.some((w) => w.part_id === p.id && fold(w.from_name) === n && w.status !== 'declined')) continue;
          await send(id, m.id, p.id, fill(r.text, { part: p.name, day }), link);
        }
    }
  }

  // Leaders: empty lists for the next service (weekly)
  const le = R.leader_empty;
  if (le.on) {
    const last = addDays(today, -((dow(today) - le.when.day + 7) % 7));
    const next = sundays.filter((s) => isService(s) && s.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (next && due(last, le.when.time)) {
      const empty = parts.filter((p) => p.sunday_id === next.id && kindOf(p) === 'choir' && !songCount(p.id));
      if (empty.length) {
        const body = fill(le.text, { count: empty.length, day: dayLabel(next.date), parts: empty.map((p) => p.name + (p.singer ? ` (${p.singer})` : '')).join(', ') });
        for (const key of ['admin', ...leaders.map((m) => m.id)]) await send('leader_empty', key, last, body, `#/sunday/${next.id}`);
      }
    }
  }

  // Song of the week (weekly; 2nd and 3rd only to people who have not ticked "listened and learned")
  const monday = addDays(today, -((dow(today) + 6) % 7));
  for (const id of ['song_week', 'song_week_2', 'song_week_3']) {
    const sw = R[id];
    if (!sw.on) continue;
    const last = addDays(today, -((dow(today) - sw.when.day + 7) % 7));
    if (last < monday || !due(last, sw.when.time)) continue; // only inside the current week
    const { data: pick } = await db.from('song_week').select('id, song_id').eq('church_id', CHURCH).eq('week', monday).eq('status', 'approved').limit(1).maybeSingle();
    if (!pick) continue;
    const { data: song } = await db.from('songs').select('title').eq('id', pick.song_id).maybeSingle();
    const { data: learned } = await db.from('song_week_learned').select('member_key').eq('song_week_id', pick.id);
    const done2 = new Set((learned || []).map((x: any) => x.member_key));
    const body = fill(sw.text, { song: song?.title || '' });
    for (const m of withRoles(sw.roles)) if (id === 'song_week' || !done2.has(m.id)) await send(id, m.id, monday, body, '#/');
    if (id === 'song_week') await send(id, 'admin', monday, body, '#/');
  }

  // Weekly vocal training: only to singers who have not finished a lesson this week
  const singers = members.filter((m) => (m.roles || []).includes('choir') && !['Band', 'Media', 'Not singing'].includes(m.section)); // same as doesVocal in src/lib/alerts.js
  for (const id of ['vocal', 'vocal_2', 'vocal_3']) {
    const v = R[id];
    if (!v.on) continue;
    const last = addDays(today, -((dow(today) - v.when.day + 7) % 7));
    if (last < monday || !due(last, v.when.time)) continue;
    const { data: finished, error } = await db.from('vocal_sessions').select('member_key').eq('church_id', CHURCH).eq('week', monday).not('done_at', 'is', null);
    if (error) { console.error('vocal', error.message); continue; }
    const ok = new Set((finished || []).map((x: any) => x.member_key));
    const lesson = ['Breath and warm-up', 'Five-note scale', 'Full scale', 'Jumps', 'Hit the note'][(Math.floor(toMin(monday) / 10080) + 2) % 5]; // same as lessonOfWeek in src/lib/vocal.js
    for (const m of singers) if (!ok.has(m.id)) await send(id, m.id, monday, fill(v.text, { title: lesson }), '#/vocal');
  }

  // Rehearsals
  for (const h of rehearsals) {
    if (h.status === 'cancelled') continue;
    const r = R.rehearsal;
    const ref = `${h.id}|${h.date}`; // a postponed rehearsal is a new day, so its reminders go out again
    const day = dayLabel(h.date);
    if (r.on && due(addDays(h.date, -r.when.days), r.when.time))
      for (const m of withRoles(r.roles)) {
        if (attendance.some((a) => a.member_id === m.id && a.event_id === h.id) || absences.some((a) => a.member_id === m.id && a.start_date <= h.date && a.end_date >= h.date)) continue;
        await send('rehearsal', m.id, ref, fill(r.text, { day, time: h.time || '' }), '#/roster/attend');
      }
    const t = R.rehearsal_today;
    if (t.on && h.time && /^\d{1,2}:\d{2}/.test(h.time) && due(h.date, new Date((toMin(h.date, h.time) - t.when.hours * 60) * 60000).toISOString().slice(11, 16))
      && toMin(h.date, h.time) - t.when.hours * 60 >= toMin(h.date)) {
      for (const m of withRoles(r.roles)) {
        const a = attendance.find((x) => x.member_id === m.id && x.event_id === h.id);
        if (a?.status === 'no' || absences.some((x) => x.member_id === m.id && x.start_date <= h.date && x.end_date >= h.date)) continue;
        const place = h.place ? ', ' + h.place : '';
        const body = a || m.reliable ? fill(t.text, { time: h.time, place }) : `Rehearsal today at ${h.time}${place}. Will you come? Tap to answer.`;
        await send('rehearsal_today', m.id, ref, body, '#/roster/attend');
      }
    }
  }

  // Church calendar: entries with "Remind everyone", and upcoming events
  const cal = R.calendar;
  if (cal.on) {
    const date = [0, 1].map((n) => addDays(today, cal.when.days - n)).find((d) => due(addDays(d, -cal.when.days), cal.when.time));
    if (date) {
      const coming = sundays.filter((s) => s.kind === 'event' && s.date === date).map((s) => ({ ref: s.id, title: s.title || 'Event', time: s.time, place: s.place, url: `#/sunday/${s.id}` }));
      for (const e of calendar)
        if (!(e.visible_from && e.visible_from > today) && occurrences(e, date, date).some((o) => o.start === date))
          coming.push({ ref: e.id + date, title: e.title, time: e.time, place: e.place, url: `#/calendar/${date}` });
      for (const c of coming) {
        const body = fill(cal.text, { title: c.title, day: dayLabel(date), time: c.time ? ', ' + c.time : '', place: c.place ? ', ' + c.place : '' });
        for (const key of ['admin', ...withRoles(cal.roles).map((m) => m.id)]) await send('calendar', key, c.ref, body, c.url);
      }
    }
  }

  // Instant: swaps
  for (const w of swaps) {
    const p = parts.find((x) => x.id === w.part_id);
    const s = p && svc[p.sunday_id];
    if (!p || !s || s.date < today) continue;
    const day = dayLabel(s.date);
    if (w.status === 'pending' && w.to_member_id && await seenOnce('swap_asked', w.id) && R.swap_asked.on)
      await send('swap_asked', w.to_member_id, w.id, fill(R.swap_asked.text, { from: w.from_name, part: p.name, day }), '#/');
    if (w.status !== 'pending' && await seenOnce('swap_answer', w.id + w.status) && R.swap_answer.on) {
      const asker = byName(fold(w.from_name));
      const to = members.find((m) => m.id === w.to_member_id);
      if (asker) await send('swap_answer', asker.id, w.id + w.status, fill(R.swap_answer.text, { to: to?.name || 'Someone', answer: w.status, part: p.name, day }), `#/sunday/${s.id}`);
    }
  }
  // Instant: new events
  const ne = R.new_event;
  for (const s of sundays) {
    if ((s.kind || 'service') !== 'event' || s.date < today) continue;
    if (!(await seenOnce('new_event', s.id)) || !ne.on) continue;
    const body = fill(ne.text, { title: s.title || 'Event', day: dayLabel(s.date) });
    for (const m of withRoles(ne.roles)) await send('new_event', m.id, s.id, body, '#/events');
    await send('new_event', 'admin', s.id, body, '#/events');
  }

  // Inbox: messages whose time has come
  for (const m of inboxAll.filter((x) => !x.pushed && x.send_at <= nowIso)) {
    if (R.inbox.on && Date.now() - Date.parse(m.send_at) < 2 * 864e5) {
      const title = m.kind === 'encourage' ? '✦ ' + (m.title || 'A word for your week') : (m.title || 'New message');
      const body = (m.body || '').slice(0, 180);
      for (const key of ['admin', ...members.map((x) => x.id)]) if (inboxFor(m, key)) await send('inbox', key, m.id, body, '#/inbox', title);
    }
    await db.from('inbox_messages').update({ pushed: true }).eq('id', m.id);
  }
  // Automatic personal Monday encouragement
  const ae = R.auto_encourage;
  if (ae.on) {
    const last = addDays(today, -((dow(today) - ae.when.day + 7) % 7));
    if (due(last, ae.when.time)) {
      const week = Math.floor(toMin(last) / (7 * 1440));
      const people = members.slice().sort((a, b) => String(a.created_at || a.id).localeCompare(String(b.created_at || b.id)));
      const rows: any[] = [];
      people.forEach((m, i) => {
        const id = `auto_encourage_row|${m.id}|${last}`;
        if (done.has(id)) return;
        done.add(id); logRows.push({ church_id: CHURCH, rule: 'auto_encourage_row', member_key: m.id, ref: last });
        const first = (m.name || '').trim().split(/\s+/)[0] || 'friend';
        const [t, b] = ENCOURAGEMENTS[(week + i * 7) % ENCOURAGEMENTS.length];
        rows.push({ church_id: CHURCH, kind: 'encourage', title: t.replaceAll('{name}', first), body: b.replaceAll('{name}', first), to_member: m.id, send_at: nowIso, author_name: 'One Accord', pushed: true });
      });
      if (rows.length) {
        const { data: made } = await db.from('inbox_messages').insert(rows).select();
        for (const msg of made || []) { inboxAll.push(msg); await send('auto_encourage', msg.to_member, last, msg.body, '#/inbox', '✦ ' + msg.title); }
      }
    }
  }
  // Admin: nothing planned for Monday?
  const em = R.encourage_missing;
  if (em.on && !ae.on) { // not needed while automatic encouragements are on
    const last = addDays(today, -((dow(today) - em.when.day + 7) % 7));
    if (due(last, em.when.time)) {
      const mon = addDays(last, ((1 - dow(last)) + 7) % 7 || 7);
      const planned = inboxAll.some((m) => m.kind === 'encourage' && m.send_at.slice(0, 10) >= addDays(mon, -1) && m.send_at.slice(0, 10) <= mon);
      if (!planned) for (const key of ['admin', ...leaders.map((x) => x.id)]) await send('encourage_missing', key, last, em.text, '#/inbox');
    }
  }

  // Free space (Admin › Free space): delete old song list recordings automatically
  const cleanup = settings.find((s) => s.id === 'storage_cleanup')?.value || 'off';
  if (cleanup === 'service' || cleanup === 'month') {
    const before = cleanup === 'service' ? today : today.slice(0, 8) + '01';
    const { data: rec } = await db.from('part_audio').select('id, path, sunday_id').eq('church_id', CHURCH).limit(1000);
    const sids = [...new Set((rec || []).map((r) => r.sunday_id))];
    const { data: sd } = sids.length ? await db.from('sundays').select('id, date').in('id', sids) : { data: [] };
    const dateOf = new Map((sd || []).map((s) => [s.id, s.date]));
    const old = (rec || []).filter((r) => (dateOf.get(r.sunday_id) || '9999') < before);
    if (old.length) {
      const paths = old.map((r) => r.path).filter(Boolean);
      for (let i = 0; i < paths.length; i += 100) await db.storage.from('audio').remove(paths.slice(i, i + 100));
      for (let i = 0; i < old.length; i += 100) await db.from('part_audio').delete().in('id', old.slice(i, i + 100).map((r) => r.id));
    }
  }

  if (logRows.length) await db.from('notif_log').upsert(logRows, { onConflict: 'church_id,rule,member_key,ref', ignoreDuplicates: true });
  return { at: today, sent: sent.length, phones: subs.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.test) {
      const { server } = await getKeys();
      const { data: sub } = await db.from('push_subs').select('*').eq('endpoint', body.test).maybeSingle();
      if (!sub) return new Response(JSON.stringify({ ok: false, error: 'This phone is not registered yet' }), { headers: CORS });
      const r = await pushTo(server, sub, { title: 'One Accord', body: 'Notifications work on this phone. 🎶', url: '#/', tag: 'test' });
      return new Response(JSON.stringify({ ok: r === 'ok', result: r }), { headers: CORS });
    }
    if (body.key) { const { pub } = await getKeys(); return new Response(JSON.stringify({ key: pub }), { headers: CORS }); }
    return new Response(JSON.stringify(await run()), { headers: CORS });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: CORS });
  }
});
