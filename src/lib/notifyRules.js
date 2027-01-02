// The reminders the server can send. Shared by Admin › Notifications (and copied into the server job).
// when.mode: weekly (day 0=Sun..6 + time), before (days before the service at time),
// daily (checks every day at time for the next `days` days), instant (as soon as it happens), hours (hours before).
export const NOTIFY_RULES = [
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
export const DEFAULT_ON = ['inbox', 'vocal', 'vocal_2', 'vocal_3', 'auto_encourage', 'encourage_missing', 'song_week', 'song_week_2', 'song_week_3', 'list', 'list_again', 'list_third', 'absent_swap', 'rehearsal', 'mod_prepare', 'mod_swap', 'serve_today', 'rehearsal_today', 'swap_asked', 'swap_answer', 'leader_empty', 'calendar'];
export const PLACEHOLDERS = { song: 'song title', part: 'part name', day: 'date', time: 'time', parts: 'list of parts', count: 'number', from: 'name', to: 'name', answer: 'accepted / declined', title: 'event or message title', place: 'place' };
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Saved settings merged over the defaults
export function mergeRules(saved) {
  let s = {};
  try { s = saved ? JSON.parse(saved) : {}; } catch { s = {}; }
  return NOTIFY_RULES.map((r) => {
    const o = s[r.id] || {};
    return { ...r, on: o.on ?? DEFAULT_ON.includes(r.id), roles: o.roles ?? r.roles, when: { ...r.when, ...(o.when || {}) }, text: o.text || r.text };
  });
}
