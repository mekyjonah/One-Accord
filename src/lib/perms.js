export const PERMS = [
  ['services', 'Add and remove service days'],
  ['roster', 'Edit the roster (who sings what)'],
  ['parts', 'Change the service parts of a day'],
  ['rehearsals', 'Plan rehearsals and answer for others'],
  ['songs', 'Edit, approve and import songs'],
  ['members', 'Add and edit members'],
  ['moderate', 'Moderate: prepare every service (running order, scripts, announcements)'],
];
export const ALL_PERMS = PERMS.map((p) => p[0]);
// Rights that open Leader tools (moderating alone does not).
export const isStaffPerm = (p) => p !== 'moderate';

// Roles (views) a person may use. Only the admin and leaders with the members right give them (Admin › Members).
export const ROLE_NAMES = { choir: 'Choir', media: 'Media', band: 'Band', moderator: 'Moderator' };
export const ALL_ROLES = Object.keys(ROLE_NAMES);
// Members who were never given roles get one from their section until a leader sets them.
export function rolesOf(m) {
  const set = (m?.roles || []).filter((r) => ALL_ROLES.includes(r));
  if (set.length) return ALL_ROLES.filter((r) => set.includes(r));
  if (m?.section === 'Band') return ['band'];
  if (m?.section === 'Media') return ['media'];
  return ['choir'];
}
