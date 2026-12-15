import { useState } from 'react'
import { api } from './api'
import { WeekBar, Stat, Avatar, Status, Empty, PageHead, Confirm, Icon, DayBox } from './parts'
import { weekDays, span, hrs, fmtH, today, sumH, dLabel, longDay, relDay, ymd, addDays, parse, monday, icsFile, download, onNow } from './util'

export default function Staff(p) {
  const { data, me } = p
  const byId = Object.fromEntries(data.staff.map(s => [s.id, s]))
  const shiftById = Object.fromEntries(data.shifts.map(s => [s.id, s]))
  const t = today()
  const mine = data.shifts.filter(s => s.staff_id === me)
  const upcoming = mine.filter(s => s.day > t || (s.day === t && (onNow(s) || s.end_time.slice(0, 5) > new Date().toTimeString().slice(0, 5) || s.end_time <= s.start_time)))
  const myReq = data.requests.filter(r => r.staff_id === me && shiftById[r.shift_id])
  const reqFor = (shiftId, kind) => myReq.find(r => r.shift_id === shiftId && r.kind === kind && r.status === 'pending')
  const ctx = { ...p, byId, shiftById, mine, upcoming, myReq, reqFor, place: data.settings.name }
  return <>
    {p.page === 'home' && <Home {...ctx} />}
    {p.page === 'schedule' && <MySchedule {...ctx} />}
    {p.page === 'open' && <Open {...ctx} />}
    {p.page === 'requests' && <TimeOff {...ctx} />}
  </>
}

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }
const addCal = (list, place, setToast) => { if (!list.length) return setToast('No upcoming shifts to add'); download('my-shifts.ics', icsFile(list, place)); setToast('Calendar file downloaded. Open it to add your shifts.') }

function Coworkers({ s, data, byId, me }) {
  const others = data.shifts.filter(x => x.day === s.day && x.staff_id && x.staff_id !== me)
  if (!others.length) return null
  return <div className="cowork"><span className="meta">Also working:</span>{others.slice(0, 6).map(x => <span key={x.id} className="cw" title={span(x)}><Avatar name={byId[x.staff_id]?.name} id={x.staff_id} s={22} />{byId[x.staff_id]?.name.split(' ')[0]}</span>)}{others.length > 6 && <span className="meta">+{others.length - 6}</span>}</div>
}

function Home({ data, me, myName, upcoming, byId, go, setToast, place }) {
  const next = upcoming[0]
  const wkStart = ymd(monday(new Date())), wkEnd = ymd(addDays(monday(new Date()), 6))
  const thisWeek = data.shifts.filter(s => s.staff_id === me && s.day >= wkStart && s.day <= wkEnd)
  const open = data.shifts.filter(s => !s.staff_id && s.day >= today())
  return <>
    <PageHead title={`${greet()}, ${myName.split(' ')[0]}`} sub={longDay(today())} />
    {next ? <section className="hero">
      <span className="hero-k">{onNow(next) ? 'You’re on shift now' : 'Your next shift'}</span>
      <h2>{relDay(next.day)}</h2>
      <div className="hero-t tnum">{span(next)}</div>
      <div className="hero-m">{[next.position, fmtH(hrs(next)) + ' hours', next.note].filter(Boolean).join(' · ')}</div>
      <Coworkers s={next} data={data} byId={byId} me={me} />
    </section> : <section className="hero muted"><span className="hero-k">Your next shift</span><h2>Nothing scheduled yet</h2><div className="hero-m">You’ll see it here once your manager publishes the schedule.</div></section>}
    <div className="stats">
      <Stat label="This week" n={thisWeek.length} sub={`shift${thisWeek.length === 1 ? '' : 's'} · ${fmtH(sumH(thisWeek))} hours`} icon="cal" />
      <Stat label="Open shifts" n={open.length} sub="you can pick up" icon="swap" tone={open.length ? 'warn' : ''} />
    </div>
    <section className="card">
      <div className="card-h"><h2>Coming up</h2><button className="sm" onClick={() => addCal(upcoming, place, setToast)}><Icon n="dl" s={16} />Add to calendar</button></div>
      {upcoming.length ? <div className="list">{upcoming.slice(0, 6).map(s => <div key={s.id} className="li static">
        <DayBox d={s.day} /><div className="li-main"><b className="tnum">{span(s)}</b><span className="meta">{relDay(s.day)}{s.position ? ' · ' + s.position : ''}{s.note ? ' · ' + s.note : ''}</span></div><span className="meta tnum">{fmtH(hrs(s))}h</span>
      </div>)}</div> : <Empty title="No upcoming shifts" />}
      {upcoming.length > 6 && <button className="ghost sm" onClick={() => go('schedule')}>See all</button>}
    </section>
    {open.length > 0 && <button className="banner-btn" onClick={() => go('open')}><Icon n="swap" /><span><b>{open.length} open shift{open.length > 1 ? 's' : ''}</b> available. Want extra hours?</span><Icon n="right" /></button>}
  </>
}

