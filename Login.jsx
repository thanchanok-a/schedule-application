import { useState } from 'react'
import { sb } from './supabase'
import { Icon } from './parts'

export default function Login() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const send = async e => {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: location.origin, shouldCreateUser: true } })
    setBusy(false)
    if (error) setErr(/rate/i.test(error.message) ? 'Too many sign-in emails were sent. Wait a minute and try again.' : error.message); else setSent(true)
  }
  const verify = async e => {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setErr('That code didn’t work. Check it, or send a new one.')
  }

  return <div className="login">
    <section className="login-art">
      <div className="brand light"><span className="logo"><Icon n="cal" s={18} /></span><b>Staff schedule</b></div>
      <div>
        <h1>Your shifts, one tap away.</h1>
        <ul className="ticks">
          <li><Icon n="check" s={16} />See your weekly schedule the moment it’s published</li>
          <li><Icon n="check" s={16} />Pick up open shifts or give away one you can’t make</li>
          <li><Icon n="check" s={16} />Request time off and add shifts to your calendar</li>
        </ul>
      </div>
      <small>Works on any phone or computer. Add it to your home screen to use it like an app.</small>
    </section>
    <section className="login-form">
      <div className="card narrow">
        {!sent ? <form onSubmit={send}>
          <h2>Sign in</h2>
          <p className="meta">Use the email your manager has on file. No password needed.</p>
          <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" /></label>
          <button className="pri block" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in code'}</button>
        </form> : <form onSubmit={verify}>
          <h2>Check your email</h2>
          <p className="meta">We sent a code to <b>{email}</b>. Type it below, or tap the link in the email.</p>
          <label>Sign-in code<input className="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value.replace(/\s/g, ''))} placeholder="123456" /></label>
          <button className="pri block" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
          <div className="row between"><button type="button" className="ghost sm" onClick={() => { setSent(false); setCode('') }}>Use a different email</button><button type="button" className="ghost sm" disabled={busy} onClick={send}>Send a new code</button></div>
        </form>}
        {err && <p className="err">{err}</p>}
      </div>
    </section>
  </div>
}
