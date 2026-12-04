import { useEffect, useState } from 'react'
import { Button } from '../shared/Button.jsx'
import { useAuthStore } from '../../store/useAuthStore.js'
import { firebaseEnabled, auth } from '../../firebase/config.js'
import { refreshEmailVerified, sendVerificationEmail } from '../../firebase/auth.js'

export function accountError(err) {
  const code = err?.code ?? ''
  if (code.includes('invalid-credential') || code.includes('wrong-password') || err?.name === 'WrongKeyError') {
    return 'That is not your current password.'
  }
  if (code.includes('weak-password')) return 'The new password is too weak (use at least 8 characters).'
  if (code.includes('too-many-requests')) return 'Too many attempts. Try again later.'
  if (code.includes('requires-recent-login')) return 'For safety, sign out, sign back in, and try again.'
  if (code.includes('network')) return 'Could not reach the server. Check your connection.'
  return err?.message ?? 'Something went wrong.'
}

function useSignedInUnlocked() {
  const user = useAuthStore((s) => s.user)
  const unlocked = useAuthStore((s) => Boolean(s.masterKey))
  return { user, unlocked }
}

/** Email verification status. Re-checks by itself whenever you come back to this tab. */
function EmailVerification() {
  const [verified, setVerified] = useState(() => auth?.currentUser?.emailVerified ?? null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (verified) return undefined
    const check = () => refreshEmailVerified().then(setVerified).catch(() => {})
    check()
    const onVisible = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
    }
  }, [verified])

  const send = async () => {
    try {
      setBusy(true)
      await sendVerificationEmail()
      setMessage('Verification email sent. Open the link in it, then come back here. This page updates by itself.')
    } catch (err) {
      setMessage(accountError(err))
    } finally {
      setBusy(false)
    }
  }

  if (verified) return <p className="stats-section-hint">Your email address is verified.</p>
  return (
    <div>
      <p className="stats-section-hint">
        Your email address isn’t verified yet. Verifying proves the address is yours, which helps if you ever need a
        password reset.
      </p>
      <div className="backup-actions">
        <Button variant="primary" onClick={send} disabled={busy}>
          Send verification email
        </Button>
      </div>
      {message && <p className="stats-section-hint" role="status">{message}</p>}
    </div>
  )
}

/** Change the account password (re-wraps the encryption key; no data is re-encrypted). */
function ChangePassword() {
  const changePassword = useAuthStore((s) => s.changePassword)
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const close = () => {
    setOpen(false)
    setCurrent('')
    setNext('')
    setConfirm('')
    setError('')
  }

  const submit = async () => {
    if (!current) return setError('Enter your current password.')
    if (next.length < 8) return setError('The new password must be at least 8 characters.')
    if (next !== confirm) return setError('The new passwords do not match.')
    if (next === current) return setError('Choose a password different from the current one.')
    try {
      setBusy(true)
      setError('')
      await changePassword(current, next)
      close()
      setDone(true)
    } catch (err) {
      setError(accountError(err))
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className="backup-actions">
        <Button variant="subtle" onClick={() => { setOpen(true); setDone(false) }}>
          Change password
        </Button>
        {done && <span className="stats-section-hint" role="status">Password changed. Your data is unaffected.</span>}
      </div>
    )
  }
  return (
    <div className="auth-form">
      <input type="password" placeholder="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus />
      <input type="password" placeholder="New password (8+ characters)" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      <input type="password" placeholder="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      {error && <div className="form-error">{error}</div>}
      <div className="backup-actions">
        <Button variant="primary" loading={busy} onClick={submit} disabled={busy}>
          Change password
        </Button>
        <Button variant="subtle" onClick={close} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

export function AccountSecurityPanel() {
  const { user, unlocked } = useSignedInUnlocked()
  if (!firebaseEnabled || !user) return null
  return (
    <section className="stats-section backup-panel">
      <div className="stats-section-header">
        <h2>Security</h2>
      </div>
      <EmailVerification />
      {unlocked ? (
        <ChangePassword />
      ) : (
        <p className="stats-section-hint">Unlock sync to change your password.</p>
      )}
    </section>
  )
}

/** Permanently deletes the cloud account and its data. This device keeps a local copy. */
export function DeleteAccountPanel() {
  const { user, unlocked } = useSignedInUnlocked()
  const deleteAccount = useAuthStore((s) => s.deleteAccount)
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user) setOpen(false)
  }, [user])

  if (!firebaseEnabled || !user) return null

  const submit = async () => {
    if (typed.trim().toLowerCase() !== 'delete') return setError('Type DELETE to confirm.')
    if (!password) return setError('Enter your password.')
    try {
      setBusy(true)
      setError('')
      await deleteAccount(password)
    } catch (err) {
      setError(accountError(err))
      setBusy(false)
    }
  }

  return (
    <section className="stats-section backup-panel danger-zone">
      <div className="stats-section-header">
        <h2>Delete account</h2>
      </div>
      <p className="stats-section-hint">
        This permanently deletes your account and everything stored in the cloud for it: your synced items, journal,
        categories and keys. It can’t be undone, and we can’t recover it. Your data on <strong>this device</strong> is
        kept. Items that were syncing become local-only. Other devices keep their own copies until you sign out of
        them. Download a backup above first if you want a file copy.
      </p>
      {!open ? (
        <div className="backup-actions">
          <Button variant="danger" onClick={() => setOpen(true)} disabled={!unlocked}>
            Delete my account…
          </Button>
          {!unlocked && <span className="stats-section-hint">Unlock sync first.</span>}
        </div>
      ) : (
        <div className="auth-form">
          <input type="text" placeholder="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
          <input type="password" placeholder="Your account password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          {error && <div className="form-error">{error}</div>}
          <div className="backup-actions">
            <Button variant="danger" loading={busy} onClick={submit} disabled={busy}>
              Permanently delete account
            </Button>
            <Button variant="subtle" onClick={() => { setOpen(false); setError(''); setPassword(''); setTyped('') }} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
