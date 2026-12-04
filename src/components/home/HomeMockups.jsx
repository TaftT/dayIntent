// Illustrations for the home page: small, static "screenshots" of the product
// drawn with plain markup so they stay crisp, follow light/dark mode, and
// never contain anyone's real data. All decorative (aria-hidden).

import { Icon } from '../shared/Icon.jsx'

export function DayMock() {
  const hours = ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM']
  return (
    <div className="mock mock-day" aria-hidden="true">
      <div className="mock-chrome">
        <span />
        <span />
        <span />
        <b>Today</b>
      </div>
      <div className="mock-day-grid">
        {hours.map((h) => (
          <div className="mock-hour" key={h}>
            <em>{h}</em>
          </div>
        ))}
        <div className="mock-block mock-block-indigo" style={{ top: 52, height: 96 }}>
          <strong>Deep work</strong>
          <small>9:00 – 11:00</small>
          <i style={{ width: '62%' }} />
        </div>
        <div className="mock-block mock-block-teal" style={{ top: 154, height: 40 }}>
          <strong>Team standup</strong>
          <small>11:00</small>
        </div>
        <div className="mock-block mock-block-amber" style={{ top: 248, height: 44 }}>
          <strong>Lunch walk</strong>
          <small>12:30</small>
        </div>
        <div className="mock-now" style={{ top: 120 }} />
      </div>
    </div>
  )
}

export function BacklogMock() {
  const rows = [
    { t: 'Renew passport', c: 'indigo', tag: 'Errands' },
    { t: 'Plan weekend trip', c: 'teal', tag: 'Personal' },
    { t: 'Reply to landlord', c: 'amber', tag: 'Home' },
  ]
  return (
    <div className="mock mock-backlog" aria-hidden="true">
      <div className="mock-input">Add a task…</div>
      {rows.map((r, i) => (
        <div className={`mock-card${i === 1 ? ' mock-card-drag' : ''}`} key={r.t}>
          <span className={`mock-dot mock-dot-${r.c}`} />
          <div>
            <strong>{r.t}</strong>
            <small>{r.tag} · 30m</small>
          </div>
          {i === 1 && <span className="mock-chip">Drop on Thu</span>}
        </div>
      ))}
    </div>
  )
}

export function HabitMock() {
  // 5 weeks x 7 days; 0-3 = intensity
  const grid = [
    [3, 3, 2, 3, 3, 0, 2],
    [3, 2, 3, 3, 3, 1, 3],
    [2, 3, 3, 3, 0, 3, 3],
    [3, 3, 3, 2, 3, 3, 3],
    [3, 3, 2, 3, 3, 0, 0],
  ]
  return (
    <div className="mock mock-habit" aria-hidden="true">
      <div className="mock-streak">
        <b>12</b>
        <span>day streak</span>
      </div>
      <div className="mock-heat">
        {grid.flat().map((v, i) => (
          <i key={i} className={`mock-heat-${v}`} />
        ))}
      </div>
      <div className="mock-meter">
        <span>Completion</span>
        <div>
          <i style={{ width: '86%' }} />
        </div>
        <b>86%</b>
      </div>
    </div>
  )
}

export function JournalMock() {
  return (
    <div className="mock mock-journal" aria-hidden="true">
      <div className="mock-journal-head">
        <strong>Thursday</strong>
        <span className="mock-moods">
          <i className="m1" />
          <i className="m2" />
          <i className="m3 on" />
          <i className="m4" />
          <i className="m5" />
        </span>
      </div>
      <p className="mock-line" style={{ width: '92%' }} />
      <p className="mock-line" style={{ width: '78%' }} />
      <p className="mock-line" style={{ width: '86%' }} />
      <p className="mock-line" style={{ width: '48%' }} />
    </div>
  )
}

export function SyncMock() {
  return (
    <div className="mock mock-sync" aria-hidden="true">
      <div className="mock-device mock-device-phone">
        <i />
        <i />
        <i />
      </div>
      <div className="mock-link">
        <span className="mock-link-line" />
        <span className="mock-lock">
          <Icon name="lock" size={22} />
        </span>
        <span className="mock-link-line" />
        <small>Encrypted on your device</small>
      </div>
      <div className="mock-device mock-device-laptop">
        <i />
        <i />
        <i />
      </div>
    </div>
  )
}
