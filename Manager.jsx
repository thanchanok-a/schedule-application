import { useMemo, useState } from 'react'
import { api } from './api'
import { WeekBar, Modal, Stat, Avatar, Status, Empty, PageHead, Confirm, Icon, copyText } from './parts'
import { weekDays, dLabel, span, hrs, fmtH, today, short, addDays, ymd, parse, money, sumH, warnings, offOn, onNow, longDay, monday, personMessage, openMessage, weekMessage, lineUrl } from './util'

export default function Manager(p) {
  const [shiftEdit, setShiftEdit] = useState(null)
  const [staffEdit, setStaffEdit] = useState(null)
  const ctx = { ...p, setShiftEdit, setStaffEdit, ...derive(p) }
  return <>
    {p.page === 'home' && <Dashboard {...ctx} />}
    {p.page === 'schedule' && <Schedule {...ctx} />}
    {p.page === 'requests' && <Requests {...ctx} />}
    {p.page === 'team' && <Team {...ctx} />}
    {p.page === 'send' && <Send {...ctx} />}
    {p.page === 'settings' && <Settings {...ctx} />}
    <Modal open={!!shiftEdit} onClose={() => setShiftEdit(null)}>{shiftEdit && <ShiftForm {...ctx} shift={shiftEdit} close={() => setShiftEdit(null)} />}</Modal>
    <Modal open={!!staffEdit} onClose={() => setStaffEdit(null)}>{staffEdit && <StaffForm {...ctx} person={staffEdit} close={() => setStaffEdit(null)} />}</Modal>
  </>
}

// Values several pages need.
function derive({ data, weekStart }) {
  const w = weekDays(weekStart)
  const wk = data.shifts.filter(s => s.day >= w[0] && s.day <= w[6])
  const contact = Object.fromEntries(data.contacts.map(x => [x.staff_id, x]))
  const byId = Object.fromEntries(data.staff.map(s => [s.id, s]))
  const shiftById = Object.fromEntries(data.shifts.map(s => [s.id, s]))
  const pending = data.requests.filter(r => r.status === 'pending' && shiftById[r.shift_id])
  const pendingOff = data.timeOff.filter(o => o.status === 'pending')
  const wage = id => Number(contact[id]?.wage) || 0
  const cost = list => list.reduce((a, s) => a + (s.staff_id ? hrs(s) * wage(s.staff_id) : 0), 0)
  const isPub = start => data.published.includes(ymd(start))
  return { w, wk, contact, byId, shiftById, pending, pendingOff, wage, cost, isPub, place: data.settings.name }
}

const emailedMsg = r => r.sent ? `Emailed ${r.sent} ${r.sent === 1 ? 'person' : 'people'}${r.failed ? `, ${r.failed} failed` : ''}${r.skipped ? `. ${r.skipped} have no email on the Team page` : ''}` : 'Nobody to email. Add emails on the Team page.'
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

