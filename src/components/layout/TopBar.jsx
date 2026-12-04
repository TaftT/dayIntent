import { useAppStore } from '../../store/useAppStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { firebaseEnabled } from '../../firebase/config.js'
import { DayNavControls } from '../dayview/DayNavControls.jsx'
import { Icon } from '../shared/Icon.jsx'
import { useLocation } from 'react-router-dom'
import { usePane } from '../../hooks/usePane.jsx'
import { useIsWide } from '../../hooks/useIsWide.js'
import { useJournal } from '../../hooks/useJournal.js'
import { isRichTextEmpty } from '../../utils/richText.js'
import { hasTally } from '../../utils/moodTally.js'
import { useTheme } from '../../hooks/useTheme.js'
import { TopBarMenu } from './TopBarMenu.jsx'

export function TopBar({ date, mode = 'day' }) {
  const openModal = useAppStore((s) => s.openModal)
  const splitOpen = useAppStore((s) => s.splitOpen)
  const openSplit = useAppStore((s) => s.openSplit)
  const closeSplit = useAppStore((s) => s.closeSplit)
  const { pathname } = useLocation()
  const isSecondaryPane = usePane()?.id === 'secondary'
  const wide = useIsWide()
  const toggleJournal = useAppStore((s) => s.toggleJournal)
  const { theme, toggle: toggleTheme } = useTheme()
  const authReady = useAuthStore((s) => s.ready)
  const user = useAuthStore((s) => s.user)
  const needsUnlock = useAuthStore((s) => s.needsUnlock)
  const syncing = useAuthStore((s) => s.syncing)
  const ownerMismatch = useAuthStore((s) => s.ownerMismatch)
  const resync = useAuthStore((s) => s.resync)
  const signOut = useAuthStore((s) => s.signOut)
  // Loading the journal here (not just when the panel is open) lets the
  // button itself reflect whether this day already has an entry. Only
  // fetched when there's an actual day (Backlog/Stats render TopBar with no
  // date and no journal button).
  const { journal } = useJournal(date ?? null)
  const hasJournalEntry = Boolean(
    journal &&
      (!isRichTextEmpty(journal.content) ||
        hasTally(journal) ||
        journal.mood ||
        journal.spouseMood ||
        journal.screenTimeMinutes != null)
  )

  return (
    <header className="top-bar">
      <div className="top-bar-left">{date && <DayNavControls date={date} mode={mode} />}</div>
      <div className="top-bar-right">
        {date && mode === 'day' && (
          <button
            className={hasJournalEntry ? 'icon-button icon-button-journal-has-entry' : 'icon-button'}
            onClick={toggleJournal}
            aria-label={hasJournalEntry ? 'Journal (entry saved for this day)' : 'Journal'}
            title="Journal"
          >
            <Icon name="journal" />
          </button>
        )}
        <button className="icon-button" onClick={() => openModal('search')} aria-label="Search" title="Search">
          <Icon name="search" />
        </button>

        <TopBarMenu label="More" trigger={<Icon name="more" />}>
          {(close) => (
            <>
              {wide && !isSecondaryPane && (
                <button
                  type="button"
                  role="menuitem"
                  className="topbar-menu-item"
                  aria-pressed={splitOpen}
                  onClick={() => {
                    close()
                    if (splitOpen) closeSplit()
                    else openSplit(pathname.replace(/^\/week\//, '/day/'))
                  }}
                >
                  <Icon name="split" size={18} />
                  {splitOpen ? 'Close split view' : 'Split view'}
                </button>
              )}
              {date && (
                <button
                  type="button"
                  role="menuitem"
                  className="topbar-menu-item"
                  onClick={() => {
                    close()
                    openModal('weather')
                  }}
                >
                  <Icon name="weather" size={18} />
                  Weather forecast
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="topbar-menu-item"
                onClick={() => {
                  close()
                  openModal('categoryManager')
                }}
              >
                <Icon name="categories" size={18} />
                Categories &amp; groups
              </button>
              <button
                type="button"
                role="menuitem"
                className="topbar-menu-item"
                onClick={() => {
                  close()
                  toggleTheme()
                }}
              >
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
            </>
          )}
        </TopBarMenu>

        {firebaseEnabled && authReady && (
          <div className="account-controls">
            {!user && (
              <button className="account-chip" onClick={() => openModal('auth')}>
                Sign in
              </button>
            )}
            {user && needsUnlock && (
              <button className="account-chip account-locked" onClick={() => openModal('unlock')} aria-label="Unlock cloud sync">
                <Icon name="lock" size={14} /> Unlock sync
              </button>
            )}
            {user && !needsUnlock && ownerMismatch && (
              <button
                className="account-chip account-warn"
                onClick={() => openModal('syncMismatch')}
                aria-label="This device also has local data that isn't synced to this account"
                title="Showing this account's cloud data. This device also has local data that isn't synced here."
              >
                <Icon name="alert" size={14} /> Cloud only
              </button>
            )}
            {user && !needsUnlock && !ownerMismatch && (
              <TopBarMenu
                label="Account"
                title={syncing ? 'Syncing…' : user.email}
                triggerClassName="account-avatar"
                trigger={
                  syncing ? (
                    <span className="btn-spinner" aria-label="Syncing" />
                  ) : (
                    (user.email ?? '?').charAt(0).toUpperCase()
                  )
                }
              >
                {(close) => (
                  <>
                    <div className="topbar-menu-header">
                      <span className="topbar-menu-email">{user.email}</span>
                      <span className="topbar-menu-status">
                        <Icon name="cloud" size={13} /> {syncing ? 'Syncing…' : 'Synced'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-menu-item"
                      disabled={syncing}
                      title="Force a full resync — use this if a change on another device hasn't shown up here"
                      onClick={() => {
                        close()
                        resync()
                      }}
                    >
                      Resync now
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-menu-item"
                      onClick={() => {
                        close()
                        signOut()
                      }}
                    >
                      Sign out
                    </button>
                  </>
                )}
              </TopBarMenu>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
