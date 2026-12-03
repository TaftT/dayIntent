import { ToggleButton } from '../shared/ToggleButton.jsx'

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function RecurrenceEditor({ recurrence, defaultStartDate, onChange }) {
  const enabled = Boolean(recurrence)

  const toggleEnabled = (checked) => {
    if (checked) {
      onChange({
        freq: 'daily',
        interval: 1,
        byWeekday: null,
        startDate: defaultStartDate,
        endDate: null,
        time: null,
      })
    } else {
      onChange(null)
    }
  }

  const update = (patch) => onChange({ ...recurrence, ...patch })

  // Breaks are edited as a list; an older single skipFrom/resumeOn pair shows up as the first row
  // and is folded into the list on the first change.
  const breaks = [
    ...(recurrence?.breaks ?? []),
    ...(recurrence?.skipFrom ? [{ from: recurrence.skipFrom, resumeOn: recurrence.resumeOn ?? null }] : []),
  ]
  const setBreaks = (next) => update({ breaks: next, skipFrom: null, resumeOn: null })
  const setBreak = (idx, patch) => setBreaks(breaks.map((b, i) => (i === idx ? { ...b, ...patch } : b)))
  const removeBreak = (idx) => setBreaks(breaks.filter((_, i) => i !== idx))

  return (
    <div className="recurrence-editor">
      <ToggleButton pressed={enabled} onChange={toggleEnabled}>
        Repeats
      </ToggleButton>

      {enabled && (
        <div className="recurrence-fields">
          <div className="recurrence-row">
            <span className="recurrence-label">Every</span>
            <input
              type="number"
              min={1}
              value={recurrence.interval}
              onChange={(e) => update({ interval: Math.max(1, Number(e.target.value)) })}
              className="recurrence-input recurrence-interval-input"
            />
            <select className="recurrence-input" value={recurrence.freq} onChange={(e) => update({ freq: e.target.value })}>
              <option value="daily">day(s)</option>
              <option value="weekly">week(s)</option>
              <option value="monthly">month(s)</option>
            </select>
          </div>

          {recurrence.freq === 'weekly' && (
            <div className="weekday-picker">
              {WEEKDAY_LABELS.map((label, idx) => {
                const selected = (recurrence.byWeekday ?? []).includes(idx)
                return (
                  <button
                    type="button"
                    key={idx}
                    className={`weekday-chip ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      const current = recurrence.byWeekday ?? []
                      const next = selected ? current.filter((d) => d !== idx) : [...current, idx]
                      update({ byWeekday: next })
                    }}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          <div className="recurrence-row">
            <span className="recurrence-label">Ends</span>
            <input
              type="date"
              className="recurrence-input"
              value={recurrence.endDate ?? ''}
              onChange={(e) => update({ endDate: e.target.value || null })}
            />
            {recurrence.endDate && (
              <button type="button" className="btn btn-subtle" onClick={() => update({ endDate: null })}>
                Never
              </button>
            )}
          </div>

          <div className="recurrence-breaks">
            {breaks.map((b, idx) => (
              <div className="recurrence-row" key={idx}>
                <span className="recurrence-label">Break</span>
                <input
                  type="date"
                  className="recurrence-input"
                  aria-label="Skip from"
                  value={b.from ?? ''}
                  onChange={(e) => setBreak(idx, { from: e.target.value || null })}
                />
                <span className="recurrence-label">until</span>
                <input
                  type="date"
                  className="recurrence-input"
                  aria-label="Resume on"
                  min={b.from ?? undefined}
                  value={b.resumeOn ?? ''}
                  onChange={(e) => setBreak(idx, { resumeOn: e.target.value || null })}
                />
                <button type="button" className="btn btn-subtle" onClick={() => removeBreak(idx)}>
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-subtle"
              onClick={() => setBreaks([...breaks, { from: null, resumeOn: null }])}
            >
              + Add a break
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