/* ---------------- Dashboard ---------------- */
function Dashboard({ data, myName, byId, pending, pendingOff, cost, isPub, go, setShiftEdit, wage }) {
  const t = today()
  const todays = data.shifts.filter(s => s.day === t && s.staff_id).sort((a, b) => a.start_time.localeCompare(b.start_time))
  const now = data.shifts.filter(s => s.staff_id && onNow(s))
  const thisW = monday(new Date()), nextW = addDays(thisW, 7)
  const inW = (s, st) => s.day >= ymd(st) && s.day <= ymd(addDays(st, 6))
  const weekShifts = data.shifts.filter(s => inW(s, thisW) && s.staff_id)
  const openSoon = data.shifts.filter(s => !s.staff_id && s.day >= t && s.day <= ymd(addDays(new Date(), 7)))
  const ot = data.settings.ot_hours
  const overtime = data.staff.map(s => ({ s, h: sumH(weekShifts.filter(x => x.staff_id === s.id)) })).filter(x => ot && x.h > ot)
  const nextHasShifts = data.shifts.some(s => inW(s, nextW))
  const todo = []
  if (pending.length) todo.push({ icon: 'swap', text: `${pending.length} shift request${pending.length > 1 ? 's' : ''} to review`, go: 'requests' })
  if (pendingOff.length) todo.push({ icon: 'sun', text: `${pendingOff.length} time off request${pendingOff.length > 1 ? 's' : ''} to review`, go: 'requests' })
  if (openSoon.length) todo.push({ icon: 'alert', text: `${openSoon.length} open shift${openSoon.length > 1 ? 's' : ''} in the next 7 days still need someone`, go: 'schedule' })
  if (!isPub(thisW) && data.shifts.some(s => inW(s, thisW))) todo.push({ icon: 'eye', text: 'This week’s schedule isn’t published, so staff can’t see it', go: 'schedule' })
  if (nextHasShifts && !isPub(nextW)) todo.push({ icon: 'eye', text: `Next week (${short(ymd(nextW))}) is still a draft`, go: 'schedule' })
  if (!nextHasShifts) todo.push({ icon: 'cal', text: `Next week (${short(ymd(nextW))}) has no shifts yet`, go: 'schedule' })
  for (const o of overtime) todo.push({ icon: 'clock', text: `${o.s.name} is at ${fmtH(o.h)} hrs this week (over ${ot})`, go: 'schedule' })
  const hasWages = data.staff.some(s => wage(s.id))

  return <>
    <PageHead title={`${greet()}, ${myName.split(' ')[0]}`} sub={longDay(t)}>
      <button onClick={() => go('send')}><Icon n="send" />Send schedule</button>
      <button className="pri" onClick={() => go('schedule')}><Icon n="cal" />Build schedule</button>
    </PageHead>
    <div className="stats">
      <Stat label="On shift now" n={now.length} icon="clock" sub={now.length ? now.slice(0, 3).map(s => byId[s.staff_id]?.name.split(' ')[0]).join(', ') + (now.length > 3 ? '…' : '') : 'Nobody right now'} />
      <Stat label="Working today" n={new Set(todays.map(s => s.staff_id)).size} icon="users" sub={`${todays.length} shift${todays.length === 1 ? '' : 's'}`} />
      <Stat label="Open shifts" n={data.shifts.filter(s => !s.staff_id && s.day >= t).length} icon="swap" tone={openSoon.length ? 'warn' : ''} sub="upcoming, need someone" />
      <Stat label="This week" n={fmtH(sumH(weekShifts)) + ' h'} icon="coin" sub={hasWages ? 'Est. labor ' + money(cost(weekShifts)) : 'Add pay rates in Team to see cost'} />
    </div>
    <div className="cols">
      <section className="card">
        <div className="card-h"><h2>Today</h2><span className="meta">{todays.length} shift{todays.length === 1 ? '' : 's'}</span></div>
        {todays.length ? <div className="list">{todays.map(s => <button key={s.id} className="li" onClick={() => setShiftEdit(s)}>
          <Avatar name={byId[s.staff_id]?.name} id={s.staff_id} />
          <div className="li-main"><b>{byId[s.staff_id]?.name || 'Former staff'}</b><span className="meta">{s.position || '—'}{s.note ? ' · ' + s.note : ''}</span></div>
          <div className="li-end"><span className="tnum">{span(s)}</span>{onNow(s) && <span className="pill st-approved">On now</span>}</div>
        </button>)}</div> : <Empty title="No one is scheduled today" />}
      </section>
      <section className="card">
        <div className="card-h"><h2>Needs your attention</h2></div>
        {todo.length ? <div className="list">{todo.map((x, i) => <button key={i} className="li" onClick={() => go(x.go)}>
          <span className="li-ic"><Icon n={x.icon} s={16} /></span><div className="li-main"><span>{x.text}</span></div><Icon n="right" s={16} />
        </button>)}</div> : <Empty icon="check" title="All caught up">No requests waiting and every shift is covered.</Empty>}
      </section>
    </div>
  </>
}

