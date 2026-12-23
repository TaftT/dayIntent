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

export function AiMock() {
  const hours = ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM']
  return (
    <div className="mock mock-day mock-ai" aria-hidden="true">
      <div className="mock-chrome">
        <span />
        <span />
        <span />
        <b>Tomorrow · AI proposal</b>
      </div>
      <div className="mock-day-grid">
        {hours.map((h) => (
          <div className="mock-hour" key={h}>
            <em>{h}</em>
          </div>
        ))}
        <div className="mock-block mock-block-teal" style={{ top: 52, height: 40 }}>
          <strong>Team standup</strong>
          <small>9:00</small>
        </div>
        <div className="mock-block mock-block-proposed" style={{ top: 100, height: 92 }}>
          <strong>✨ Write project brief</strong>
          <small>9:30 – 11:30</small>
        </div>
        <div className="mock-block mock-block-proposed" style={{ top: 248, height: 44 }}>
          <strong>✨ Renew passport</strong>
          <small>12:30</small>
        </div>
      </div>
      <div className="mock-ai-bar">
        <span>3 suggestions</span>
        <b className="mock-chip">Apply</b>
      </div>
    </div>
  )
}

export function BacklogMock() {
  const rows = [
    { t: 'Renew passport', c: '#5b6df0', cat: 'Errands', len: '30m' },
    { t: 'Plan weekend trip', c: '#14a38b', cat: 'Personal', len: '1h', drag: true },
    { t: 'Reply to landlord', c: '#f0a020', cat: 'Home', len: '10m' },
  ]
  return (
    <div className="mock mock-backlog" aria-hidden="true">
      <div className="mock-input">Add a task… (type to search)</div>
      {rows.map((r, i) => (
        <div className={`mock-row${r.drag ? ' mock-row-drag' : ''}`} key={r.t}>
          <span className="mock-handle">⋮⋮</span>
          <span className="mock-rank">{i + 1}</span>
          <span className="mock-check" />
          <div className="mock-row-body">
            <strong>{r.t}</strong>
            <small>
              <i className="mock-cat" style={{ background: r.c }} />
              {r.cat} · {r.len}
              {r.when && <em>{r.when}</em>}
            </small>
          </div>
          <span className="mock-row-actions">
            <span><Icon name="today" size={16} /></span>
            <span><Icon name="trash" size={16} /></span>
          </span>
        </div>
      ))}
    </div>
  )
}

export function HabitMock() {
  // 5 weeks x 7 days: 3 = completed, 2 = worked on, 0 = missed (a hatched shade of the habit's colour)
  const grid = [
    [3, 3, 2, 3, 3, 0, 2],
    [3, 2, 3, 3, 3, 2, 3],
    [2, 3, 3, 3, 0, 3, 3],
    [3, 3, 3, 2, 3, 3, 3],
    [3, 3, 2, 3, 3, 0, 3],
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
        <strong>Journal — Thursday, December 4</strong>
        <span>✕</span>
      </div>
      <div className="mock-journal-body">
        <div className="mood-tally">
          {[
            ['Me', 1, 4],
            ['Others', 0, 2],
          ].map(([label, neg, pos]) => (
            <div className="mood-tally-row" key={label}>
              <span className="mood-selector-label">{label}</span>
              <div className="mood-tally-side">
                <span className="mood-tally-button negative">− {neg}</span>
                <span className="mood-tally-undo">undo</span>
              </div>
              <div className="mood-tally-side">
                <span className="mood-tally-button positive">+ {pos}</span>
                <span className="mood-tally-undo">undo</span>
              </div>
              <span className={`mood-tally-score ${pos - neg > 0 ? 'positive' : ''}`}>= {pos - neg > 0 ? `+${pos - neg}` : pos - neg}</span>
            </div>
          ))}
        </div>
        <div className="mock-journal-screen">
          <b>Screen time</b>
          <span><u>1</u> h <u>20</u> m</span>
        </div>
        <div className="mock-editor">
          <div className="mock-editor-bar">
            <b>B</b>
            <i>I</i>
            <u>U</u>
            <span className="mock-swatch" style={{ background: '#d9453f' }} />
            <span className="mock-swatch" style={{ background: '#e8a33d' }} />
            <span className="mock-swatch" style={{ background: '#3aa675' }} />
            <span className="mock-swatch" style={{ background: '#3b6fe0' }} />
            <span className="mock-swatch" style={{ background: '#8a56d6' }} />
          </div>
          <p>
            Good focus block this morning. <strong>Finished the draft</strong> before standup, then a long lunch walk
            that cleared my head.
          </p>
          <p>Tomorrow: send the draft out and book the dentist.</p>
        </div>
      </div>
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
