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
