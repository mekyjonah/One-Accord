// Inbox: messages from the admin and leaders (Monday encouragement and other news).
import { useRows } from './useData.js';
import { insert, authorKey } from './db.js';

export const canWriteInbox = (ctx) => !!(ctx.admin || ctx.prepAll);
const forMe = (m, ctx) => (m.to_member ? m.to_member === (ctx.admin ? 'admin' : ctx.me?.id) : ctx.admin || !m.roles?.length || (ctx.me?.roles || []).some((r) => m.roles.includes(r)));

export function useInbox(ctx) {
  const { rows: all } = useRows('inbox_messages');
  const me = authorKey(ctx);
  const { rows: reads } = useRows('inbox_reads', me ? { member_key: me } : { member_key: '__none__' });
  if (!all || !reads) return null;
  const now = new Date().toISOString();
  const sorted = all.slice().sort((a, b) => b.send_at.localeCompare(a.send_at));
  const messages = sorted.filter((m) => m.send_at <= now && forMe(m, ctx));
  const readIds = new Set(reads.map((r) => r.message_id));
  const unread = me ? messages.filter((m) => !readIds.has(m.id)) : [];
  const planned = canWriteInbox(ctx) ? sorted.filter((m) => m.send_at > now && !m.to_member).reverse() : [];
  return { messages, unread, planned, isRead: (m) => readIds.has(m.id) };
}

export async function markRead(ctx, m) {
  const me = authorKey(ctx);
  if (!me) return;
  try { await insert('inbox_reads', { message_id: m.id, member_key: me, name: ctx.me?.name || 'Admin' }); } catch { /* already read */ }
}

// Next Monday (or today if it is Monday and before the time) at hh:mm, as yyyy-mm-dd
export function nextMonday(time = '07:00') {
  const d = new Date(); const [h, mi] = time.split(':').map(Number);
  const add = (8 - d.getDay()) % 7;
  d.setDate(d.getDate() + add); d.setHours(h, mi, 0, 0);
  if (d < new Date()) d.setDate(d.getDate() + 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
