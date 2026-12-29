import { useAppStore } from '../../store/useAppStore.js'
import { useAuthStore } from '../../store/useAuthStore.js'
import { firebaseEnabled } from '../../firebase/config.js'
import { DayNavControls, ViewToggle } from '../dayview/DayNavControls.jsx'
import { Icon } from '../shared/Icon.jsx'
import { useLocation } from 'react-router-dom'
import { usePane, usePaneNavigate } from '../../hooks/usePane.jsx'
import { useIsWide } from '../../hooks/useIsWide.js'
import { useJournal } from '../../hooks/useJournal.js'
import { isRichTextEmpty } from '../../utils/richText.js'
import { hasTally } from '../../utils/moodTally.js'
import { useTheme } from '../../hooks/useTheme.js'
import { TopBarMenu } from './TopBarMenu.jsx'

export function TopBar({ date, mode = 'day', title }) {
  const openModal = useAppStore((s) => s.openModal)
  const splitOpen = useAppStore((s) => s.splitOpen)
  const openSplit = useAppStore((s) => s.openSplit)
  const closeSplit = useAppStore((s) => s.closeSplit)
  const { pathname } = useLocation()
  const isSecondaryPane = usePane()?.id === 'secondary'
  const wide = useIsWide()
  const toggleJournal = useAppStore((s) => s.toggleJournal)
  const journalOpen = useAppStore((s) => s.journalOpen)
  const { theme, toggle: toggleTheme } = useTheme()
  const paneNavigate = usePaneNavigate()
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

  const hasProfile = firebaseEnabled && authReady
  // Something the user should notice shows as a dot on the profile button.
  const attention = user && needsUnlock ? 'locked' : user && ownerMismatch ? 'warn' : null
  const themeItem = (close) => (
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
  )

  return (
    <header className={title ? 'top-bar top-bar-titled' : 'top-bar'}>
      <div className="top-bar-left">
        {title && <h1 className="top-bar-title">{title}</h1>}
        {date && <DayNavControls date={date} mode={mode} />}
      </div>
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
              {date && mode !== 'year' && (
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
              {!hasProfile && themeItem(close)}
            </>
          )}
        </TopBarMenu>

        {hasProfile && (
          <div className="account-controls">
            <TopBarMenu
              label="Profile"
              title={user ? (syncing ? 'Syncing…' : user.email) : 'Profile'}
              triggerClassName={`account-avatar${attention ? ` account-avatar-${attention}` : ''}`}
              trigger={
                user && syncing ? (
                  <span className="btn-spinner" aria-label="Syncing" />
                ) : user ? (
                  (user.email ?? '?').charAt(0).toUpperCase()
                ) : (
                  <Icon name="user" size={17} />
                )
              }
            >
              {(close) => (
                <>
                  {user && (
                    <div className="topbar-menu-header">
                      <span className="topbar-menu-email">{user.email}</span>
                      <span className="topbar-menu-status">
                        <Icon name="cloud" size={13} />{' '}
                        {needsUnlock ? 'Locked' : syncing ? 'Syncing…' : ownerMismatch ? 'Cloud only' : 'Synced'}
                      </span>
                    </div>
                  )}
                  {!user && (
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-menu-item"
                      onClick={() => {
                        close()
                        openModal('auth')
                      }}
                    >
                      <Icon name="user" size={18} />
                      Sign in
                    </button>
                  )}
                  {user && needsUnlock && (
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-menu-item topbar-menu-item-danger"
                      onClick={() => {
                        close()
                        openModal('unlock')
                      }}
                    >
                      <Icon name="lock" size={18} />
                      Unlock sync
                    </button>
                  )}
                  {user && !needsUnlock && ownerMismatch && (
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-menu-item topbar-menu-item-warn"
                      title="Showing this account's cloud data. This device also has local data that isn't synced here."
                      onClick={() => {
                        close()
                        openModal('syncMismatch')
                      }}
                    >
                      <Icon name="alert" size={18} />
                      This device has unsynced data
                    </button>
                  )}
                  {user && !needsUnlock && !ownerMismatch && (
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-menu-item"
                      disabled={syncing}
                      title="Re-check everything against the cloud: upload local changes and download changes from other devices"
                      onClick={() => {
                        close()
                        resync()
                      }}
                    >
                      <Icon name="cloud" size={18} />
                      Resync now
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="topbar-menu-item"
                    onClick={() => {
                      close()
                      paneNavigate('/profile')
                    }}
                  >
                    <Icon name="user" size={18} />
                    Profile
                  </button>
                  {themeItem(close)}
                  {user && (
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
                  )}
                </>
              )}
            </TopBarMenu>
          </div>
        )}
      </div>
      {/* The phone tab row steps aside while the journal is open on the day view. */}
      {date && !(journalOpen && mode === 'day') && <ViewToggle date={date} mode={mode} className="view-toggle-row" />}
    </header>
  )
}