/* ---------------- Schedule ---------------- */
function Schedule({ data, weekStart, setWeekStart, setShiftEdit, run, pending, w, wk, cost, wage, isPub, byId, place, setToast }) {
  const pub = isPub(weekStart)
  const setToastMsg = r => setTimeout(() => setToast(emailedMsg(r)), 50)
  const ot = data.settings.ot_hours
  const add = (day, staff_id) => setShiftEdit({ day, start_time: '', end_time: '', staff_id: staff_id || null, position: data.staff.find(x => x.id === staff_id)?.position || '', note: '' })
  const warn = useMemo(() => Object.fromEntries(data.staff.map(s => [s.id, warnings(s.id, wk, data.timeOff, ot)])), [wk, data.timeOff, data.staff, ot])
  const open = wk.filter(s => !s.staff_id)
  const hasWages = data.staff.some(s => wage(s.id))

  const Chip = ({ s }) => {
    const n = pending.filter(r => r.shift_id === s.id)
    const ws = s.staff_id ? warn[s.staff_id]?.byShift[s.id] : null
    const drop = n.find(r => r.kind === 'drop')
    return <button className={'chip' + (s.staff_id ? '' : ' open') + (ws ? ' bad' : '')} style={s.position ? { '--pc': posHue(s.position, data.settings.positions) } : null} onClick={() => setShiftEdit(s)} title={ws ? ws.join(', ') : ''}>
      <b className="tnum">{span(s)}</b>
      <span className="chip-sub">{s.position || 'No position'}{s.note ? ' · ' + s.note : ''}</span>
      {ws && <span className="chip-flag"><Icon n="alert" s={12} />{ws[0]}</span>}
      {!s.staff_id && n.length > 0 && <span className="chip-flag hot">{n.length} want{n.length === 1 ? 's' : ''} it</span>}
      {drop && <span className="chip-flag hot">Wants to give away</span>}
    </button>
  }
  const Cell = ({ id, d }) => {
    const off = id && offOn(data.timeOff, id, d, ['approved', 'pending'])
    return <td className={(d === today() ? 'today ' : '') + (off ? (off.status === 'approved' ? 'off' : 'offp') : '')}><div className="cell">
      {off && <span className="offtag">{off.status === 'approved' ? 'Time off' : 'Asked for off'}</span>}
      {wk.filter(s => (s.staff_id || null) === id && s.day === d).map(s => <Chip key={s.id} s={s} />)}
      <button className="add noprint" aria-label={'Add shift ' + dLabel(d)} onClick={() => add(d, id)}><Icon n="plus" s={14} /></button>
    </div></td>
  }
  return <>
    <PageHead title="Schedule" sub={place + ' · week of ' + longDay(w[0])}>
      <button className="noprint" onClick={() => print()}><Icon n="print" />Print</button>
      {pub && <Confirm className="noprint" confirm={`Email ${data.staff.length} people?`} onConfirm={() => run(async () => { const r = await api.emailSchedules(w[0]); setToastMsg(r) })}><Icon n="send" />Email staff</Confirm>}
      {pub
        ? <Confirm className="noprint" confirm="Tap again to hide from staff" onConfirm={() => run(() => api.unpublish(weekStart), 'Moved back to draft. Staff can’t see this week now.')}>Unpublish</Confirm>
        : <button className="pri noprint" disabled={!wk.length} onClick={() => run(() => api.publish(weekStart), 'Published. Staff can now see this week. Tap Email staff to send it to them.')}><Icon n="check" />Publish week</button>}
    </PageHead>
    <WeekBar weekStart={weekStart} setWeekStart={setWeekStart}>
      <span className={'pill ' + (pub ? 'st-approved' : 'st-draft')}>{pub ? 'Published' : 'Draft, staff can’t see it'}</span>
      <Confirm className="sm noprint" confirm="Tap again to copy" onConfirm={() => run(async () => { const n = await api.copyWeek(addDays(weekStart, -7)); if (!n) throw new Error('Last week has no shifts to copy') }, 'Copied last week’s shifts')}><Icon n="copy" s={16} />Copy last week</Confirm>
      {wk.length > 0 && !pub && <Confirm className="sm ghost noprint" confirm={`Delete all ${wk.length} shifts?`} onConfirm={() => run(() => api.clearWeek(weekStart), 'Week cleared')}><Icon n="trash" s={16} />Clear</Confirm>}
    </WeekBar>
    <div className="stats noprint">
      <Stat label="Shifts" n={wk.filter(s => s.staff_id).length} sub={`${new Set(wk.filter(s => s.staff_id).map(s => s.staff_id)).size} people working`} />
      <Stat label="Scheduled hours" n={fmtH(sumH(wk.filter(s => s.staff_id)))} />
      <Stat label="Est. labor cost" n={hasWages ? money(cost(wk)) : '—'} sub={hasWages ? 'pay rate × hours' : 'Add pay rates in Team'} />
      <Stat label="Open shifts" n={open.length} tone={open.length ? 'warn' : ''} sub={open.length ? 'staff can pick these up' : 'all covered'} />
    </div>
    {data.staff.length < 2 && <div className="note noprint">Start by adding your team on the <a href="#/team">Team</a> page. Then tap <b>+</b> in any cell to add a shift, or leave “Who works it” empty to post an open shift anyone can pick up.</div>}
    <div className="printhead"><h2>{place}</h2><p>Schedule · {longDay(w[0])} – {longDay(w[6])}</p></div>
    <div className="gridwrap"><table className="grid">
      <thead><tr><th>Team</th>{w.map(d => <th key={d} className={d === today() ? 'today' : ''}><span>{dLabel(d).split(' ')[0]}</span> <b>{parse(d).getDate()}</b></th>)}</tr></thead>
      <tbody>
        <tr className="openrow"><td><div className="who"><span className="li-ic hot"><Icon n="swap" s={14} /></span><div><b>Open shifts</b><small>Anyone can pick up</small></div></div></td>{w.map(d => <Cell key={d} id={null} d={d} />)}</tr>
        {data.staff.map(s => { const x = warn[s.id]; return <tr key={s.id}>
          <td><div className="who"><Avatar name={s.name} id={s.id} s={28} /><div><b>{s.name}</b><small className={x.overtime ? 'bad' : ''}>{s.position || '—'}{x.total ? ' · ' + fmtH(x.total) + 'h' : ''}{x.overtime ? ' (overtime)' : ''}</small></div></div></td>
          {w.map(d => <Cell key={d} id={s.id} d={d} />)}
        </tr> })}
      </tbody>
      <tfoot><tr><td>Daily total</td>{w.map(d => { const l = wk.filter(s => s.day === d && s.staff_id); return <td key={d}><b className="tnum">{fmtH(sumH(l))}h</b>{hasWages && <small> · {money(cost(l))}</small>}</td> })}</tr></tfoot>
    </table></div>
  </>
}
const posHue = (p, list) => { const i = (list || []).indexOf(p); const h = [212, 152, 28, 268, 340, 188, 48, 110]; return h[(i >= 0 ? i : [...p].reduce((a, c) => a + c.charCodeAt(0), 0)) % h.length] }

