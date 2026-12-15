export const pad = n => String(n).padStart(2, '0')
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
export const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) }
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
export const comingWeek = () => { const n = new Date(); return n.getDay() === 0 ? addDays(monday(n), 7) : monday(n) }
export const weekDays = start => [0, 1, 2, 3, 4, 5, 6].map(i => ymd(addDays(start, i)))
export const weekOf = day => ymd(monday(parse(day)))
export const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAYLONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dLabel = s => { const d = parse(s); return DAY[d.getDay()] + ' ' + MON[d.getMonth()] + ' ' + d.getDate() }
export const short = s => { const d = parse(s); return MON[d.getMonth()] + ' ' + d.getDate() }
export const longDay = s => { const d = parse(s); return DAYLONG[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate() }
export const fmtT = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return h + (m ? ':' + pad(m) : '') + ap }
export const span = s => fmtT(s.start_time) + ' – ' + fmtT(s.end_time)
const mins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0) }
export const hrs = s => { if (!s.start_time || !s.end_time) return 0; let m = mins(s.end_time) - mins(s.start_time); if (m <= 0) m += 1440; return m / 60 }
export const fmtH = h => String(Math.round(h * 10) / 10)
export const money = n => (Math.round(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })
export const today = () => ymd(new Date())
export const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]?.toUpperCase()).join('')
export const sumH = list => list.reduce((a, s) => a + hrs(s), 0)
export const relDay = d => d === today() ? 'Today' : d === ymd(addDays(new Date(), 1)) ? 'Tomorrow' : longDay(d)

// Is a shift happening right now?
export function onNow(s) {
  const n = new Date(), t = n.getHours() * 60 + n.getMinutes()
  const a = mins(s.start_time), b = mins(s.end_time)
  if (s.day === today()) return b > a ? t >= a && t < b : t >= a
  if (b <= a && s.day === ymd(addDays(n, -1))) return t < b
  return false
}

// Time off that covers a day for a person.
export const offOn = (timeOff, staffId, day, statuses = ['approved']) =>
  timeOff.find(o => o.staff_id === staffId && statuses.includes(o.status) && o.start_day <= day && o.end_day >= day)

// Warnings for one person's shifts in a week: overlaps, overtime, working during approved time off.
export function warnings(staffId, weekShifts, timeOff, otHours) {
  const mine = weekShifts.filter(s => s.staff_id === staffId)
  const out = {}
  const add = (id, msg) => { (out[id] ||= []).push(msg) }
  for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) {
    const a = mine[i], b = mine[j]
    if (a.day !== b.day) continue
    const a1 = mins(a.start_time), a2 = a1 + hrs(a) * 60, b1 = mins(b.start_time), b2 = b1 + hrs(b) * 60
    if (a1 < b2 && b1 < a2) { add(a.id, 'Overlaps another shift'); add(b.id, 'Overlaps another shift') }
  }
  for (const s of mine) if (offOn(timeOff, staffId, s.day)) add(s.id, 'Has approved time off')
  const total = sumH(mine)
  return { byShift: out, overtime: otHours && total > otHours ? total - otHours : 0, total }
}

export function personMessage(person, shifts, start, place) {
  const w = weekDays(start)
  const mine = shifts.filter(x => x.staff_id === person.id && x.day >= w[0] && x.day <= w[6])
  let t = `Hi ${person.name}! Your ${place ? place + ' ' : ''}schedule for the week of ${dLabel(w[0])}:\n\n`
  t += mine.length
    ? mine.map(x => `${dLabel(x.day)}: ${span(x)}${x.position ? ' · ' + x.position : ''}${x.note ? ' (' + x.note + ')' : ''}`).join('\n') + `\n\nTotal: ${fmtH(sumH(mine))} hrs`
    : 'No shifts this week.'
  const open = shifts.filter(x => !x.staff_id && x.day >= w[0] && x.day <= w[6] && x.day >= today())
  if (open.length) t += `\n\n${open.length} open shift${open.length > 1 ? 's' : ''} available to pick up. Open the schedule app to ask for one.`
  return t
}
export function openMessage(shifts, place) {
  const open = shifts.filter(x => !x.staff_id && x.day >= today())
  if (!open.length) return ''
  return `${place ? place + ': ' : ''}Open shifts available to pick up\n\n${open.map(x => `${dLabel(x.day)}: ${span(x)}${x.position ? ' · ' + x.position : ''}`).join('\n')}\n\nOpen the schedule app and tap "Pick up".`
}
export function weekMessage(shifts, staffById, start, place) {
  const w = weekDays(start)
  return `${place ? place + ' · ' : ''}Schedule for the week of ${dLabel(w[0])}\n\n` + w.map(d => {
    const l = shifts.filter(x => x.day === d)
    return `${dLabel(d)}\n` + (l.length ? l.map(x => `  ${span(x)}  ${x.staff_id ? (staffById[x.staff_id]?.name || '?') : 'OPEN'}${x.position ? ' (' + x.position + ')' : ''}`).join('\n') : '  —')
  }).join('\n')
}
export const lineUrl = t => 'https://line.me/R/msg/text/?' + encodeURIComponent(t)

// Calendar file (.ics) so staff can add their shifts to Google Calendar, Apple Calendar or Outlook.
export function icsFile(shifts, place) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const dt = (day, t, plus = 0) => { const d = addDays(parse(day), plus); return ymd(d).replace(/-/g, '') + 'T' + t.slice(0, 5).replace(':', '') + '00' }
  const esc = s => String(s || '').replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n')
  const ev = shifts.map(s => [
    'BEGIN:VEVENT', `UID:${s.id}@restaurant-schedule`, `DTSTAMP:${stamp}`,
    `DTSTART:${dt(s.day, s.start_time)}`, `DTEND:${dt(s.day, s.end_time, mins(s.end_time) <= mins(s.start_time) ? 1 : 0)}`,
    `SUMMARY:${esc((place ? place + ' shift' : 'Work shift') + (s.position ? ' · ' + s.position : ''))}`,
    s.note ? `DESCRIPTION:${esc(s.note)}` : null, 'END:VEVENT',
  ].filter(Boolean).join('\r\n'))
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Restaurant schedule//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n')
}
export function download(name, text, type = 'text/calendar') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