function MySchedule({ data, me, weekStart, setWeekStart, run, byId, reqFor, mine, place, setToast }) {
  const [team, setTeam] = useState(false)
  const w = weekDays(weekStart)
  const pub = data.published.includes(ymd(weekStart))
  const wk = data.shifts.filter(s => s.day >= w[0] && s.day <= w[6])
  const my = wk.filter(s => s.staff_id === me)
  return <>
    <PageHead title={team ? 'Team schedule' : 'My shifts'} sub={place}>
      <div className="seg"><button aria-pressed={!team} onClick={() => setTeam(false)}>Mine</button><button aria-pressed={team} onClick={() => setTeam(true)}>Everyone</button></div>
    </PageHead>
    <WeekBar weekStart={weekStart} setWeekStart={setWeekStart}>{!team && my.length > 0 && <button className="sm" onClick={() => addCal(my, place, setToast)}><Icon n="dl" s={16} />Add week to calendar</button>}</WeekBar>
    {!pub && !wk.length ? <Empty title="Not published yet">Your manager hasn’t published this week’s schedule. You’ll see it here as soon as they do.</Empty> : <>
      {!team && <div className="stats"><Stat label="Shifts" n={my.length} /><Stat label="Hours" n={fmtH(sumH(my))} /></div>}
      <div className="days">{w.map(d => {
        const l = team ? wk.filter(s => s.day === d && s.staff_id) : my.filter(s => s.day === d)
        if (!team && !l.length) return <div key={d} className={'dayrow empty' + (d === today() ? ' today' : '')}><DayBox d={d} /><span className="meta">Off</span></div>
        if (team && !l.length) return null
        return <div key={d} className={'dayrow' + (d === today() ? ' today' : '')}><DayBox d={d} /><div className="dayitems">{l.map(s => {
          const drop = reqFor(s.id, 'drop')
          return <div key={s.id} className="dayitem">
            {team && <Avatar name={byId[s.staff_id]?.name} id={s.staff_id} s={28} />}
            <div className="li-main"><b className="tnum">{span(s)}</b><span className="meta">{team ? (byId[s.staff_id]?.name || '') + (s.position ? ' · ' + s.position : '') : [s.position, fmtH(hrs(s)) + 'h', s.note].filter(Boolean).join(' · ')}</span></div>
            {!team && s.day >= today() && (drop
              ? <div className="row"><span className="pill st-pending">Give-away requested</span><button className="sm ghost" onClick={() => run(() => api.cancel(drop.id), 'Request cancelled. The shift is still yours.')}>Undo</button></div>
              : <Confirm className="sm" confirm="Tap again to ask" onConfirm={() => run(() => api.ask(s.id, me, 'drop'), 'Sent. Your manager will decide. Until then, the shift is still yours.')}>Can’t make it</Confirm>)}
          </div> })}</div></div>
      })}</div>
    </>}
  </>
}

