import { useState } from 'react'
import { Button } from '../shared/Button.jsx'
import { useAuthStore } from '../../store/useAuthStore.js'
import { useEntityStore } from '../../store/useEntityStore.js'

/** Wipes this device's data. Cloud data is untouched and comes back down when sync is unlocked. */
export function ClearDevicePanel() {
  const user = useAuthStore((s) => s.user)
  const unlocked = useAuthStore((s) => Boolean(s.masterKey))
  const clearDeviceData = useAuthStore((s) => s.clearDeviceData)
  const localOnly = useEntityStore((s) => s.items.filter((i) => !i.syncEnabled && !i.archived).length)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')

  const restores = user && unlocked
  const submit = async () => {
    if (typed.trim().toLowerCase() !== 'clear') return setError('Type CLEAR to confirm.')
    try {
      setBusy(true)
      setError('')
      await clearDeviceData()
      setDone(restores ? 'Device cleared. Your synced data has been downloaded again.' : 'Device cleared.')
      setOpen(false)
      setTyped('')
    } catch (err) {
      setError(err?.message ?? 'Could not clear this device.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="stats-section backup-panel danger-zone">
      <div className="stats-section-header">
        <h2>Clear this device</h2>
      </div>
      <p className="stats-section-hint">
        Removes everything DayIntent has stored on <strong>this device</strong>: items, journal, categories and
        history.{' '}
        {user
          ? restores
            ? 'Nothing is deleted from the cloud, and your synced data is downloaded again right after.'
            : 'Nothing is deleted from the cloud. Your synced data comes back once you unlock sync or sign in again.'
          : 'You aren’t signed in, so there’s no cloud copy and nothing can be brought back.'}{' '}
        {(!user || localOnly > 0) && (
          <strong>
            {user ? `${localOnly} local-only item${localOnly === 1 ? '' : 's'} won’t come back.` : 'Download a backup first.'}
          </strong>
        )}
      </p>
      {done && <p className="stats-section-hint" role="status">{done}</p>}
      {!open ? (
        <div className="backup-actions">
          <Button variant="danger" onClick={() => { setOpen(true); setDone('') }}>
            Clear this device…
          </Button>
        </div>
      ) : (
        <div className="auth-form">
          <input type="text" placeholder="Type CLEAR to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} autoComplete="off" autoFocus />
          {error && <div className="form-error">{error}</div>}
          <div className="backup-actions">
            <Button variant="danger" loading={busy} onClick={submit} disabled={busy}>
              Clear this device
            </Button>
            <Button variant="subtle" onClick={() => { setOpen(false); setError(''); setTyped('') }} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
