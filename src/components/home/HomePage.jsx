import { useNavigate } from 'react-router-dom'
import { TopBar } from '../layout/TopBar.jsx'
import { Icon } from '../shared/Icon.jsx'
import { AiMock, DayMock, BacklogMock, HabitMock, JournalMock, SyncMock } from './HomeMockups.jsx'
import { useEntityStore } from '../../store/useEntityStore.js'
import { useInstancesForDate } from '../../hooks/useInstancesForDate.js'
import { SiteFooter } from '../layout/SiteFooter.jsx'
import { todayStr } from '../../utils/dateUtils.js'

const SECTIONS = [
  {
    id: 'day',
    icon: 'day',
    eyebrow: 'Day view',
    title: 'See your whole day at a glance',
    body: "A visual timeline instead of a flat to-do list. Drag blocks to reschedule, use the hourly weather to help you plan activities, track progress as you go, and view a history of what you've completed.",
    points: ['Drag and drop to reschedule', 'Per-day progress, never lost', 'Weather beside each hour'],
    mock: <DayMock />,
  },
  {
    id: 'backlog',
    icon: 'backlog',
    eyebrow: 'Backlog',
    title: 'Capture now, schedule when you’re ready',
    body: 'Keep unscheduled tasks in a holding area and add them to a day whenever it makes sense. Nothing has to be scheduled the moment you think of it.',
    points: ['Quick add in one line', 'Group related tasks', 'Unfinished work returns here, never vanishes'],
    mock: <BacklogMock />,
    flip: true,
  },
  {
    id: 'habits',
    icon: 'repeat',
    eyebrow: 'Habits & recurring tasks',
    title: 'Build routines that stick',
    body: 'Set up daily, weekly or monthly routines once. Every occurrence is tracked on its own, and the Stats page shows your streaks and completion rate.',
    points: ['Current and longest streaks', 'Skip breaks like holidays', 'Completion rate over time'],
    mock: <HabitMock />,
  },
  {
    id: 'journal',
    icon: 'journal',
    eyebrow: 'Journal & categories',
    title: 'Reflect right alongside your schedule',
    body: 'Log your mood and notes for each day, and color-code everything by category so your week is easy to scan.',
    points: ['Daily mood and notes', 'Color-coded categories', 'Print a month as a PDF'],
    mock: <JournalMock />,
    flip: true,
  },
  {
    id: 'ai',
    icon: 'sparkle',
    eyebrow: 'AI planner (optional)',
    title: 'Let AI suggest a plan. You decide.',
    body: 'Sign in and tap ✨ AI, then say what you want in your own words, or start from a suggestion like “Plan tomorrow”. The AI can add tasks, put your backlog in a sensible order and schedule things across your week. You get a preview first, and nothing changes until you tap Apply. You can undo it afterward.',
    points: [
      'Ask in plain words: add, order, schedule and re-time',
      'Remembers your goals and weighs due dates and notes',
      'Mark any task “Keep private from AI”',
    ],
    mock: <AiMock />,
  },
]

const HIGHLIGHTS = [
  { icon: 'lock', title: 'Private by design', body: 'Everything is stored on your device first, and cloud sync is optional. On your device it isn’t encrypted, so your device’s own lock screen and disk encryption protect it.' },
  { icon: 'cloud', title: 'Encrypted in the cloud', body: 'Opt in per item. What you sync is encrypted on your device before it leaves, with a key derived from your password, so the cloud only ever holds the encrypted copy.' },
  { icon: 'sparkle', title: 'AI only when you ask', body: 'The AI planner is optional and runs only when you tap it. The tasks it needs are sent to Google’s Gemini unencrypted for that request, so it is the one feature outside end-to-end encryption. Task and calendar notes are included; your journal and checklists never are. Mark any task “Keep private from AI” to keep it out entirely.' },
  { icon: 'today', title: 'Works offline', body: 'Plan on a plane, in a tunnel, anywhere. Install it like an app on your phone or computer.' },
]

export function HomePage() {
  const navigate = useNavigate()
  const today = todayStr()
  const items = useEntityStore((s) => s.items)
  const todayInstances = useInstancesForDate(today)
  const backlogCount = items.filter((i) => i.isUnscheduled).length

  return (
    <div className="lp">
      <TopBar />
      <div className="lp-scroll">
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <span className="lp-badge">
              <img src="/icons/favicon.svg" alt="" width="18" height="18" /> DayIntent
            </span>
            <h1>
              Plan your day with <span className="lp-accent">intent.</span>
            </h1>
            <p className="lp-lead">
              A day-by-day planner that keeps your schedule, your backlog and your habits in one place — time-blocked
              like a calendar, flexible like a to-do list.
            </p>
            <div className="lp-cta">
              <button className="btn btn-primary lp-btn" onClick={() => navigate(`/day/${today}`)}>
                Open today
              </button>
              <button className="btn btn-subtle lp-btn" onClick={() => navigate('/backlog')}>
                View backlog
              </button>
            </div>
            <ul className="lp-trust">
              <li>
                <Icon name="lock" size={15} /> Private by default
              </li>
              <li>
                <Icon name="today" size={15} /> Works offline
              </li>
              <li>
                <Icon name="cloud" size={15} /> Optional encrypted sync
              </li>
            </ul>
          </div>
          <div className="lp-hero-art">
            <DayMock />
            <div className="lp-hero-float">
              <BacklogMock />
            </div>
          </div>
        </section>

        {/* Feature sections */}
        {SECTIONS.map((s) => (
          <section className={`lp-section${s.flip ? ' lp-flip' : ''}`} key={s.id}>
            <div className="lp-section-copy">
              <span className="lp-eyebrow">
                <Icon name={s.icon} size={16} /> {s.eyebrow}
              </span>
              <h2>{s.title}</h2>
              <p>{s.body}</p>
              <ul className="lp-points">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
            <div className="lp-section-art">{s.mock}</div>
          </section>
        ))}

        {/* Privacy */}
        <section className="lp-privacy">
          <div className="lp-privacy-head">
            <h2>Your plans stay yours</h2>
            <p>Local-first, so it’s fast and private. Sync only when you want it, and only what you choose. Your data is encrypted in the cloud, not on your device.</p>
          </div>
          <div className="lp-privacy-art">
            <SyncMock />
          </div>
          <div className="lp-highlights">
            {HIGHLIGHTS.map((h) => (
              <div className="lp-highlight" key={h.title}>
                <span className="lp-highlight-icon">
                  <Icon name={h.icon} size={20} />
                </span>
                <h3>{h.title}</h3>
                <p>{h.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Jump in */}
        <section className="lp-start">
          <h2>Ready when you are</h2>
          <div className="lp-cards">
            <button className="lp-card" onClick={() => navigate(`/day/${today}`)}>
              <Icon name="day" size={22} />
              <span className="lp-card-title">Today</span>
              <span className="lp-card-count">{todayInstances.length} scheduled</span>
            </button>
            <button className="lp-card" onClick={() => navigate('/backlog')}>
              <Icon name="backlog" size={22} />
              <span className="lp-card-title">Backlog</span>
              <span className="lp-card-count">{backlogCount} unscheduled</span>
            </button>
            <button className="lp-card" onClick={() => navigate('/stats')}>
              <Icon name="stats" size={22} />
              <span className="lp-card-title">Stats</span>
              <span className="lp-card-count">Habits &amp; history</span>
            </button>
          </div>
        </section>

        <SiteFooter />
      </div>
    </div>
  )
}
