import { useState } from 'react'
import { sb } from './supabase'
import { Shell } from './App'

export default function Login() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const send = async e => {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: location.origin } })
    setBusy(false)
    if (error) setErr(error.message); else setSent(true)
  }
  const verify = async e => {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setErr('That code did not work. Check it or send a new one.')
  }

  return <Shell sub="Sign in with the email your manager has on file">
    <div className="card login">
      {!sent ? <form onSubmit={send}>
        <h2>Sign in</h2>
        <label>Your email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
        <button className="pri" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in code'}</button>
        <p className="meta">No password needed. We'll email you a code.</p>
      </form> : <form onSubmit={verify}>
        <h2>Check your email</h2>
        <p>We sent a code to <b>{email}</b>. Type it here, or tap the link in the email.</p>
        <label>Code<input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value)} /></label>
        <button className="pri" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
        <button type="button" className="ghost" onClick={() => { setSent(false); setCode('') }}>Use a different email</button>
      </form>}
      {err && <p className="err">{err}</p>}
    </div>
  </Shell>
}
