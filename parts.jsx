import { useEffect, useRef } from 'react'
import { weekDays, short, addDays, comingWeek } from './util'

export function Tabs({ tabs, tab, setTab }) {
  return <nav className="tabs" role="tablist">{tabs.map(([k, l, b]) =>
    <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); try { localStorage.setItem('tab', k) } catch { } }}>{l}{b ? <span className="badge">{b}</span> : null}</button>)}</nav>
}

export function WeekBar({ weekStart, setWeekStart }) {
  const w = weekDays(weekStart)
  return <div className="weekbar">
    <button aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}>‹</button>
    <strong>{short(w[0])} – {short(w[6])}</strong>
    <button aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}>›</button>
    <button className="ghost" onClick={() => setWeekStart(comingWeek())}>Coming week</button>
  </div>
}

export function Modal({ open, onClose, children }) {
  const ref = useRef()
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  return <dialog ref={ref} onClose={onClose} onCancel={onClose}>{open && children}</dialog>
}

export function Stat({ n, label, hot }) {
  return <div><div className="big" style={hot ? { color: 'var(--acc)' } : null}>{n}</div><span className="meta">{label}</span></div>
}

export async function copyText(t, setToast) {
  try { await navigator.clipboard.writeText(t); setToast('Copied. Paste it into LINE, text or email.') }
  catch { setToast('Copy was blocked. Select the text and copy it.') }
}
