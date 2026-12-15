// Emails staff from the schedule app, using your Gmail account (free, about 500 emails a day).
// Secrets to set in Supabase (Edge Functions > Secrets):
//   GMAIL_USER          your Gmail address, e.g. yourname@gmail.com
//   GMAIL_APP_PASSWORD  a 16-letter Google app password (not your normal password)
// Body: { type: 'schedule', weekStart: 'YYYY-MM-DD', staffIds: [...] }  each person gets their own week
//       { type: 'open' }                                                 everyone gets the list of open shifts
//       { type: 'test' }                                                 sends one test email to the manager
import nodemailer from 'npm:nodemailer@7.0.13'
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const label = (s: string) => { const [y, m, d] = s.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d)); return `${DAY[dt.getUTCDay()]} ${MON[m - 1]} ${d}` }
const t12 = (t: string) => { let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}${m ? ':' + String(m).padStart(2, '0') : ''}${ap}` }
const addDays = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) }
const hours = (s: any) => { const [a, b] = [s.start_time, s.end_time].map((t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }); let x = b - a; if (x <= 0) x += 1440; return Math.round(x / 6) / 10 }
const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

// One clean email layout for every message.
function layout(place: string, title: string, intro: string, rows: string[][], footer: string, link: string) {
  const tr = rows.map(([a, b, c]) => `<tr><td style="padding:10px 12px;border-bottom:1px solid #eef0f3;font-weight:600;white-space:nowrap">${esc(a)}</td><td style="padding:10px 12px;border-bottom:1px solid #eef0f3">${esc(b)}</td><td style="padding:10px 12px;border-bottom:1px solid #eef0f3;color:#64748b">${esc(c)}</td></tr>`).join('')
  return `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f9;padding:24px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden">