function ShiftForm({ shift, data, run, close, byId, weekStart }) {
  const [f, setF] = useState(() => ({ ...shift, start_time: shift.start_time?.slice(0, 5) || '', end_time: shift.end_time?.slice(0, 5) || '' }))
  const [repeat, setRepeat] = useState([])
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const positions = [...new Set((data.settings.positions || []).concat(data.staff.map(s => s.position)).filter(Boolean))]
  const days = weekDays(monday(parse(f.day || ymd(weekStart))))
  const busy = id => {
    const off = offOn(data.timeOff, id, f.day)
    if (off) return ' (time off)'
    if (data.shifts.some(s => s.staff_id === id && s.day === f.day && s.id !== f.id)) return ' (already working)'
    return ''
  }
  const save = async e => {
    e.preventDefault()
    const list = [f.day, ...repeat.filter(d => d !== f.day)]
    close()
    run(async () => { for (const day of list) await api.saveShift({ ...f, day, id: day === f.day ? f.id : undefined, staff_id: f.staff_id || null }) }, list.length > 1 ? `${list.length} shifts saved` : 'Shift saved')
  }
  return <form onSubmit={save} className="form">
    <div className="form-h"><h2>{f.id ? 'Edit shift' : 'Add shift'}</h2><button type="button" className="icon" aria-label="Close" onClick={close}><Icon n="x" /></button></div>
    {data.settings.presets?.length > 0 && <div><span className="lbl">Quick times</span><div className="presets">{data.settings.presets.map(p => <button type="button" key={p.label} className={'preset' + (f.start_time === p.start && f.end_time === p.end ? ' on' : '')} onClick={() => setF({ ...f, start_time: p.start, end_time: p.end })}><b>{p.label}</b><small>{span({ start_time: p.start, end_time: p.end })}</small></button>)}</div></div>}
    <label>Day<input type="date" required value={f.day} onChange={set('day')} /></label>
    <div className="two"><label>Start<input type="time" required value={f.start_time} onChange={set('start_time')} /></label><label>End<input type="time" required value={f.end_time} onChange={set('end_time')} /></label></div>
    {f.start_time && f.end_time && <p className="meta">{fmtH(hrs(f))} hours{f.end_time <= f.start_time ? ', ends after midnight' : ''}</p>}
    <label>Who works it<select value={f.staff_id || ''} onChange={e => setF({ ...f, staff_id: e.target.value, position: f.position || byId[e.target.value]?.position || '' })}>
      <option value="">Open shift: anyone can pick it up</option>
      {data.staff.map(s => <option key={s.id} value={s.id}>{s.name}{busy(s.id)}</option>)}
    </select></label>
    {f.staff_id && offOn(data.timeOff, f.staff_id, f.day) && <p className="warnline"><Icon n="alert" s={14} />{byId[f.staff_id]?.name} has approved time off this day.</p>}
    <label>Position<input list="positions" value={f.position || ''} onChange={set('position')} placeholder="Server, Cook, Host…" /></label>
    <datalist id="positions">{positions.map(x => <option key={x} value={x} />)}</datalist>
    <label>Note (optional)<input value={f.note || ''} onChange={set('note')} placeholder="e.g. Opening, Patio section, Close up" /></label>
    {!f.id && <div><span className="lbl">Also add on</span><div className="daypick">{days.map(d => <label key={d} className={'dp' + (d === f.day || repeat.includes(d) ? ' on' : '')}><input type="checkbox" disabled={d === f.day} checked={d === f.day || repeat.includes(d)} onChange={e => setRepeat(e.target.checked ? [...repeat, d] : repeat.filter(x => x !== d))} />{dLabel(d).split(' ')[0]}</label>)}</div></div>}
    <div className="row between form-f">
      {f.id ? <Confirm className="ghost danger-text" confirm="Tap again to delete" onConfirm={() => { close(); run(() => api.deleteShift(f.id), 'Shift deleted') }}><Icon n="trash" s={16} />Delete</Confirm> : <span />}
      <div className="row"><button type="button" onClick={close}>Cancel</button><button className="pri">Save shift</button></div>
    </div>
  </form>
}

