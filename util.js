export const pad = n => String(n).padStart(2, '0')
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
export const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) }
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
export const comingWeek = () => { const n = new Date(); return n.getDay() === 0 ? addDays(monday(n), 7) : monday(n) }
export const weekDays = start => [0, 1, 2, 3, 4, 5, 6].map(i => ymd(addDays(start, i)))
export const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dLabel = s => { const d = parse(s); return DAY[d.getDay()] + ' ' + MON[d.getMonth()] + ' ' + d.getDate() }
export const short = s => { const d = parse(s); return MON[d.getMonth()] + ' ' + d.getDate() }
export const fmtT = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h < 12 ? 'a' : 'p'; h = h % 12 || 12; return h + (m ? ':' + pad(m) : '') + ap }
export const span = s => fmtT(s.start_time) + '–' + fmtT(s.end_time)
export const hrs = s => { if (!s.start_time || !s.end_time) return 0; const [a, b] = s.start_time.split(':').map(Number), [c, d] = s.end_time.split(':').map(Number); let m = (c * 60 + d) - (a * 60 + b); if (m <= 0) m += 1440; return m / 60 }
export const fmtH = h => String(Math.round(h * 10) / 10)
export const today = () => ymd(new Date())

export function personMessage(person, shifts, start) {
  const w = weekDays(start)
  const mine = shifts.filter(x => x.staff_id === person.id && x.day >= w[0] && x.day <= w[6])
  let t = `Hi ${person.name}! Your schedule for the week of ${dLabel(w[0])}:\n\n`
  t += mine.length
    ? mine.map(x => `${dLabel(x.day)}: ${span(x)}${x.position ? ' ' + x.position : ''}${x.note ? ' (' + x.note + ')' : ''}`).join('\n') + `\n\nTotal: ${fmtH(mine.reduce((a, x) => a + hrs(x), 0))} hrs`
    : 'No shifts this week.'
  const open = shifts.filter(x => !x.staff_id && x.day >= w[0] && x.day <= w[6] && x.day >= today())
  if (open.length) t += `\n\nOpen shifts you can pick up: ${open.length}. Open the schedule app to ask for one.`
  return t
}
export function openMessage(shifts) {
  const open = shifts.filter(x => !x.staff_id && x.day >= today())
  if (!open.length) return ''
  return `Open shifts available to pick up:\n\n${open.map(x => `${dLabel(x.day)}: ${span(x)}${x.position ? ' ' + x.position : ''}`).join('\n')}\n\nOpen the schedule app and tap "Ask to pick up".`
}
export function weekMessage(shifts, staffById, start) {
  const w = weekDays(start)
  return `Schedule for the week of ${dLabel(w[0])}\n\n` + w.map(d => {
    const l = shifts.filter(x => x.day === d)
    return `${dLabel(d)}\n` + (l.length ? l.map(x => `  ${span(x)} ${x.staff_id ? (staffById[x.staff_id]?.name || '?') : 'OPEN'}${x.position ? ' (' + x.position + ')' : ''}`).join('\n') : '  —')
  }).join('\n')
}
export const lineUrl = t => 'https://line.me/R/msg/text/?' + encodeURIComponent(t)
