import { useMemo, useState } from 'react'
import { api } from './api'
import { Tabs, WeekBar, Modal, Stat, copyText } from './parts'
import { weekDays, dLabel, span, hrs, fmtH, today, DAY, parse, short, addDays, personMessage, openMessage, weekMessage, lineUrl } from './util'

export default function Manager(p) {
  const { data } = p
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('tab') || 'schedule' } catch { return 'schedule' } })
  const [shiftEdit, setShiftEdit] = useState(null)
  const [staffEdit, setStaffEdit] = useState(null)
  const shiftIds = new Set(data.shifts.map(s => s.id))
  const pending = data.requests.filter(r => r.status === 'pending' && shiftIds.has(r.shift_id))
  const tabs = [['schedule', 'Schedule'], ['pickup', 'Pick-up shifts', pending.length], ['staff', 'Staff'], ['send', 'Send schedule']]
  const t = tabs.some(x => x[0] === tab) ? tab : 'schedule'
  const ctx = { ...p, setShiftEdit, setStaffEdit, pending }
  return <>
    <Tabs tabs={tabs} tab={t} setTab={setTab} />
    {t === 'schedule' && <Schedule {...ctx} />}
    {t === 'pickup' && <><Schedule {...ctx} pickup /><Requests {...ctx} /></>}
    {t === 'staff' && <StaffList {...ctx} />}
    {t === 'send' && <Send {...ctx} />}
    <Modal open={!!shiftEdit} onClose={() => setShiftEdit(null)}><ShiftForm {...ctx} shift={shiftEdit} close={() => setShiftEdit(null)} /></Modal>
    <Modal open={!!staffEdit} onClose={() => setStaffEdit(null)}><StaffForm {...ctx} person={staffEdit} close={() => setStaffEdit(null)} /></Modal>
  </>
}

function Schedule({ data, weekStart, setWeekStart, setShiftEdit, run, pending, pickup }) {
  const w = weekDays(weekStart)
  const wk = data.shifts.filter(s => s.day >= w[0] && s.day <= w[6])
  const [sure, setSure] = useState(false)
  const add = (day, staff_id) => setShiftEdit({ day, start_time: '09:00', end_time: '17:00', staff_id: staff_id || null, position: data.staff.find(x => x.id === staff_id)?.position || '', note: '' })
  const Chip = ({ s }) => {
    const n = pending.filter(r => r.shift_id === s.id).length
    return <button className={'chip' + (s.staff_id ? '' : ' open')} onClick={() => setShiftEdit(s)}>
      <b>{span(s)}</b>{s.position}{s.note ? ' · ' + s.note : ''}{!s.staff_id && n ? <span className="req"> · {n} want it</span> : null}
    </button>
  }
  const Row = ({ id, name, sub, cls }) => <tr className={cls}>
    <td>{name}{sub && <small>{sub}</small>}</td>
    {w.map(d => <td key={d}><div className="cell">
      {wk.filter(s => (s.staff_id || null) === id && s.day === d).map(s => <Chip key={s.id} s={s} />)}
      <button className="add" aria-label={'Add shift ' + dLabel(d)} onClick={() => add(d, id)}>+</button>
    </div></td>)}
  </tr>
  const copy = () => {
    if (!sure) { setSure(true); return }
    setSure(false)
    run(async () => { const n = await api.copyWeek(addDays(weekStart, -7)); if (!n) throw new Error('Last week has no shifts to copy') }, 'Copied last week’s shifts')
  }
  return <>
    <WeekBar weekStart={weekStart} setWeekStart={setWeekStart} />
    {pickup ? <>
      <div className="row stats">
        <Stat n={wk.filter(s => !s.staff_id).length} label="open shifts this week" hot />
        <Stat n={pending.length} label="requests waiting" />
        <div className="row push"><button className="pri" onClick={() => add(w[0], null)}>+ Add open shift</button></div>
      </div>
      <div className="note">Shifts here have nobody on them yet. Staff see them in their <b>Pick up shifts</b> tab and can ask for them. Approve a request below to give them the shift, and it moves to the Schedule tab.</div>
    </> : <>
      <div className="row stats">
        <Stat n={wk.filter(s => s.staff_id).length} label="shifts this week" />
        <Stat n={fmtH(wk.filter(s => s.staff_id).reduce((a, s) => a + hrs(s), 0))} label="total hours" />
        <div className="row push"><button onClick={copy}>{sure ? 'Tap again to copy' : 'Copy last week’s shifts here'}</button><button className="pri" onClick={() => add(w[0], data.staff[0]?.id)}>+ Add shift</button></div>
      </div>
      {data.staff.length < 2 && <div className="note">Start by adding your staff in the <b>Staff</b> tab. Shifts that nobody is on yet go in the <b>Pick-up shifts</b> tab, where staff can ask to pick them up.</div>}
    </>}
    <div className="scroll"><table className="grid"><thead><tr><th>{pickup ? '' : 'Staff'}</th>{w.map(d => <th key={d} className={d === today() ? 'today' : ''}>{dLabel(d)}</th>)}</tr></thead>
      <tbody>
        {pickup ? <Row id={null} name="Open shifts" sub="Anyone can ask" cls="open" /> : data.staff.map(s => { const h = wk.filter(x => x.staff_id === s.id).reduce((a, x) => a + hrs(x), 0); return <Row key={s.id} id={s.id} name={s.name} sub={(s.position || '') + (h ? ' · ' + fmtH(h) + ' hrs' : '')} /> })}
      </tbody></table></div>
    {pickup && <div className="gapb" />}
  </>
}

