import { useEffect, useState, useCallback, useRef } from 'react'
import { sb, configured } from './supabase'
import { api, watch, DEFAULT_SETTINGS } from './api'
import { comingWeek, ymd, addDays, today } from './util'
import { Icon, Avatar } from './parts'
import Login from './Login'
import Manager from './Manager'
import Staff from './Staff'

export function useToast() {
  const [msg, setMsg] = useState('')
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3200); return () => clearTimeout(t) }, [msg])
  return [msg, setMsg]
}

// Page lives in the URL hash so the phone's back button works.
function usePage(def) {
  const get = () => location.hash.replace(/^#\/?/, '') || def
  const [page, setPage] = useState(get)
  useEffect(() => { const f = () => setPage(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const go = p => { if (p !== page) location.hash = '/' + p; scrollTo(0, 0) }
  return [page, go]
}

const EMPTY = { staff: [], contacts: [], shifts: [], requests: [], timeOff: [], published: [], jobs: [], settings: DEFAULT_SETTINGS }

export default function App() {
  const [session, setSession] = useState(undefined)
  const [me, setMe] = useState(undefined)
  const [isMgr, setIsMgr] = useState(false)
  const [preview, setPreview] = useState(false)
  const [weekStart, setWeekStart] = useState(comingWeek())
  const [data, setData] = useState(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [toast, setToast] = useToast()
  const [page, go] = usePage('home')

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
    // From 2 weeks back (copy last week, history) to 8 weeks ahead (upcoming lists). Always include today.
    const start = weekStart < new Date() ? weekStart : new Date()
    const from = ymd(addDays(start, -14)), to = ymd(addDays(weekStart > new Date() ? weekStart : new Date(), 63))
    try {
      const [staff, shifts, requests, contacts, settings, published, timeOff, jobs] = await Promise.all([api.staff(), api.shifts(from, to), api.requests(), api.contacts(), api.settings(), api.published(), api.timeOff(), isMgr ? api.jobs() : []])
      setData({ staff, shifts, requests, contacts, settings, published, timeOff, jobs })
      setLoaded(true)
    } catch (e) { setToast('Could not load: ' + e.message) }
  }, [me, weekStart, isMgr])

  // Reload on any change, but batch bursts (e.g. copying a week fires many events).
  const timer = useRef()
  const soon = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(load, 250) }, [load])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!me) return; const stop = watch(soon); addEventListener('focus', soon); return () => { stop(); removeEventListener('focus', soon) } }, [me, soon])

  useEffect(() => { document.title = (data.settings.name ? data.settings.name + ' · ' : '') + 'Schedule' }, [data.settings.name])

  if (!configured) return <Center><div className="card narrow"><h2>Almost ready</h2><p>This app isn't connected to its database yet. In Vercel, open your project, go to <b>Settings → Environment Variables</b>, and add <b>VITE_SUPABASE_URL</b> and <b>VITE_SUPABASE_ANON_KEY</b>. Then go to <b>Deployments</b> and press <b>Redeploy</b>.</p></div></Center>
  if (session === undefined || (session && me === undefined)) return <Center><div className="spinner" aria-label="Loading" /></Center>
  if (!session) return <Login />
  if (!me) return <Center><div className="card narrow"><h2>You're not on the team list yet</h2><p>You signed in as <b>{session.user.email}</b>. Ask your manager to add this email on the Team page, then refresh.</p><button onClick={() => sb.auth.signOut()}>Sign out</button></div></Center>

  const run = async (fn, done) => { try { await fn(); if (done) setToast(done); await load(); return true } catch (e) { setToast(e.message); return false } }
  const mgr = isMgr && !preview
  const myName = data.staff.find(s => s.id === me)?.name || session.user.email

  const openCount = data.shifts.filter(s => !s.staff_id && s.day >= today()).length
  const shiftIds = new Set(data.shifts.map(s => s.id))
  const pendingCount = data.requests.filter(r => r.status === 'pending' && shiftIds.has(r.shift_id)).length + data.timeOff.filter(o => o.status === 'pending').length
  const nav = mgr
    ? [['home', 'Dashboard', 'home'], ['schedule', 'Schedule', 'cal'], ['requests', 'Requests', 'inbox', pendingCount], ['team', 'Team', 'users'], ['send', 'Send', 'send'], ['settings', 'Settings', 'gear']]
    : [['home', 'Home', 'home'], ['schedule', 'My shifts', 'cal'], ['open', 'Open shifts', 'swap', data.shifts.filter(s => !s.staff_id && s.day >= today() && !data.requests.some(r => r.shift_id === s.id && r.staff_id === me && r.status === 'pending')).length], ['requests', 'Time off', 'sun']]
  const cur = nav.some(n => n[0] === page) ? page : 'home'
  const common = { data, me, myName, weekStart, setWeekStart, run, setToast, reload: load, go, loaded, openCount }

  return <div className="app">
    <aside className="side">
      <div className="brand"><span className="logo"><Icon n="cal" s={18} /></span><div><b>{data.settings.name}</b><small>Staff schedule</small></div></div>
      <nav className="sidenav">{nav.map(([k, l, i, b]) => <a key={k} href={'#/' + k} aria-current={cur === k ? 'page' : undefined}><Icon n={i} /><span>{l}</span>{b ? <span className="badge">{b}</span> : null}</a>)}</nav>
      <div className="me">
        <Avatar name={myName} id={me} />
        <div className="me-t"><b>{myName}</b><small>{isMgr ? (preview ? 'Viewing as staff' : 'Manager') : 'Team member'}</small></div>
      </div>
      {isMgr && <button className="sidebtn" onClick={() => { setPreview(!preview); go('home') }}><Icon n="eye" />{preview ? 'Back to manager view' : 'View as staff'}</button>}
      <button className="sidebtn" onClick={() => sb.auth.signOut()}><Icon n="out" />Sign out</button>
    </aside>

    <header className="mtop">
      <div className="brand"><span className="logo"><Icon n="cal" s={16} /></span><b>{data.settings.name}</b></div>
      <div className="row">
        {mgr && <a className="btn icon" href="#/settings" aria-label="Settings"><Icon n="gear" /></a>}
        {isMgr && <button className="icon" aria-label={preview ? 'Back to manager view' : 'View as staff'} onClick={() => { setPreview(!preview); go('home') }}><Icon n="eye" /></button>}
        <button className="icon" aria-label="Sign out" onClick={() => sb.auth.signOut()}><Icon n="out" /></button>
      </div>
    </header>

    <main className="content">
      {preview && <div className="banner">You're seeing the app the way your staff see it. <button className="link" onClick={() => setPreview(false)}>Back to manager view</button></div>}
      {mgr ? <Manager {...common} page={cur} /> : <Staff {...common} page={cur} />}
    </main>

    <nav className="bottom">{nav.filter(n => n[0] !== 'settings').map(([k, l, i, b]) => <a key={k} href={'#/' + k} aria-current={cur === k ? 'page' : undefined}><span className="bi"><Icon n={i} s={22} />{b ? <span className="dot">{b}</span> : null}</span><span>{l}</span></a>)}</nav>
    <div className={'toast' + (toast ? ' on' : '')} role="status" aria-live="polite">{toast}</div>
  </div>
}

export const Center = ({ children }) => <div className="center">{children}</div>
