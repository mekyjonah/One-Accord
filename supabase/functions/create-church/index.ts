// Register a new church: makes the church, its admin sign-in and its shared members sign-in.
// Deployed in the Supabase dashboard (Edge Functions › create-church).
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });
export const loginEmail = (code: string, role: 'admin' | 'members') => `${role}.${code}@church.one-accord.app`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json();
    const name = String(b.name || '').trim().slice(0, 80);
    const code = String(b.code || '').trim().toLowerCase();
    const adminPw = String(b.adminPassword || '');
    const membersPw = String(b.membersPassword || '');
    const email = String(b.email || '').trim().slice(0, 120);
    if (name.length < 2) return reply({ error: 'Please enter the church name.' }, 400);
    if (!/^[a-z0-9-]{3,30}$/.test(code)) return reply({ error: 'The church code needs 3 to 30 small letters, numbers or -.' }, 400);
    if (adminPw.length < 8 || membersPw.length < 6) return reply({ error: 'The admin password needs at least 8 characters, the members password at least 6.' }, 400);
    if (adminPw === membersPw) return reply({ error: 'Please use two different passwords.' }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply({ error: 'Please enter a contact email.' }, 400);
    const { data: taken } = await db.from('churches').select('id').eq('code', code).maybeSingle();
    if (taken) return reply({ error: 'This church code is already taken. Please choose another one.' }, 409);

    const { data: church, error: e1 } = await db.from('churches').insert({ name, code, contact_email: email }).select().single();
    if (e1) return reply({ error: e1.message }, 400);
    const made: string[] = [];
    try {
      for (const [role, password] of [['admin', adminPw], ['members', membersPw]] as const) {
        const { data, error } = await db.auth.admin.createUser({ email: loginEmail(code, role), password, email_confirm: true, user_metadata: { church: code, role } });
        if (error) throw error;
        made.push(data.user.id);
        const { error: e2 } = await db.from('church_logins').insert({ user_id: data.user.id, church_id: church.id, role });
        if (e2) throw e2;
      }
      // A start like Newlife's: the church name and the usual service parts
      await db.from('settings').insert({ church_id: church.id, id: 'choir_name', value: name });
      const { data: nl } = await db.from('churches').select('id').eq('code', 'newlife').maybeSingle();
      if (nl) {
        const { data: parts } = await db.from('template_parts').select('*').eq('church_id', nl.id);
        const rows = (parts || []).map(({ id: _id, church_id: _c, created_at: _t, ...p }: any) => ({ ...p, church_id: church.id }));
        if (rows.length) await db.from('template_parts').insert(rows);
      }
    } catch (err) {
      for (const id of made) await db.auth.admin.deleteUser(id);
      await db.from('churches').delete().eq('id', church.id);
      return reply({ error: 'Could not create the church: ' + ((err as Error).message || String(err)) }, 500);
    }
    return reply({ ok: true, code });
  } catch (err) {
    return reply({ error: (err as Error).message || String(err) }, 500);
  }
});