function ShiftForm({ shift, data, run, close }) {
  const [f, setF] = useState(() => ({ ...shift, start_time: shift.start_time?.slice(0, 5), end_time: shift.end_time?.slice(0, 5) }))
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const positions = [...new Set(data.staff.map(s => s.position).concat(data.shifts.map(s => s.position)).filter(Boolean))]
  const save = e => { e.preventDefault(); close(); run(() => api.saveShift({ ...f, staff_id: f.staff_id || null }), 'Shift saved') }
  return <form onSubmit={save}>
    <h2>{f.id ? 'Edit shift' : 'Add shift'}</h2>
    <label>Day<input type="date" required value={f.day} onChange={set('day')} /></label>
    <div className="two"><label>Start<input type="time" required value={f.start_time} onChange={set('start_time')} /></label><label>End<input type="time" required value={f.end_time} onChange={set('end_time')} /></label></div>
    <label>Position<input list="positions" value={f.position || ''} onChange={set('position')} placeholder="Server, Cook, Host…" /></label>
    <datalist id="positions">{positions.map(x => <option key={x} value={x} />)}</datalist>
    <label>Who works it<select value={f.staff_id || ''} onChange={set('staff_id')}><option value="">Open: anyone can pick it up</option>{data.staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>Note (optional)<input value={f.note || ''} onChange={set('note')} placeholder="e.g. Close up" /></label>
    <div className="row between">
      {f.id ? <button type="button" className="ghost" onClick={() => { close(); run(() => api.deleteShift(f.id), 'Shift deleted') }}>Delete shift</button> : <span />}
      <div className="row"><button type="button" onClick={close}>Cancel</button><button className="pri">Save</button></div>
    </div>
  </form>
}

function Requests({ data, run, pending, setShiftEdit }) {
  const byId = Object.fromEntries(data.shifts.map(s => [s.id, s]))
  const name = id => data.staff.find(s => s.id === id)?.name || 'Someone'
  const done = data.requests.filter(r => r.status !== 'pending' && byId[r.shift_id]).slice(0, 20)
  const Card = ({ r }) => { const s = byId[r.shift_id]; return <div className={'card' + (r.status === 'pending' ? ' hot' : '')}>
    <div className="row between"><h3>{name(r.staff_id)}</h3><Status s={r.status} mgr /></div>
    <div>wants <b>{dLabel(s.day)}, {span(s)}</b> {s.position}</div>
    {r.status === 'pending' && <div className="row"><button className="pri" onClick={() => run(() => api.approve(r.id), 'Approved: ' + name(r.staff_id) + ' has the shift')}>Approve</button><button onClick={() => run(() => api.decline(r.id), 'Declined')}>Decline</button></div>}
  </div> }
  return <div className="cols">
    <section><h2>Waiting for approval</h2>
      {pending.length ? <div className="cards">{pending.map(r => <Card key={r.id} r={r} />)}</div> : <p className="empty">No requests right now. When staff ask for an open shift, it shows up here.</p>}
    </section>
    <section><h2>Recent decisions</h2>
      {done.length ? <div className="cards">{done.map(r => <Card key={r.id} r={r} />)}</div> : <p className="empty">Approved and declined requests show up here.</p>}
    </section>
  </div>
}

export const DayBox = ({ d }) => <div className="d">{DAY[parse(d).getDay()]}<small>{short(d)}</small></div>
export const Status = ({ s, mgr }) => <span className={'status st-' + s}>{s === 'pending' ? (mgr ? 'Waiting for you' : 'Waiting') : s === 'approved' ? 'Approved' : (mgr ? 'Declined' : 'Not this time')}</span>

function StaffList({ data, setStaffEdit }) {
  const c = Object.fromEntries(data.contacts.map(x => [x.staff_id, x]))
  return <>
    <div className="row between head"><h2>Staff ({data.staff.length})</h2><button className="pri" onClick={() => setStaffEdit({ role: 'staff' })}>+ Add staff</button></div>
    <div className="note">Each person signs in with the email you enter here. Send them the app link, and they’ll get a sign-in code by email.</div>
    <div className="cards">{data.staff.map(s => <div className="card" key={s.id}>
      <div className="row between"><h3>{s.name}{s.role === 'manager' ? ' (manager)' : ''}</h3><button onClick={() => setStaffEdit({ ...s, ...(c[s.id] || {}) })}>Edit</button></div>
      <div className="meta">{s.position || 'No position set'}</div>
      <div className="meta">{c[s.id]?.email || 'No email'}<br />{c[s.id]?.phone || 'No mobile number'}</div>
    </div>)}</div>
  </>
}

function StaffForm({ person, run, close, me }) {
  const [f, setF] = useState({ ...person })
  const [sure, setSure] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const save = e => { e.preventDefault(); close(); run(() => api.saveStaff(f), 'Saved') }
  return <form onSubmit={save}>
    <h2>{f.id ? 'Edit staff member' : 'Add staff member'}</h2>
    <label>Name<input required value={f.name || ''} onChange={set('name')} /></label>
    <label>Main position<input value={f.position || ''} onChange={set('position')} placeholder="Server" /></label>
    <label>Email (used to sign in)<input type="email" value={f.email || ''} onChange={set('email')} /></label>
    <label>Mobile number<input type="tel" value={f.phone || ''} onChange={set('phone')} /></label>
    <label>Role<select value={f.role || 'staff'} onChange={set('role')} disabled={f.id === me}><option value="staff">Staff</option><option value="manager">Manager (can edit the schedule)</option></select></label>
    <p className="meta">Email and phone are only visible to managers and to that person.</p>
    <div className="row between">
      {f.id && f.id !== me ? <button type="button" className="ghost" onClick={() => { if (!sure) { setSure(true); return } close(); run(() => api.removeStaff(f.id), 'Removed. Their upcoming shifts are now open.') }}>{sure ? 'Tap again to remove' : 'Remove person'}</button> : <span />}
      <div className="row"><button type="button" onClick={close}>Cancel</button><button className="pri">Save</button></div>
    </div>
  </form>
}

function Send({ data, weekStart, setWeekStart, setToast, run }) {
  const c = Object.fromEntries(data.contacts.map(x => [x.staff_id, x]))
  const byId = Object.fromEntries(data.staff.map(s => [s.id, s]))
  const w = weekDays(weekStart)
  const wk = data.shifts.filter(s => s.day >= w[0] && s.day <= w[6])
  const om = openMessage(data.shifts)
  const [busy, setBusy] = useState(false)
  const emailAll = async () => {
    setBusy(true)
    await run(async () => {
      const r = await api.emailSchedules(w[0], data.staff.filter(s => c[s.id]?.email).map(s => s.id))
      setToast(`Emailed ${r.sent} people${r.failed ? `, ${r.failed} failed` : ''}`)
    })
    setBusy(false)
  }
  return <>
    <WeekBar weekStart={weekStart} setWeekStart={setWeekStart} />
    <div className="card hot gapb">
      <h3>Email everyone their schedule</h3>
      <p className="meta">Sends each person their own shifts for {short(w[0])} – {short(w[6])} from the app. Needs email sending set up (see README).</p>
      <div><button className="pri" disabled={busy} onClick={emailAll}>{busy ? 'Sending…' : 'Email all staff now'}</button></div>
    </div>
    <div className="note">The buttons below open your own email, text or LINE app with the message filled in, and you press Send there. If a button does nothing, use Copy and paste.</div>
    <div className="cards gapb">
      <Msg title="Whole week for the group chat" to="Paste in your LINE group" text={weekMessage(wk, byId, weekStart)} setToast={setToast} />
      {om && <Msg title="Open shifts announcement" to="Paste in your LINE group" text={om} setToast={setToast} />}
    </div>
    <h2>One message per person</h2>
    <div className="cards">{data.staff.map(s => <Msg key={s.id} title={s.name} to={[c[s.id]?.email, c[s.id]?.phone].filter(Boolean).join(' · ') || 'Add email or mobile in Staff'} text={personMessage(s, data.shifts, weekStart)} email={c[s.id]?.email} phone={c[s.id]?.phone} setToast={setToast} />)}</div>
  </>
}

function Msg({ title, to, text, email, phone, setToast }) {
  return <div className="card">
    <div className="row between"><h3>{title}</h3><span className="meta">{to}</span></div>
    <pre className="msg">{text}</pre>
    <div className="row">
      {email && <a className="btn" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your schedule')}&body=${encodeURIComponent(text)}`}>Email</a>}
      {phone && <a className="btn" href={`sms:${phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}`}>Text</a>}
      <a className="btn" href={lineUrl(text)} target="_blank" rel="noopener">LINE</a>
      <button onClick={() => copyText(text, setToast)}>Copy</button>
    </div>
  </div>
}