/* ---------------- Requests ---------------- */
function Requests({ data, run, pending, pendingOff, shiftById, byId, wk }) {
  const [tab, setTab] = useState('shifts')
  const name = id => byId[id]?.name || 'Former staff'
  const doneShift = data.requests.filter(r => r.status !== 'pending' && shiftById[r.shift_id]).slice(0, 15)
  const doneOff = data.timeOff.filter(o => o.status !== 'pending').slice(-15).reverse()
  const ot = data.settings.ot_hours
  const weekHours = (id, day) => { const st = ymd(monday(parse(day))), en = ymd(addDays(monday(parse(day)), 6)); return sumH(data.shifts.filter(s => s.staff_id === id && s.day >= st && s.day <= en)) }

  const ShiftReq = ({ r }) => { const s = shiftById[r.shift_id]; const drop = r.kind === 'drop'
    const after = drop ? 0 : weekHours(r.staff_id, s.day) + hrs(s)
    const clash = !drop && data.shifts.some(x => x.staff_id === r.staff_id && x.day === s.day)
    const off = !drop && offOn(data.timeOff, r.staff_id, s.day)
    return <div className={'req' + (r.status === 'pending' ? ' pending' : '')}>
      <Avatar name={name(r.staff_id)} id={r.staff_id} />
      <div className="li-main">
        <div className="row"><b>{name(r.staff_id)}</b><span className={'pill ' + (drop ? 'st-drop' : 'st-pick')}>{drop ? 'Give away' : 'Pick up'}</span>{r.status !== 'pending' && <Status s={r.status} mgr />}</div>
        <span>{drop ? 'can’t work' : 'wants'} <b>{dLabel(s.day)}, {span(s)}</b>{s.position ? ' · ' + s.position : ''}</span>
        {r.status === 'pending' && drop && <span className="meta">Approving turns it into an open shift that others can pick up.</span>}
        {r.status === 'pending' && (clash || off || (ot && after > ot)) && <span className="warnline"><Icon n="alert" s={14} />{[clash && 'Already working that day', off && 'Has time off that day', ot && after > ot && `Would be at ${fmtH(after)} hrs that week`].filter(Boolean).join(' · ')}</span>}
      </div>
      {r.status === 'pending' && <div className="row"><button onClick={() => run(() => api.decline(r.id), 'Declined')}>Decline</button><button className="pri" onClick={() => run(() => api.approve(r.id), drop ? 'Approved. The shift is now open.' : 'Approved: ' + name(r.staff_id) + ' has the shift')}>Approve</button></div>}
    </div> }
  const OffReq = ({ o }) => { const n = data.shifts.filter(s => s.staff_id === o.staff_id && s.day >= o.start_day && s.day <= o.end_day)
    return <div className={'req' + (o.status === 'pending' ? ' pending' : '')}>
      <Avatar name={name(o.staff_id)} id={o.staff_id} />
      <div className="li-main">
        <div className="row"><b>{name(o.staff_id)}</b>{o.status !== 'pending' && <Status s={o.status} mgr />}</div>
        <span><b>{o.start_day === o.end_day ? longDay(o.start_day) : `${dLabel(o.start_day)} – ${dLabel(o.end_day)}`}</b>{o.reason ? ' · ' + o.reason : ''}</span>
        {n.length > 0 && <span className="warnline"><Icon n="alert" s={14} />Scheduled for {n.length} shift{n.length > 1 ? 's' : ''} in this time. Move or open them after approving.</span>}
      </div>
      {o.status === 'pending' ? <div className="row"><button onClick={() => run(() => api.setOff(o.id, 'declined'), 'Declined')}>Decline</button><button className="pri" onClick={() => run(() => api.setOff(o.id, 'approved'), 'Time off approved')}>Approve</button></div>
        : <Confirm className="ghost sm" confirm="Tap again to delete" onConfirm={() => run(() => api.cancelOff(o.id), 'Removed')}>Remove</Confirm>}
    </div> }

  return <>
    <PageHead title="Requests" sub="Approve shift pick-ups, shift give-aways and time off." />
    <div className="segtabs" role="tablist">
      <button role="tab" aria-selected={tab === 'shifts'} onClick={() => setTab('shifts')}>Shift requests{pending.length ? <span className="badge">{pending.length}</span> : null}</button>
      <button role="tab" aria-selected={tab === 'off'} onClick={() => setTab('off')}>Time off{pendingOff.length ? <span className="badge">{pendingOff.length}</span> : null}</button>
    </div>
    {tab === 'shifts' ? <>
      <section className="card"><div className="card-h"><h2>Waiting for you</h2></div>
        {pending.length ? <div className="list">{pending.map(r => <ShiftReq key={r.id} r={r} />)}</div> : <Empty icon="inbox" title="No shift requests">When staff ask to pick up an open shift or give one away, it shows up here.</Empty>}</section>
      {doneShift.length > 0 && <section className="card"><div className="card-h"><h2>Recent decisions</h2></div><div className="list">{doneShift.map(r => <ShiftReq key={r.id} r={r} />)}</div></section>}
    </> : <>
      <section className="card"><div className="card-h"><h2>Waiting for you</h2></div>
        {pendingOff.length ? <div className="list">{pendingOff.map(o => <OffReq key={o.id} o={o} />)}</div> : <Empty icon="sun" title="No time off requests">Staff can ask for days off from their app. Approved days show on the schedule.</Empty>}</section>
      {doneOff.length > 0 && <section className="card"><div className="card-h"><h2>Recent</h2></div><div className="list">{doneOff.map(o => <OffReq key={o.id} o={o} />)}</div></section>}
    </>}
  </>
}

