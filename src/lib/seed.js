import { nextSundayISO, addDays } from './dates.js';

// Demo data only (used when no database is connected yet).
export function demoSeed() {
  const id = () => crypto.randomUUID();
  const now = new Date().toISOString();
  const S = (title, sheet = '', extra = {}) => ({ id: id(), title, version_label: '', language: 'English', default_key: '', sheet, notes: '', status: 'ready', created_at: now, ...extra });
  const songs = [
    S('All glory, all honour', '3   (1)  (6)\nAll glory\n3   1   (6)\nAll honour\n3  1    6   5   6\nAll power to you\n\n1 1  (5)   2    1   1    6   (6)\nHoly Father we worship You\n1      1  (2)(5)  3  (3)  (5)\nPrecious Jesus our Saviour\n\n2  3  (4)  6   3    3    2  (5)\nHoly Spirit we wait on You\n2  3  (4)  6   3    3    2  (5)\nHoly Spirit we wait on You', { default_key: 'D' }),
    S('Hosanna in the highest', '[Chorus]\n1   1  (1)     1   2  (2)   3  (4) 3  (5)   1    (4  6  5)\nHosanna, Hosanna, Hosanna in the highest\n1   1   (1)     1   2  (2)  3   (4) 3  (5)  1   (4 6 5)\nHosanna, Hosanna, Hosanna in the highest\n\n[Verse]\n   (4)      4    4     3      2      (1)\n# Lord we lift up Your name\n(4)     4       4       3    2     (6)\nWith our hearts full of praise\n(4)  4 4     3   2  (1)     (5)   (1)\nBe exalted, O Lord, our God\n(1) (4) 3    2    1   (5)   1\nHosanna in the highest'),
    S('You will never ever change'), S('Alleluia to God Most High'), S('You are wonderful'), S('Yahweh, your name is Yahweh'),
    S('Eze, you are worthy of my praise', '', { language: 'Igbo' }), S('God of all praise'), S('Joy overflow in my heart'),
    S('Bayeti Bayeti kossi', '', { language: 'Lingala' }), S('Comment louer', '', { language: 'French' }),
    S('Otwo ka chineke', '[Igbo line 1 – fill in from the library]\n> [English meaning of line 1]\n[Igbo line 2]\n> [English meaning of line 2]', { language: 'Igbo' }),
    S('Who has the final say'),
    S('Hallelujah, our God reigns', 'Hallelujah, our God reigns', { version_label: 'slow' }),
    S('Hallelujah, our God reigns', 'Hallelujah, our God reigns', { version_label: 'fast praise' }),
  ];
  const byTitle = (t) => songs.find((s) => s.title === t).id;
  const template_parts = [
    ['Chargeup songs', '#3F5BA9'], ['Opening songs', '#B4602B'], ['Worship songs', '#6B2E6B'], ['Special song', '#2F6A9E'],
    ['Praise songs', '#2D7A5C'], ['Thanksgiving praise', '#A23B5A'],
  ].map(([name, color], i) => ({ id: id(), name, color, position: i + 1, kind: 'choir' }));
  template_parts.unshift({ id: id(), name: 'Moderator', color: '#8C6A1E', position: 0, kind: 'moderator' });
  template_parts.unshift({ id: id(), name: 'Pastor', color: '#2E5C8A', position: -1, kind: 'pastor' });
  const first = nextSundayISO();
  const sundays = [-7, 0, 7, 14].map((n) => ({ id: id(), date: addDays(first, n), subtitle: '' }));
  const sunday_parts = []; const sunday_songs = [];
  sundays.forEach((su) => template_parts.forEach((t) => sunday_parts.push({ id: id(), sunday_id: su.id, name: t.name, color: t.color, position: t.position, kind: t.kind, singer: '', notes: '', band_key: '' })));
  const fill = (partName, singer, list) => {
    const p = sunday_parts.find((x) => x.sunday_id === sundays[1].id && x.name === partName);
    p.singer = singer;
    list.forEach((t, i) => sunday_songs.push({ id: id(), part_id: p.id, song_id: byTitle(t), position: i + 1 }));
  };
  fill('Moderator', 'Daniel', []);
  fill('Pastor', 'Pastor John', []);
  fill('Opening songs', 'Sandra', ['You will never ever change', 'Alleluia to God Most High']);
  fill('Worship songs', 'Béatrice', ['You are wonderful', 'Yahweh, your name is Yahweh', 'Eze, you are worthy of my praise', 'All glory, all honour']);
  fill('Praise songs', 'Violet', ['God of all praise', 'Joy overflow in my heart', 'Bayeti Bayeti kossi', 'Comment louer', 'Otwo ka chineke', 'Who has the final say']);
  const members = [['Sandra', 'Soprano', ['choir']], ['Béatrice', 'Alto', ['choir', 'band']], ['Violet', 'Soprano', ['choir', 'media']], ['Daniel', 'Not singing', ['moderator']], ['Pastor John', 'Not singing', ['pastor']]].map(([name, section, roles]) => ({ id: id(), name, section, roles, active: true, reliable: false, permissions: [], created_at: now }));
  const rehearsals = [-2, 5, 12].map((n) => ({ id: id(), date: addDays(first, n), time: '19:00', place: 'Church hall', notes: '' }));
  return { songs, template_parts, sundays, sunday_parts, sunday_songs, members, rehearsals, attendance: [], swap_requests: [], absences: [] };
}
