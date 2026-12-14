import { useState } from 'react'
import { api } from './api'
import { Tabs, WeekBar, Stat } from './parts'
import { DayBox, Status } from './Manager'
import { weekDays, span, hrs, fmtH, today } from './util'

export default function Staff({ data, me, weekStart, setWeekStart, run }) {
  const [tab, setTab] = useState('mine')
  const open = data.shifts.filter(s => !s.staff_id && s.day >= today())
  const mineReq = r => r.staff_id === me
  const tabs = [['mine', 'My shifts'], ['pickup', 'Pick up shifts', open.filter(s => !data.requests.some(r => r.shift_id === s.id && mineReq(r))).length]]
  const w = weekDays(weekStart)
  const wk = data.shifts.filter(s => s.staff_id === me && s.day >= w[0] && s.day <= w[6])
  const byId = Object.fromEntries(data.shifts.map(s => [s.id, s]))
  const myReqs = data.requests.filter(r => mineReq(r) && byId[r.shift_id]).slice(0, 10)
  const Row = ({ s, right }) => <div className="myshift"><DayBox d={s.day} /><div><b>{span(s)}</b> {s.position}{s.note && <div className="meta">{s.note}</div>}</div>{right}</div>
  return <>
    <Tabs tabs={tabs} tab={tab} setTab={setTab} />
    {tab === 'mine' ? <>
      <WeekBar weekStart={weekStart} setWeekStart={setWeekStart} />
      <div className="row stats"><Stat n={wk.length} label="shifts this week" /><Stat n={fmtH(wk.reduce((a, s) => a + hrs(s), 0))} label="hours" /></div>
      <div className="mylist">{wk.length ? wk.map(s => <Row key={s.id} s={s} right={<span className="meta">{fmtH(hrs(s))} hrs</span>} />) : <p className="empty">No shifts for you this week.</p>}</div>
      {myReqs.length > 0 && <section><h2 className="gap">My pick-up requests</h2><div className="mylist">{myReqs.map(r => <Row key={r.id} s={byId[r.shift_id]} right={<Status s={r.status} />} />)}</div></section>}
    </> : <>
      <h2>Open shifts</h2>
      <p className="meta">Tap “Ask to pick up”. Your manager approves it, then it shows in My shifts.</p>
      <div className="mylist">{open.length ? open.map(s => {
        const r = data.requests.find(x => x.shift_id === s.id && mineReq(x))
        return <Row key={s.id} s={s} right={r ? (r.status === 'pending' ? <button onClick={() => run(() => api.cancel(r.id), 'Request cancelled')}>Cancel request</button> : <Status s={r.status} />)
          : <button className="pri" onClick={() => run(() => api.ask(s.id, me), 'Request sent to your manager')}>Ask to pick up</button>} />
      }) : <p className="empty">No open shifts right now. Check back later.</p>}</div>
    </>}
  </>
}