/* ---------------- Team ---------------- */
function Team({ data, setStaffEdit, contact, wk, wage }) {
  const [q, setQ] = useState('')
  const list = data.staff.filter(s => (s.name + ' ' + s.position).toLowerCase().includes(q.toLowerCase()))
  return <>
    <PageHead title="Team" sub={`${data.staff.length} people. Each person signs in with the email you add here.`}>
      <button className="pri" onClick={() => setStaffEdit({ role: 'staff' })}><Icon n="plus" />Add person</button>
    </PageHead>
    {data.staff.length > 6 && <input className="search" placeholder="Search by name or position" value={q} onChange={e => setQ(e.target.value)} />}
    <div className="card flush"><div className="tablewrap"><table className="tbl">
      <thead><tr><th>Name</th><th>Position</th><th>Contact</th><th className="r">Pay / hr</th><th className="r">This week</th><th></th></tr></thead>
      <tbody>{list.map(s => { const c = contact[s.id] || {}; const h = sumH(wk.filter(x => x.staff_id === s.id)); return <tr key={s.id}>
        <td><div className="who"><Avatar name={s.name} id={s.id} s={32} /><div><b>{s.name}</b>{s.role === 'manager' && <small className="pill st-pick">Manager</small>}</div></div></td>
        <td>{s.position || <span className="meta">—</span>}</td>
        <td><div className="meta">{c.email || 'No email, can’t sign in'}</div><div className="meta">{c.phone || ''}</div></td>
        <td className="r tnum">{wage(s.id) ? money(wage(s.id)) : <span className="meta">—</span>}</td>
        <td className="r tnum">{h ? fmtH(h) + ' h' : <span className="meta">—</span>}</td>
        <td className="r"><button className="sm" onClick={() => setStaffEdit({ ...s, ...c })}>Edit</button></td>
      </tr> })}</tbody>
    </table></div></div>
    <p className="meta gap">Email, phone and pay are only visible to managers and to that person.</p>
  </>
}

function StaffForm({ person, run, close, me, data }) {
  const [f, setF] = useState({ ...person })
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const save = e => { e.preventDefault(); close(); run(() => api.saveStaff(f), f.id ? 'Saved' : `${f.name} added. Send them the app link so they can sign in.`) }
  return <form onSubmit={save} className="form">
    <div className="form-h"><h2>{f.id ? 'Edit team member' : 'Add team member'}</h2><button type="button" className="icon" aria-label="Close" onClick={close}><Icon n="x" /></button></div>
    <label>Full name<input required value={f.name || ''} onChange={set('name')} /></label>
    <div className="two">
      <label>Main position<input list="positions2" value={f.position || ''} onChange={set('position')} placeholder="Server" /></label>
      <label>Pay per hour<input type="number" min="0" step="0.01" inputMode="decimal" value={f.wage || ''} onChange={set('wage')} placeholder="0" /></label>
    </div>
    <datalist id="positions2">{(data.settings.positions || []).map(x => <option key={x} value={x} />)}</datalist>
    <label>Email (used to sign in)<input type="email" value={f.email || ''} onChange={set('email')} placeholder="name@example.com" /></label>
    <div className="two">
      <label>Mobile number<input type="tel" value={f.phone || ''} onChange={set('phone')} /></label>
      <label>LINE ID (optional)<input value={f.line_id || ''} onChange={set('line_id')} /></label>
    </div>
    <label>Access<select value={f.role || 'staff'} onChange={set('role')} disabled={f.id === me}><option value="staff">Team member: sees schedule, picks up shifts</option><option value="manager">Manager: can edit everything</option></select></label>
    <div className="row between form-f">
      {f.id && f.id !== me ? <Confirm className="ghost danger-text" confirm="Tap again to remove" onConfirm={() => { close(); run(() => api.removeStaff(f.id), 'Removed. Their upcoming shifts are now open.') }}>Remove person</Confirm> : <span />}
      <div className="row"><button type="button" onClick={close}>Cancel</button><button className="pri">Save</button></div>
    </div>
  </form>
}

