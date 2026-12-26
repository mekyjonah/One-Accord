export const PERMS = [
  ['services', 'Add and remove service days'],
  ['roster', 'Edit the roster (who sings what)'],
  ['parts', 'Change the service parts of a day'],
  ['rehearsals', 'Plan rehearsals and answer for others'],
  ['songs', 'Edit, approve and import songs'],
  ['members', 'Add and edit members'],
  ['report', 'See the faithfulness report and tick who was there'],
  ['calendar', 'Edit the church calendar (entries, sermons, moderators, announcements)'],
  ['moderate', 'Moderate: prepare every service (running order, scripts, announcements)'],
];
export const ALL_PERMS = PERMS.map((p) => p[0]);
// Rights that open Leader tools (moderating or the calendar alone do not).
export const isStaffPerm = (p) => p !== 'moderate' && p !== 'calendar';

// Roles (views) a person may use. Only the admin and leaders with the members right give them (Admin › Members).
export const ROLE_NAMES = { choir: 'Choir', media: 'Media', band: 'Band', moderator: 'Moderator', pastor: 'Pastor' };
export const ALL_ROLES = Object.keys(ROLE_NAMES);
// Only roles the admin or a leader ticked; nobody gets one automatically.
export const rolesOf = (m) => ALL_ROLES.filter((r) => (m?.roles || []).includes(r));
