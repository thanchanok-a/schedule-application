import { useEffect, useState, useCallback } from 'react'
import { sb, configured } from './supabase'
import { api, watch } from './api'
import { comingWeek, ymd, addDays } from './util'
import Login from './Login'
import Manager from './Manager'
import Staff from './Staff'

export function useToast() {
  const [msg, setMsg] = useState('')
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2600); return () => clearTimeout(t) }, [msg])
  return [msg, setMsg]
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [me, setMe] = useState(undefined)
  const [isMgr, setIsMgr] = useState(false)
  const [preview, setPreview] = useState(false)
  const [weekStart, setWeekStart] = useState(comingWeek())
  const [data, setData] = useState({ staff: [], contacts: [], shifts: [], requests: [] })
  const [toast, setToast] = useToast()

  useEffect(() => {
    if (!configured) return
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setMe(undefined); return }
    Promise.all([api.me(), api.isManager()]).then(([id, m]) => { setMe(id); setIsMgr(m) }).catch(() => setMe(null))
  }, [session])

  const load = useCallback(async () => {
    if (!me) return
    // load from 1 week before the shown week to 8 weeks after, so "copy last week" and upcoming lists work
    const from = ymd(addDays(weekStart, -7)), to = ymd(addDays(weekStart, 56))
    try {
      const [staff, shifts, requests, contacts] = await Promise.all([api.staff(), api.shifts(from, to), api.requests(), api.contacts()])
      setData({ staff, shifts, requests, contacts })
    } catch (e) { setToast('Could not load: ' + e.message) }
  }, [me, weekStart])

  useEffect(() => { load() }, [load])
  useEffect(() => { if (!me) return; const stop = watch(() => load()); const f = () => load(); window.addEventListener('focus', f); return () => { stop(); window.removeEventListener('focus', f) } }, [me, load])

  if (!configured) return <Shell><div className="note card"><h2>Almost ready</h2><p>This app isn't connected to its database yet. Follow the steps in README.md to add your Supabase keys.</p></div></Shell>
  if (session === undefined) return <Shell><p className="empty">Loading…</p></Shell>
  if (!session) return <Login />
  if (me === undefined) return <Shell><p className="empty">Loading…</p></Shell>
  if (!me) return <Shell><div className="note card"><h2>You're not on the staff list yet</h2><p>You signed in as <b>{session.user.email}</b>. Ask your manager to add this email in the Staff page, then refresh.</p><button onClick={() => sb.auth.signOut()}>Sign out</button></div></Shell>

  const run = async (fn, done) => { try { await fn(); if (done) setToast(done); load() } catch (e) { setToast(e.message) } }
  const common = { data, me, weekStart, setWeekStart, run, setToast, reload: load }
  const mgr = isMgr && !preview
  return (
    <Shell
      sub={mgr ? 'Manager: build the week, approve pick-ups, send to staff' : 'Your shifts and open shifts you can pick up'}
      right={<>
        {isMgr && <button className="dark" onClick={() => setPreview(!preview)}>{preview ? 'Back to manager view' : 'See what staff see'}</button>}
        <button className="dark" onClick={() => sb.auth.signOut()}>Sign out</button>
      </>}
      toast={toast}>
      {mgr ? <Manager {...common} /> : <Staff {...common} />}
    </Shell>
  )
}

export function Shell({ children, sub, right, toast }) {
  return <>
    <header><div className="wrap">
      <div className="top"><div><h1>Restaurant schedule</h1>{sub && <p className="sub">{sub}</p>}</div><div className="row">{right}</div></div>
    </div></header>
    <main className="wrap">{children}</main>
    <div className={'toast' + (toast ? ' on' : '')} role="status" aria-live="polite">{toast}</div>
  </>
}
