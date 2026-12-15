import { sb } from './supabase'
import { ymd, addDays } from './util'

const ok = ({ data, error }) => { if (error) throw new Error(friendly(error.message)); return data }
const friendly = m =>
  /relation .* does not exist|could not find the table/i.test(m) ? 'The database needs the v2 upgrade. Run supabase/upgrade-v2.sql in Supabase (see README).'
  : /duplicate key|unique/i.test(m) ? 'You already asked for this one.'
  : /row-level security/i.test(m) ? 'You don’t have permission to do that.'
  : m

// Settings may not exist yet on databases that haven't run the v2 upgrade. Fall back to defaults.
export const DEFAULT_SETTINGS = {
  name: 'Our Restaurant', ot_hours: 40,
  presets: [{ label: 'Morning', start: '07:00', end: '15:00' }, { label: 'Lunch', start: '10:30', end: '15:00' }, { label: 'Dinner', start: '16:00', end: '22:00' }, { label: 'Close', start: '17:00', end: '23:30' }],
  positions: ['Server', 'Cook', 'Host', 'Bartender', 'Dishwasher', 'Manager'],
}
const soft = async (q, fallback) => { const { data, error } = await q; if (error) { console.warn(error.message); return fallback } return data }

// Calls the send-schedule email function and turns its errors into readable messages.
async function invoke(body) {
  const { data, error } = await sb.functions.invoke('send-schedule', { body })
  if (error) {
    let msg = error.message
    try { const j = await error.context.json(); if (j?.error) msg = j.error } catch { }
    if (/Failed to send a request|not found|404/i.test(msg)) msg = 'Email sending isn’t set up yet (the send-schedule function is missing).'
    throw new Error(msg)
  }
  return data
}

export const api = {
  me: async () => ok(await sb.rpc('my_staff_id')),
  isManager: async () => ok(await sb.rpc('is_manager')),
  staff: async () => ok(await sb.from('staff').select('*').eq('active', true).order('name')),
  contacts: async () => ok(await sb.from('staff_contacts').select('*')),
  shifts: async (from, to) => ok(await sb.from('shifts').select('*').gte('day', from).lte('day', to).order('day').order('start_time')),
  requests: async () => ok(await sb.from('pickup_requests').select('*').order('created_at', { ascending: false }).limit(300)),
  settings: async () => ({ ...DEFAULT_SETTINGS, ...(await soft(sb.from('settings').select('*').eq('id', 1).maybeSingle(), null) || {}) }),
  published: async () => (await soft(sb.from('published_weeks').select('*'), [])).map(x => x.week_start),
  timeOff: async () => soft(sb.from('time_off').select('*').gte('end_day', ymd(addDays(new Date(), -60))).order('start_day'), []),

  jobs: async () => soft(sb.from('email_jobs').select('*').order('send_at', { ascending: false }).limit(20), []),
  saveAuto: async s => ok(await sb.from('settings').update({ auto_send: !!s.auto_send, auto_day: Number(s.auto_day), auto_time: s.auto_time, timezone: s.timezone }).eq('id', 1)),
  scheduleSend: async (kind, week_start, send_at) => ok(await sb.from('email_jobs').insert({ kind, week_start: kind === 'schedule' ? week_start : null, send_at })),
  cancelJob: async id => ok(await sb.from('email_jobs').delete().eq('id', id)),
  saveSettings: async s => ok(await sb.from('settings').upsert({ id: 1, name: s.name, ot_hours: Number(s.ot_hours) || 40, presets: s.presets, positions: s.positions })),

  saveShift: async s => {
    const row = { day: s.day, start_time: s.start_time, end_time: s.end_time, position: s.position || '', staff_id: s.staff_id || null, note: s.note || '' }
    return s.id ? ok(await sb.from('shifts').update(row).eq('id', s.id)) : ok(await sb.from('shifts').insert(row))
  },
  deleteShift: async id => ok(await sb.from('shifts').delete().eq('id', id)),
  copyWeek: async (fromStart) => {
    const prev = await api.shifts(ymd(fromStart), ymd(addDays(fromStart, 6)))
    if (!prev.length) return 0
    ok(await sb.from('shifts').insert(prev.map(s => ({ day: ymd(addDays(new Date(s.day + 'T00:00'), 7)), start_time: s.start_time, end_time: s.end_time, position: s.position, staff_id: s.staff_id, note: s.note }))))
    return prev.length
  },
  clearWeek: async start => ok(await sb.from('shifts').delete().gte('day', ymd(start)).lte('day', ymd(addDays(start, 6)))),
  publish: async start => ok(await sb.from('published_weeks').upsert({ week_start: ymd(start), published_at: new Date().toISOString() })),
  unpublish: async start => ok(await sb.from('published_weeks').delete().eq('week_start', ymd(start))),

  saveStaff: async (p) => {
    const row = { name: p.name.trim(), position: p.position || '', role: p.role || 'staff' }
    let id = p.id
    if (id) ok(await sb.from('staff').update(row).eq('id', id))
    else id = ok(await sb.from('staff').insert(row).select('id').single()).id
    const contact = { staff_id: id, email: p.email ? p.email.trim().toLowerCase() : null, phone: p.phone || '', line_id: p.line_id || '' }
    const withWage = { ...contact, wage: Number(p.wage) || 0 }
    const r = await sb.from('staff_contacts').upsert(withWage)
    if (r.error && /wage/.test(r.error.message)) ok(await sb.from('staff_contacts').upsert(contact)); else ok(r)
    return id
  },
  removeStaff: async id => {
    ok(await sb.from('shifts').update({ staff_id: null }).eq('staff_id', id).gte('day', ymd(new Date())))
    ok(await sb.from('staff').update({ active: false }).eq('id', id))
    ok(await sb.from('staff_contacts').delete().eq('staff_id', id))
  },

  ask: async (shift_id, staff_id, kind = 'pickup') => ok(await sb.from('pickup_requests').insert(kind === 'pickup' ? { shift_id, staff_id } : { shift_id, staff_id, kind })),
  cancel: async id => ok(await sb.from('pickup_requests').delete().eq('id', id)),
  approve: async id => ok(await sb.rpc('approve_request', { req: id })),
  decline: async id => ok(await sb.from('pickup_requests').update({ status: 'declined' }).eq('id', id)),

  askOff: async (staff_id, start_day, end_day, reason) => ok(await sb.from('time_off').insert({ staff_id, start_day, end_day, reason: reason || '' })),
  setOff: async (id, status) => ok(await sb.from('time_off').update({ status }).eq('id', id)),
  cancelOff: async id => ok(await sb.from('time_off').delete().eq('id', id)),

  emailSchedules: (weekStart, staffIds) => invoke({ type: 'schedule', weekStart, staffIds }),
  emailOpen: () => invoke({ type: 'open' }),
  emailTest: () => invoke({ type: 'test' }),
}

// Calls onChange whenever anything changes anywhere.
export function watch(onChange) {
  const ch = sb.channel('changes')
  for (const t of ['shifts', 'pickup_requests', 'staff', 'time_off', 'published_weeks', 'settings', 'email_jobs'])
    ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, onChange)
  ch.subscribe()
  return () => sb.removeChannel(ch)
}
