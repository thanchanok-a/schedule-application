// Emails staff from the schedule app, using your Gmail account (free, about 500 emails a day).
// Secrets to set in Supabase (Edge Functions > Secrets):
//   GMAIL_USER          your Gmail address, e.g. yourname@gmail.com
//   GMAIL_APP_PASSWORD  a 16-letter Google app password (not your normal password)
// Body: { type: 'schedule', weekStart: 'YYYY-MM-DD', staffIds: [...] }  each person gets their own week
//       { type: 'open' }                                                 everyone gets the list of open shifts
//       { type: 'test' }                                                 sends one test email to the manager
//       { type: 'cron' }   called every 5 minutes by pg_cron: sends the weekly auto email and any scheduled sends that are due
// Deploy with verify_jwt off: manager requests are checked in code, and cron mode only sends what is already due.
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

type DB = any
const transport = (user: string, pass: string) => nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } })

// Builds one email per person for the week. ids = null means everyone with an email.
async function scheduleEmails(db: DB, place: string, link: string, weekStart: string, ids: string[] | null, staff: any[], emailOf: Record<string, string>) {
  const weekEnd = addDays(weekStart, 6)
  const { data: shifts } = await db.from('shifts').select('*').gte('day', weekStart).lte('day', weekEnd).order('day').order('start_time')
  const open = (shifts ?? []).filter((s: any) => !s.staff_id).length
  const out: any[] = []
  for (const p of staff.filter(s => !ids || !ids.length || ids.includes(s.id))) {
    const to = emailOf[p.id]; if (!to) continue
    const mine = (shifts ?? []).filter((s: any) => s.staff_id === p.id)
    const rows = mine.map((s: any) => [label(s.day), `${t12(s.start_time)} – ${t12(s.end_time)}`, [s.position, s.note].filter(Boolean).join(' · ')])
    const total = mine.reduce((a: number, s: any) => a + hours(s), 0)
    const summary = mine.length ? `${mine.length} shift${mine.length > 1 ? 's' : ''}, ${Math.round(total * 10) / 10} hours in total.` : 'You have no shifts this week.'
    const extra = open ? `${open} open shift${open > 1 ? 's are' : ' is'} available this week if you want extra hours.` : ''
    const text = `Hi ${p.name}!\n\nYour schedule for the week of ${label(weekStart)}:\n\n${rows.length ? rows.map((r: string[]) => r.filter(Boolean).join('  ')).join('\n') : 'No shifts this week.'}\n\n${summary}${extra ? '\n' + extra : ''}${link ? '\n\n' + link : ''}`
    out.push({ to, subject: `${place}: your schedule for the week of ${label(weekStart)}`, text, html: layout(place, `Hi ${p.name}, here's your week`, `Week of ${label(weekStart)} – ${label(weekEnd)}. ${summary}`, rows, extra, link) })
  }
  return out
}

async function sendAll(user: string, pass: string, place: string, messages: any[]) {
  const mail = transport(user, pass), from = `"${place.replace(/"/g, '')} Schedule" <${user}>`
  let sent = 0, failed = 0; const errors: string[] = []
  for (const m of messages) {
    try { await mail.sendMail({ from, ...m }); sent++ }
    catch (e) { failed++; errors.push(String((e as Error).message || e)) }
  }
  const error = !sent && failed ? (/535|auth|Username and Password/i.test(errors[0]) ? 'Gmail refused the sign-in. Check GMAIL_USER and that GMAIL_APP_PASSWORD is an app password.' : errors[0]) : ''
  return { sent, failed, error }
}

async function people(db: DB) {
  const { data: staff } = await db.from('staff').select('id,name').eq('active', true)
  const { data: contacts } = await db.from('staff_contacts').select('staff_id,email')
  const emailOf = Object.fromEntries((contacts ?? []).filter((c: any) => c.email).map((c: any) => [c.staff_id, c.email])) as Record<string, string>
  return { staff: staff ?? [], emailOf }
}

// Local date, weekday (0 = Sunday) and HH:MM in the restaurant's time zone.
function localNow(tz: string) {
  let parts: Record<string, string> = {}
  try { parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(p => [p.type, p.value])) }
  catch { return localNow('UTC') }
  const date = `${parts.year}-${parts.month}-${parts.day}`
  const [y, m, d] = date.split('-').map(Number)
  return { date, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), time: `${parts.hour}:${parts.minute}` }
}

