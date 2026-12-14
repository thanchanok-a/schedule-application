import { sb } from './supabase'
import { ymd, addDays } from './util'

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }

export const api = {
  me: async () => ok(await sb.rpc('my_staff_id')),
  isManager: async () => ok(await sb.rpc('is_manager')),
  staff: async () => ok(await sb.from('staff').select('*').eq('active', true).order('name')),
  contacts: async () => ok(await sb.from('staff_contacts').select('*')),
  shifts: async (from, to) => ok(await sb.from('shifts').select('*').gte('day', from).lte('day', to).order('day').order('start_time')),
  requests: async () => ok(await sb.from('pickup_requests').select('*').order('created_at', { ascending: false }).limit(200)),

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

  saveStaff: async (p) => {
    const row = { name: p.name, position: p.position || '', role: p.role || 'staff' }
    let id = p.id
    if (id) ok(await sb.from('staff').update(row).eq('id', id))
    else id = ok(await sb.from('staff').insert(row).select('id').single()).id
    ok(await sb.from('staff_contacts').upsert({ staff_id: id, email: p.email ? p.email.trim().toLowerCase() : null, phone: p.phone || '', line_id: p.line_id || '' }))
    return id
  },
  removeStaff: async id => {
    ok(await sb.from('shifts').update({ staff_id: null }).eq('staff_id', id).gte('day', ymd(new Date())))
    ok(await sb.from('staff').update({ active: false }).eq('id', id))
    ok(await sb.from('staff_contacts').delete().eq('staff_id', id))
  },

  ask: async (shift_id, staff_id) => ok(await sb.from('pickup_requests').insert({ shift_id, staff_id })),
  cancel: async id => ok(await sb.from('pickup_requests').delete().eq('id', id)),
  approve: async id => ok(await sb.rpc('approve_request', { req: id })),
  decline: async id => ok(await sb.from('pickup_requests').update({ status: 'declined' }).eq('id', id)),

  emailSchedules: async (weekStart, staffIds) => {
    const { data, error } = await sb.functions.invoke('send-schedule', { body: { weekStart, staffIds } })
    if (error) throw new Error(error.message)
    return data
  },
}

// Calls onChange whenever shifts, requests or staff change anywhere.
export function watch(onChange) {
  const ch = sb.channel('changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shifts' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pickup_requests' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'staff' }, onChange)
    .subscribe()
  return () => sb.removeChannel(ch)
}