<tr><td style="background:#0f172a;color:#fff;padding:18px 22px;font-size:15px;font-weight:600">${esc(place)}</td></tr>
<tr><td style="padding:22px"><h1 style="margin:0 0 8px;font-size:20px">${esc(title)}</h1><p style="margin:0 0 16px;color:#334155">${esc(intro)}</p>
${rows.length ? `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:10px;border-collapse:separate;font-size:14px">${tr}</table>` : ''}
${footer ? `<p style="margin:16px 0 0;color:#334155">${esc(footer)}</p>` : ''}
${link ? `<p style="margin:20px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#2f5bea;color:#fff;text-decoration:none;padding:11px 18px;border-radius:9px;font-weight:600">Open the schedule app</a></p>` : ''}
</td></tr></table><p style="color:#94a3b8;font-size:12px">Sent by your manager from the ${esc(place)} schedule app.</p></td></tr></table></body></html>`
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const user = Deno.env.get('GMAIL_USER'), pass = (Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s/g, '')
  if (!user || !pass) return json({ error: 'Email sending is not set up yet. Add GMAIL_USER and GMAIL_APP_PASSWORD in Supabase (Edge Functions > Secrets).' }, 400)

  // Only managers can send. Uses the caller's own login, so row-level security still applies.
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: mgr } = await db.rpc('is_manager')
  if (!mgr) return json({ error: 'Only a manager can send emails' }, 403)

  const body = await req.json().catch(() => ({}))
  const type = body.type || 'schedule'
  const link = Deno.env.get('APP_URL') || req.headers.get('origin') || ''
  const { data: st } = await db.from('settings').select('name').eq('id', 1).maybeSingle()
  const place = st?.name || 'Restaurant'
  const mail = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } })
  const from = `"${place.replace(/"/g, '')} Schedule" <${user}>`

  const { data: staff } = await db.from('staff').select('id,name').eq('active', true)
  const { data: contacts } = await db.from('staff_contacts').select('staff_id,email')
  const emailOf = Object.fromEntries((contacts ?? []).filter(c => c.email).map(c => [c.staff_id, c.email]))
  const messages: { to: string, subject: string, text: string, html: string }[] = []

  if (type === 'test') {
    const { data: me } = await db.rpc('my_staff_id')
    const to = emailOf[me]; if (!to) return json({ error: 'Add your own email on the Team page first' }, 400)
    messages.push({ to, subject: `${place}: test email`, text: 'Email sending works. Your staff will get their schedules from this address.', html: layout(place, 'Email sending works', 'Your staff will get their schedules from this address.', [], '', link) })
  } else if (type === 'open') {
    const today = new Date().toISOString().slice(0, 10)
    const { data: open } = await db.from('shifts').select('*').is('staff_id', null).gte('day', today).order('day').order('start_time')
    if (!open?.length) return json({ error: 'There are no open shifts to announce' }, 400)
    const rows = open.map(s => [label(s.day), `${t12(s.start_time)} – ${t12(s.end_time)}`, [s.position, s.note].filter(Boolean).join(' · ')])
    for (const p of staff ?? []) {
      const to = emailOf[p.id]; if (!to) continue
      const text = `Hi ${p.name}!\n\nThese shifts need someone:\n\n${rows.map(r => r.filter(Boolean).join('  ')).join('\n')}\n\nOpen the app and tap "Pick up" to ask for one.${link ? '\n' + link : ''}`
      messages.push({ to, subject: `${place}: ${open.length} open shift${open.length > 1 ? 's' : ''} available`, text, html: layout(place, `Hi ${p.name}, extra shifts are available`, 'These shifts need someone. Open the app and tap "Pick up" to ask for one.', rows, 'First come, first served. Your manager approves each request.', link) })
    }
  } else {
    const { weekStart, staffIds } = body
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart || '')) return json({ error: 'Bad request' }, 400)
    const weekEnd = addDays(weekStart, 6)
    const { data: shifts } = await db.from('shifts').select('*').gte('day', weekStart).lte('day', weekEnd).order('day').order('start_time')
    const open = (shifts ?? []).filter(s => !s.staff_id).length
    const ids = Array.isArray(staffIds) && staffIds.length ? staffIds : (staff ?? []).map(s => s.id)
    for (const p of (staff ?? []).filter(s => ids.includes(s.id))) {
      const to = emailOf[p.id]; if (!to) continue
      const mine = (shifts ?? []).filter(s => s.staff_id === p.id)
      const rows = mine.map(s => [label(s.day), `${t12(s.start_time)} – ${t12(s.end_time)}`, [s.position, s.note].filter(Boolean).join(' · ')])
      const total = mine.reduce((a, s) => a + hours(s), 0)
      const summary = mine.length ? `${mine.length} shift${mine.length > 1 ? 's' : ''}, ${Math.round(total * 10) / 10} hours in total.` : 'You have no shifts this week.'
      const extra = open ? `${open} open shift${open > 1 ? 's are' : ' is'} available this week if you want extra hours.` : ''
      const text = `Hi ${p.name}!\n\nYour schedule for the week of ${label(weekStart)}:\n\n${rows.length ? rows.map(r => r.filter(Boolean).join('  ')).join('\n') : 'No shifts this week.'}\n\n${summary}${extra ? '\n' + extra : ''}${link ? '\n\n' + link : ''}`
      messages.push({ to, subject: `${place}: your schedule for the week of ${label(weekStart)}`, text, html: layout(place, `Hi ${p.name}, here's your week`, `Week of ${label(weekStart)} – ${label(weekEnd)}. ${summary}`, rows, extra, link) })
    }
  }

  let sent = 0, failed = 0; const errors: string[] = []
  for (const m of messages) {
    try { await mail.sendMail({ from, ...m }); sent++ }
    catch (e) { failed++; errors.push(String((e as Error).message || e)) }
  }
  if (!sent && failed) return json({ error: /535|auth|Username and Password/i.test(errors[0]) ? 'Gmail refused the sign-in. Check GMAIL_USER and that GMAIL_APP_PASSWORD is an app password.' : errors[0], sent, failed }, 502)
  return json({ sent, failed, skipped: type === 'test' ? 0 : (staff ?? []).filter(s => !emailOf[s.id]).length })
})