// Runs every 5 minutes. Sends the weekly automatic email once, and any scheduled sends that are due.
async function cron(user: string, pass: string) {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: st } = await db.from('settings').select('*').eq('id', 1).maybeSingle()
  const place = st?.name || 'Restaurant', link = Deno.env.get('APP_URL') || st?.app_url || ''
  const { staff, emailOf } = await people(db)
  const log: any[] = []

  if (st?.auto_send) {
    const now = localNow(st.timezone || 'UTC')
    const ahead = ((8 - now.dow) % 7) || 7  // days until next Monday
    const week = addDays(now.date, ahead)
    if (now.dow === Number(st.auto_day) && now.time >= String(st.auto_time || '18:00') && st.last_auto_week !== week) {
      const { data: pub } = await db.from('published_weeks').select('week_start').eq('week_start', week).maybeSingle()
      if (pub) {
        const r = await sendAll(user, pass, place, await scheduleEmails(db, place, link, week, null, staff, emailOf))
        await db.from('settings').update({ last_auto_week: week, last_auto_result: r.error || `Sent ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}` }).eq('id', 1)
        log.push({ auto: week, ...r })
      } else {
        await db.from('settings').update({ last_auto_result: `Not sent: week of ${label(week)} is not published yet` }).eq('id', 1)
      }
    }
  }

  const { data: jobs } = await db.from('email_jobs').select('*').eq('status', 'pending').lte('send_at', new Date().toISOString()).order('send_at').limit(5)
  for (const j of jobs ?? []) {
    // Claim the job first so two runs never send it twice.
    const { data: claimed } = await db.from('email_jobs').update({ status: 'sending' }).eq('id', j.id).eq('status', 'pending').select('id')
    if (!claimed?.length) continue
    const msgs = j.kind === 'open' ? await openEmails(db, place, link, staff, emailOf) : await scheduleEmails(db, place, link, j.week_start, null, staff, emailOf)
    const r = msgs.length ? await sendAll(user, pass, place, msgs) : { sent: 0, failed: 0, error: 'Nobody to email' }
    await db.from('email_jobs').update({ status: r.sent ? 'sent' : 'failed', result: r.error || `Sent to ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}`, sent_at: new Date().toISOString() }).eq('id', j.id)
    log.push({ job: j.id, ...r })
  }
  return json({ ok: true, log })
}

async function openEmails(db: DB, place: string, link: string, staff: any[], emailOf: Record<string, string>) {
  const today = new Date().toISOString().slice(0, 10)
  const { data: open } = await db.from('shifts').select('*').is('staff_id', null).gte('day', today).order('day').order('start_time')
  if (!open?.length) return []
  const rows = open.map((s: any) => [label(s.day), `${t12(s.start_time)} – ${t12(s.end_time)}`, [s.position, s.note].filter(Boolean).join(' · ')])
  return staff.filter(p => emailOf[p.id]).map(p => ({
    to: emailOf[p.id], subject: `${place}: ${open.length} open shift${open.length > 1 ? 's' : ''} available`,
    text: `Hi ${p.name}!\n\nThese shifts need someone:\n\n${rows.map((r: string[]) => r.filter(Boolean).join('  ')).join('\n')}\n\nOpen the app and tap "Pick up" to ask for one.${link ? '\n' + link : ''}`,
    html: layout(place, `Hi ${p.name}, extra shifts are available`, 'These shifts need someone. Open the app and tap "Pick up" to ask for one.', rows, 'First come, first served. Your manager approves each request.', link),
  }))
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const user = Deno.env.get('GMAIL_USER'), pass = (Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s/g, '')
  const body = await req.json().catch(() => ({}))
  const type = body.type || 'schedule'
  if (!user || !pass) return json({ error: 'Email sending is not set up yet. Add GMAIL_USER and GMAIL_APP_PASSWORD in Supabase (Edge Functions > Secrets).' }, type === 'cron' ? 200 : 400)
  if (type === 'cron') return cron(user, pass)

  // Everything else needs a signed-in manager. Uses the caller's own login, so row-level security still applies.
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: mgr } = await db.rpc('is_manager')
  if (!mgr) return json({ error: 'Only a manager can send emails' }, 403)

  const link = Deno.env.get('APP_URL') || req.headers.get('origin') || ''
  const { data: st } = await db.from('settings').select('name,app_url').eq('id', 1).maybeSingle()
  const place = st?.name || 'Restaurant'
  // Remember the app address so automatic emails can link to it too.
  if (link && st && st.app_url !== link) await db.from('settings').update({ app_url: link }).eq('id', 1)
  const { staff, emailOf } = await people(db)
  let messages: any[] = []

  if (type === 'test') {
    const { data: me } = await db.rpc('my_staff_id')
    const to = emailOf[me as string]; if (!to) return json({ error: 'Add your own email on the Team page first' }, 400)
    messages = [{ to, subject: `${place}: test email`, text: 'Email sending works. Your staff will get their schedules from this address.', html: layout(place, 'Email sending works', 'Your staff will get their schedules from this address.', [], '', link) }]
  } else if (type === 'open') {
    messages = await openEmails(db, place, link, staff, emailOf)
    if (!messages.length) return json({ error: 'There are no open shifts to announce, or nobody has an email' }, 400)
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.weekStart || '')) return json({ error: 'Bad request' }, 400)
    messages = await scheduleEmails(db, place, link, body.weekStart, body.staffIds || null, staff, emailOf)
  }
  const r = await sendAll(user, pass, place, messages)
  if (r.error) return json({ error: r.error, sent: r.sent, failed: r.failed }, 502)
  return json({ sent: r.sent, failed: r.failed, skipped: type === 'test' ? 0 : staff.filter((s: any) => !emailOf[s.id]).length })
})
