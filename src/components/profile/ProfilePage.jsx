import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBar } from '../layout/TopBar.jsx'
import { Icon } from '../shared/Icon.jsx'
import { BackupPanel } from '../backup/BackupPanel.jsx'
import { ClearDevicePanel } from '../backup/ClearDevicePanel.jsx'
import { RecoveryKeyPanel } from '../auth/RecoveryKeyPanel.jsx'
import { AccountSecurityPanel, DeleteAccountPanel } from '../auth/AccountSecurityPanel.jsx'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { useAppStore } from '../../store/useAppStore.js'
import { auth, firebaseEnabled } from '../../firebase/config.js'
import { getSavedTheme, setTheme } from '../../utils/theme.js'

const fmtDate = (value) => {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

function fmtBytes(n) {
  if (n == null) return '—'
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function Tile({ value, label }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile-value">{value}</span>
      <span className="stat-tile-label">{label}</span>
    </div>
  )
}

function Row({ label, children }) {
  return (
    <div className="profile-row">
      <span className="profile-row-label">{label}</span>
      <span className="profile-row-value">{children}</span>
    </div>
  )
}

const THEME_CHOICES = [
  { id: null, label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

export function ProfilePage() {
  const user = useAuthStore((s) => s.user)
  const needsUnlock = useAuthStore((s) => s.needsUnlock)
  const ownerMismatch = useAuthStore((s) => s.ownerMismatch)
  const syncing = useAuthStore((s) => s.syncing)
  const resync = useAuthStore((s) => s.resync)
  const signOut = useAuthStore((s) => s.signOut)
  const openModal = useAppStore((s) => s.openModal)

  const items = useEntityStore((s) => s.items)
  const allInstances = useEntityStore((s) => s.allInstances)
  const allJournals = useEntityStore((s) => s.allJournals)
  const categories = useEntityStore((s) => s.categories)
  const groups = useEntityStore((s) => s.groups)
  const refreshAllInstances = useEntityStore((s) => s.refreshAllInstances)
  const refreshAllJournals = useEntityStore((s) => s.refreshAllJournals)

  const [themeChoice, setThemeChoice] = useState(getSavedTheme)
  const [storage, setStorage] = useState({ usage: null, persisted: null })

  useEffect(() => {
    refreshAllInstances()
    refreshAllJournals()
    navigator.storage?.estimate?.().then((e) => setStorage((s) => ({ ...s, usage: e.usage ?? null }))).catch(() => {})
    navigator.storage?.persisted?.().then((p) => setStorage((s) => ({ ...s, persisted: p }))).catch(() => {})
  }, [refreshAllInstances, refreshAllJournals])

  const meta = firebaseEnabled && user ? auth?.currentUser?.metadata : null
  const syncedItems = items.filter((i) => i.syncEnabled).length
  const habits = items.filter((i) => i.isHabit && i.recurrence).length
  const journalDays = allJournals.filter(Boolean).length
  const earliest = items.map((i) => i.createdAt).filter(Boolean).sort()[0]

  let status = { label: 'Not signed in', tone: 'muted' }
  if (user && needsUnlock) status = { label: 'Locked', tone: 'danger' }
  else if (user && ownerMismatch) status = { label: 'Cloud only', tone: 'warn' }
  else if (user && syncing) status = { label: 'Syncing…', tone: 'primary' }
  else if (user) status = { label: 'Synced', tone: 'primary' }

  const pickTheme = (id) => {
    setTheme(id)
    setThemeChoice(id)
  }

  return (
    <div className="stats-page">
      <TopBar />
      <div className="stats-page-content profile-page">
        <h1>Profile</h1>

        {/* Who you are */}
        <section className="stats-section profile-hero">
          <span className="profile-avatar" aria-hidden="true">
            {user ? (user.email ?? '?').charAt(0).toUpperCase() : <Icon name="user" size={28} />}
          </span>
          <div className="profile-hero-text">
            <h2>{user ? user.email : 'Local profile'}</h2>
            <span className={`profile-chip profile-chip-${status.tone}`}>{status.label}</span>
            {!user && firebaseEnabled && (
              <p className="stats-section-hint">
                Everything is saved on this device. Sign in to sync items you choose across your devices, end-to-end
                encrypted.
              </p>
            )}
            {user && !needsUnlock && !ownerMismatch && (
              <p className="stats-section-hint">
                Resync now re-checks everything against the cloud: it uploads changes made here and downloads changes
                from your other devices. Sync already runs automatically, so use it when something you changed on
                another device hasn’t shown up here.
              </p>
            )}
            {!firebaseEnabled && (
              <p className="stats-section-hint">Cloud sync isn’t set up in this copy of the app. Everything stays on this device.</p>
            )}
          </div>
          {firebaseEnabled && (
            <div className="profile-hero-actions">
              {!user && (
                <button className="btn btn-primary" onClick={() => openModal('auth')}>
                  Sign in
                </button>
              )}
              {user && needsUnlock && (
                <button className="btn btn-primary" onClick={() => openModal('unlock')}>
                  Unlock sync
                </button>
              )}
              {user && !needsUnlock && ownerMismatch && (
                <button className="btn btn-primary" onClick={() => openModal('syncMismatch')}>
                  Review this device
                </button>
              )}
              {user && !needsUnlock && !ownerMismatch && (
                <button className="btn btn-subtle" onClick={resync} disabled={syncing} title="Re-check everything against the cloud: upload local changes and download changes from other devices">
                  Resync now
                </button>
              )}
              {user && (
                <button className="btn btn-subtle" onClick={signOut}>
                  Sign out
                </button>
              )}
            </div>
          )}
        </section>

        {/* Account details */}
        {user && (
          <section className="stats-section">
            <div className="stats-section-header">
              <h2>Account</h2>
            </div>
            <div className="profile-rows">
              <Row label="Email">{user.email}</Row>
              <Row label="Member since">{fmtDate(meta?.creationTime)}</Row>
              <Row label="Last sign-in">{fmtDate(meta?.lastSignInTime)}</Row>
              <Row label="Sync">
                {status.label} · {syncedItems} of {items.length} items sync
              </Row>
            </div>
          </section>
        )}

        <AccountSecurityPanel />

        {/* Your data */}
        <section className="stats-section">
          <div className="stats-section-header">
            <h2>Your data</h2>
          </div>
          <div className="stat-tile-row">
            <Tile value={items.length} label="Items" />
            <Tile value={habits} label="Habits tracked" />
            <Tile value={allInstances.length} label="Scheduled events" />
            <Tile value={journalDays} label="Journal days" />
            <Tile value={categories.length} label="Categories" />
            <Tile value={groups.length} label="Groups" />
          </div>
          <div className="profile-rows">
            <Row label="Using DayIntent since">{fmtDate(earliest)}</Row>
            <Row label="Stored on this device">{fmtBytes(storage.usage)}</Row>
            <Row label="Protected from clean-up">
              {storage.persisted == null ? 'Unknown' : storage.persisted ? 'Yes' : 'No — keep a backup'}
            </Row>
          </div>
          <p className="stats-section-hint">
            Data on this device is stored in your browser as-is, not encrypted. Only what you sync is encrypted, before
            it leaves the device, so the cloud copy is unreadable without your password. A device lock screen and disk
            encryption are what protect the copy here.
          </p>
        </section>

        {/* Appearance */}
        <section className="stats-section">
          <div className="stats-section-header">
            <h2>Appearance</h2>
          </div>
          <div className="stats-tabs profile-theme" role="radiogroup" aria-label="Theme">
            {THEME_CHOICES.map((c) => (
              <button
                key={c.label}
                type="button"
                role="radio"
                aria-checked={themeChoice === c.id}
                className={`stats-tab${themeChoice === c.id ? ' active' : ''}`}
                onClick={() => pickTheme(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </section>

        {/* Backup and recovery (moved here from Stats) */}
        <BackupPanel />
        <RecoveryKeyPanel />
        <ClearDevicePanel />
        <DeleteAccountPanel />

        <p className="legal-nav">
          <Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of use</Link>
        </p>
      </div>
    </div>
  )
}