/* ---------------- Send ---------------- */
function Send({ data, weekStart, setWeekStart, setToast, run, contact, byId, w, wk, isPub, place, go }) {
  const om = openMessage(data.shifts, place)
  const [busy, setBusy] = useState(false)
  const pub = isPub(weekStart)
  const working = data.staff.filter(s => wk.some(x => x.staff_id === s.id))
  const emailAll = async () => {
    setBusy(true)
    await run(async () => {
      const r = await api.emailSchedules(w[0], data.staff.filter(s => contact[s.id]?.email).map(s => s.id))
      setTimeout(() => setToast(emailedMsg(r)), 50)
    })
    setBusy(false)
  }
  const other = async (fn) => { setBusy(true); await run(async () => { const r = await fn(); setTimeout(() => setToast(emailedMsg(r)), 50) }); setBusy(false) }
  return <>
    <PageHead title="Send schedule" sub="Share the week by email, text or LINE." />
    <WeekBar weekStart={weekStart} setWeekStart={setWeekStart} />
    {!pub && wk.length > 0 && <div className="note warn"><Icon n="alert" s={16} /><span>This week is still a draft, so staff who open the app won’t see it yet. <button className="link" onClick={() => run(() => api.publish(weekStart), 'Published')}>Publish it now</button></span></div>}
    <div className="cols">
      <section className="card">
        <div className="card-h"><h2>Email everyone automatically</h2></div>
        <p className="meta">Sends each person their own shifts for {short(w[0])} – {short(w[6])}, from your Gmail. Open shifts can go to everyone too.</p>
        <div className="row">
          <button className="pri" disabled={busy} onClick={emailAll}><Icon n="send" />{busy ? 'Sending…' : `Email all ${data.staff.filter(s => contact[s.id]?.email).length} people`}</button>
          {om && <Confirm confirm="Tap again to email everyone" onConfirm={() => other(api.emailOpen)}>Email open shifts</Confirm>}
          <button className="ghost sm" disabled={busy} onClick={() => other(api.emailTest)}>Send me a test</button>
        </div>
      </section>
      <section className="card">
        <div className="card-h"><h2>Post to your group chat</h2></div>
        <p className="meta">Copy the full week or the open shifts and paste them in your LINE group. Or print the schedule and share a photo.</p>
        <div className="row">
          <button onClick={() => copyText(weekMessage(wk, byId, weekStart, place), setToast)}><Icon n="copy" s={16} />Copy full week</button>
          <a className="btn" href={lineUrl(weekMessage(wk, byId, weekStart, place))} target="_blank" rel="noopener">Share to LINE</a>
          {om && <button onClick={() => copyText(om, setToast)}><Icon n="copy" s={16} />Copy open shifts</button>}
          <button onClick={() => { go('schedule'); setTimeout(() => print(), 400) }}><Icon n="print" s={16} />Print</button>
        </div>
      </section>
    </div>
    <AutoSend key={`${data.settings.auto_send}-${data.settings.auto_day}-${data.settings.auto_time}`} data={data} run={run} w={w} isPub={isPub} weekStart={weekStart} />
    <h2 className="h2gap">One message per person <span className="meta">({working.length} working this week)</span></h2>
    <p className="meta">Each button opens your email, text or LINE app with the message filled in. You press Send there.</p>
    <div className="cards">{data.staff.map(s => <Msg key={s.id} person={s} c={contact[s.id] || {}} text={personMessage(s, data.shifts, weekStart, place)} setToast={setToast} place={place} />)}</div>
  </>
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const myTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' } }
const when = iso => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const localInput = d => { const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return x.toISOString().slice(0, 16) }

// Weekly automatic email, plus one-time sends at a date and time.
function AutoSend({ data, run, w, isPub, weekStart }) {
  const s = data.settings
  const [f, setF] = useState(() => ({ auto_send: !!s.auto_send, auto_day: s.auto_day ?? 0, auto_time: s.auto_time || '18:00' }))
  const [at, setAt] = useState(() => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return localInput(d) })
  const [kind, setKind] = useState('schedule')
  const tz = myTz()
  const changed = f.auto_send !== !!s.auto_send || Number(f.auto_day) !== Number(s.auto_day ?? 0) || f.auto_time !== (s.auto_time || '18:00') || (f.auto_send && s.timezone !== tz)
  const jobs = data.jobs || []
  return <section className="card gapt">
    <div className="card-h"><h2>Send automatically</h2>{s.auto_send && <span className="pill st-approved">On</span>}</div>
    <div className="autorow">
      <label className="check"><input type="checkbox" checked={f.auto_send} onChange={e => setF({ ...f, auto_send: e.target.checked })} />Every week, email everyone their schedule for the next week</label>
      <div className="row">
        <select aria-label="Day" value={f.auto_day} onChange={e => setF({ ...f, auto_day: e.target.value })} disabled={!f.auto_send}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
        <input aria-label="Time" type="time" value={f.auto_time} onChange={e => setF({ ...f, auto_time: e.target.value })} disabled={!f.auto_send} />
        <button className="pri" disabled={!changed} onClick={() => run(() => api.saveAuto({ ...f, timezone: tz }), f.auto_send ? `Saved. Emails go out every ${DAYS[f.auto_day]} at ${f.auto_time}.` : 'Automatic emails turned off')}>Save</button>
      </div>
      <p className="meta">Times are in your time zone ({tz}). Only a published week is sent, so publish it before then.{s.last_auto_result ? ` Last time: ${s.last_auto_result}.` : ''}</p>
    </div>
    <div className="autorow">
      <b>Or send once at a date and time</b>
      <div className="row">
        <select aria-label="What to send" value={kind} onChange={e => setKind(e.target.value)}>
          <option value="schedule">Schedule for {short(w[0])} – {short(w[6])}</option>
          <option value="open">Open shifts list</option>
        </select>
        <input aria-label="Send at" type="datetime-local" value={at} onChange={e => setAt(e.target.value)} />
        <button onClick={() => { const d = new Date(at); if (!(d > new Date())) return run(async () => { throw new Error('Pick a time in the future') }); run(() => api.scheduleSend(kind, w[0], d.toISOString()), `Scheduled for ${when(d.toISOString())}`) }}><Icon n="clock" s={16} />Schedule</button>
      </div>
      {kind === 'schedule' && !isPub(weekStart) && <p className="warnline"><Icon n="alert" s={14} />This week is still a draft. Staff get the email, but can't see the week in the app until you publish it.</p>}
    </div>
    {jobs.length > 0 && <div className="list">{jobs.map(j => <div key={j.id} className="li static">
      <span className="li-ic"><Icon n="clock" s={16} /></span>
      <div className="li-main"><b>{when(j.send_at)}</b><span className="meta">{j.kind === 'open' ? 'Open shifts list' : `Schedule for the week of ${short(j.week_start)}`}{j.result ? ' · ' + j.result : ''}</span></div>
      {j.status === 'pending' ? <Confirm className="sm ghost" confirm="Tap again to cancel" onConfirm={() => run(() => api.cancelJob(j.id), 'Cancelled')}>Cancel</Confirm> : <span className={'pill ' + (j.status === 'sent' ? 'st-approved' : j.status === 'failed' ? 'st-drop' : 'st-pending')}>{j.status === 'sent' ? 'Sent' : j.status === 'failed' ? 'Failed' : 'Sending'}</span>}
    </div>)}</div>}
  </section>
}

function Msg({ person, c, text, setToast, place }) {
  const [open, setOpen] = useState(false)
  return <div className="card msgcard">
    <div className="who"><Avatar name={person.name} id={person.id} /><div><b>{person.name}</b><small>{[c.email, c.phone].filter(Boolean).join(' · ') || 'Add email or mobile in Team'}</small></div></div>
    <pre className={'msg' + (open ? ' open' : '')} onClick={() => setOpen(!open)}>{text}</pre>
    <div className="row">
      {c.email && <a className="btn sm" href={`mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent((place ? place + ': ' : '') + 'Your schedule')}&body=${encodeURIComponent(text)}`}>Email</a>}
      {c.phone && <a className="btn sm" href={`sms:${c.phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}`}>Text</a>}
      <a className="btn sm" href={lineUrl(text)} target="_blank" rel="noopener">LINE</a>
      <button className="sm" onClick={() => copyText(text, setToast)}>Copy</button>
    </div>
  </div>
}

/* ---------------- Settings ---------------- */
function Settings({ data, run }) {
  const [f, setF] = useState(() => ({ ...data.settings, positionsText: (data.settings.positions || []).join(', '), presets: (data.settings.presets || []).map(p => ({ ...p })) }))
  const setP = (i, k, v) => setF({ ...f, presets: f.presets.map((p, j) => j === i ? { ...p, [k]: v } : p) })
  const save = e => {
    e.preventDefault()
    run(() => api.saveSettings({ ...f, positions: f.positionsText.split(',').map(x => x.trim()).filter(Boolean), presets: f.presets.filter(p => p.label && p.start && p.end) }), 'Settings saved')
  }
  return <>
    <PageHead title="Settings" sub="These apply to everyone in your restaurant." />
    <form className="card form settings" onSubmit={save}>
      <label>Restaurant name<input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <label>Overtime warning after (hours per week)<input type="number" min="0" value={f.ot_hours} onChange={e => setF({ ...f, ot_hours: e.target.value })} /></label>
      <label>Positions (separate with commas)<input value={f.positionsText} onChange={e => setF({ ...f, positionsText: e.target.value })} placeholder="Server, Cook, Host" /></label>
      <div>
        <span className="lbl">Quick shift times</span>
        <p className="meta">These show as one-tap buttons when you add a shift.</p>
        <div className="presetrows">{f.presets.map((p, i) => <div className="presetrow" key={i}>
          <input aria-label="Name" value={p.label} onChange={e => setP(i, 'label', e.target.value)} placeholder="Name" />
          <input aria-label="Start" type="time" value={p.start} onChange={e => setP(i, 'start', e.target.value)} />
          <input aria-label="End" type="time" value={p.end} onChange={e => setP(i, 'end', e.target.value)} />
          <button type="button" className="icon" aria-label="Remove" onClick={() => setF({ ...f, presets: f.presets.filter((_, j) => j !== i) })}><Icon n="x" /></button>
        </div>)}</div>
        <button type="button" className="sm" onClick={() => setF({ ...f, presets: [...f.presets, { label: '', start: '09:00', end: '17:00' }] })}><Icon n="plus" s={16} />Add quick time</button>
      </div>
      <div className="row form-f"><button className="pri">Save settings</button></div>
    </form>
  </>
}