function Open({ data, me, run, reqFor, mine }) {
  const open = data.shifts.filter(s => !s.staff_id && s.day >= today())
  const byDay = [...new Set(open.map(s => s.day))]
  return <>
    <PageHead title="Open shifts" sub="Ask for a shift. Your manager approves it, then it appears in My shifts." />
    {open.length ? <div className="days">{byDay.map(d => <div key={d} className="dayrow"><DayBox d={d} /><div className="dayitems">{open.filter(s => s.day === d).map(s => {
      const r = reqFor(s.id, 'pickup')
      const clash = mine.some(x => x.day === s.day)
      return <div key={s.id} className="dayitem">
        <div className="li-main"><b className="tnum">{span(s)}</b><span className="meta">{[s.position, fmtH(hrs(s)) + 'h', s.note].filter(Boolean).join(' · ')}</span>{clash && <span className="warnline"><Icon n="alert" s={14} />You already work this day</span>}</div>
        {r ? <div className="row"><span className="pill st-pending">Requested</span><button className="sm ghost" onClick={() => run(() => api.cancel(r.id), 'Request cancelled')}>Cancel</button></div>
          : <button className="pri sm" onClick={() => run(() => api.ask(s.id, me), 'Request sent to your manager')}>Pick up</button>}
      </div> })}</div></div>)}</div>
      : <Empty icon="swap" title="No open shifts right now">When your manager posts an open shift, it shows up here.</Empty>}
  </>
}

function TimeOff({ data, me, run, myReq, shiftById }) {
  const t = today()
  const [f, setF] = useState({ start: t, end: t, reason: '' })
  const mineOff = data.timeOff.filter(o => o.staff_id === me).sort((a, b) => b.start_day.localeCompare(a.start_day))
  const submit = async e => {
    e.preventDefault()
    if (await run(() => api.askOff(me, f.start, f.end < f.start ? f.start : f.end, f.reason), 'Time off request sent')) setF({ start: t, end: t, reason: '' })
  }
  return <>
    <PageHead title="Time off" sub="Ask for days off ahead of time so your manager can plan around them." />
    <div className="cols">
      <form className="card form" onSubmit={submit}>
        <div className="card-h"><h2>Request time off</h2></div>
        <div className="two">
          <label>From<input type="date" required min={t} value={f.start} onChange={e => setF({ ...f, start: e.target.value, end: e.target.value > f.end ? e.target.value : f.end })} /></label>
          <label>To<input type="date" required min={f.start} value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></label>
        </div>
        <label>Reason (optional)<input value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} placeholder="e.g. Family event, exam" /></label>
        <div><button className="pri">Send request</button></div>
      </form>
      <section className="card">
        <div className="card-h"><h2>My requests</h2></div>
        {mineOff.length || myReq.length ? <div className="list">
          {mineOff.map(o => <div key={o.id} className="li static">
            <span className="li-ic"><Icon n="sun" s={16} /></span>
            <div className="li-main"><b>{o.start_day === o.end_day ? dLabel(o.start_day) : `${dLabel(o.start_day)} – ${dLabel(o.end_day)}`}</b><span className="meta">Time off{o.reason ? ' · ' + o.reason : ''}</span></div>
            <div className="row"><Status s={o.status} />{o.status === 'pending' && <button className="sm ghost" onClick={() => run(() => api.cancelOff(o.id), 'Request cancelled')}>Cancel</button>}</div>
          </div>)}
          {myReq.slice(0, 10).map(r => { const s = shiftById[r.shift_id]; return <div key={r.id} className="li static">
            <span className="li-ic"><Icon n="swap" s={16} /></span>
            <div className="li-main"><b>{dLabel(s.day)}, {span(s)}</b><span className="meta">{r.kind === 'drop' ? 'Give away' : 'Pick up'}{s.position ? ' · ' + s.position : ''}</span></div>
            <Status s={r.status} />
          </div> })}
        </div> : <Empty icon="inbox" title="No requests yet" />}
      </section>
    </div>
  </>
}
