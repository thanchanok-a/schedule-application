import { useEffect, useRef, useState } from 'react'
import { weekDays, short, addDays, comingWeek, initials, DAY, parse } from './util'

const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  cal: 'M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  swap: 'M7 7h13l-4-4M17 17H4l4 4',
  inbox: 'M4 13h4l2 3h4l2-3h4M5 5h14l1 8v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6z',
  users: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM21 19v-1a4 4 0 0 0-3-3.9M15.5 4.1a3 3 0 0 1 0 5.8',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6',
  plus: 'M12 5v14M5 12h14',
  copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  print: 'M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M6 14h12v7H6z',
  check: 'M20 6 9 17l-5-5', x: 'M18 6 6 18M6 6l12 12',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2',
  out: 'M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  sun: 'M12 3v2M12 19v2M5 5l1.4 1.4M17.6 17.6 19 19M3 12h2M19 12h2M5 19l1.4-1.4M17.6 6.4 19 5M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  dl: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3',
}
export const Icon = ({ n, s = 18 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>

export function WeekBar({ weekStart, setWeekStart, children }) {
  const w = weekDays(weekStart)
  const isThis = +weekStart === +comingWeek()
  return <div className="weekbar">
    <div className="seg">
      <button className="icon" aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}><Icon n="left" /></button>
      <strong>{short(w[0])} – {short(w[6])}</strong>
      <button className="icon" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}><Icon n="right" /></button>
    </div>
    {!isThis && <button className="ghost sm" onClick={() => setWeekStart(comingWeek())}>This week</button>}
    {children && <div className="row push">{children}</div>}
  </div>
}

export function Modal({ open, onClose, children, wide }) {
  const ref = useRef()
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  return <dialog ref={ref} className={wide ? 'wide' : ''} onClose={onClose} onCancel={onClose} onClick={e => { if (e.target === ref.current) onClose() }}>{open && children}</dialog>
}

export function Stat({ n, label, icon, tone, sub }) {
  return <div className={'stat' + (tone ? ' ' + tone : '')}>
    <div className="stat-top"><span>{label}</span>{icon && <span className="stat-ic"><Icon n={icon} s={16} /></span>}</div>
    <div className="big">{n}</div>
    {sub && <div className="meta">{sub}</div>}
  </div>
}

const HUES = [210, 160, 25, 280, 340, 190, 45, 120, 300, 0]
const hue = id => HUES[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]
export const Avatar = ({ name, id, s = 32 }) => <span className="avatar" style={{ width: s, height: s, fontSize: s * .38, '--h': hue(id || name) }}>{initials(name)}</span>

export const Status = ({ s, mgr }) => <span className={'pill st-' + s}>{s === 'pending' ? (mgr ? 'Needs review' : 'Waiting') : s === 'approved' ? 'Approved' : (mgr ? 'Declined' : 'Not approved')}</span>

export const DayBox = ({ d }) => <div className="daybox"><span>{DAY[parse(d).getDay()]}</span><b>{parse(d).getDate()}</b></div>

export const Empty = ({ icon = 'cal', title, children }) => <div className="emptybox"><span className="emptyic"><Icon n={icon} s={22} /></span><b>{title}</b>{children && <p>{children}</p>}</div>

export const PageHead = ({ title, sub, children }) => <div className="pagehead"><div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div>{children && <div className="row">{children}</div>}</div>

// A button that needs a second tap to confirm, for risky actions.
export function Confirm({ children, confirm = 'Tap again to confirm', onConfirm, className = '' }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t) }, [sure])
  return <button type="button" className={className + (sure ? ' danger' : '')} onClick={() => { if (!sure) return setSure(true); setSure(false); onConfirm() }}>{sure ? confirm : children}</button>
}

export async function copyText(t, setToast) {
  try { await navigator.clipboard.writeText(t); setToast('Copied. Paste it into LINE, text or email.') }
  catch { setToast('Copy was blocked. Select the text and copy it.') }
}
