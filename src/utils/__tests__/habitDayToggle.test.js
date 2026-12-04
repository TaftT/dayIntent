import { describe, it, expect } from 'vitest'
import { computeHabitStats, planHabitDayToggle } from '../habitStats.js'
import { addDaysStr, todayStr } from '../dateUtils.js'

const habit = { id: 'h1', title: 'Workout', isHabit: true, recurrence: { freq: 'daily', interval: 1, startDate: '2020-01-01' } }

const inst = (id, itemId, date, extra = {}) => ({
  id, itemId, date, percentComplete: 0, startPercent: 0, status: 'ghost', finalized: true, ...extra,
})

describe('all-time history carries each day’s occurrences', () => {
  it('lists the instances on each day, including a same-titled one-off item', () => {
    const d1 = addDaysStr(todayStr(), -3)
    const d2 = addDaysStr(todayStr(), -2)
    const oneOff = { id: 'o1', title: 'workout', isHabit: false }
    const stats = computeHabitStats(habit, [habit, oneOff], [
      inst('a', 'h1', d1),
      inst('b', 'h1', d2),
      inst('c', 'o1', d2, { percentComplete: 100, status: 'completed' }),
    ])
    const day1 = stats.allHistory.find((d) => d.date === d1)
    const day2 = stats.allHistory.find((d) => d.date === d2)
    expect(day1.instances.map((i) => i.id)).toEqual(['a'])
    expect(day2.instances.map((i) => i.id).sort()).toEqual(['b', 'c'])
    expect(day2.status).toBe('completed')
  })
})

describe('planHabitDayToggle', () => {
  it('marks a missed day complete using the habit’s own occurrence', () => {
    const day = {
      status: 'ghost',
      instances: [
        { id: 'other', itemId: 'o1', percentComplete: 0, percentBeforeComplete: null },
        { id: 'mine', itemId: 'h1', percentComplete: 0, percentBeforeComplete: null },
      ],
    }
    expect(planHabitDayToggle(day, 'h1')).toEqual([{ instanceId: 'mine', percent: 100 }])
  })

  it('falls back to any occurrence when the habit’s own item has none that day', () => {
    const day = { status: null, instances: [{ id: 'x', itemId: 'o1', percentComplete: 0, percentBeforeComplete: null }] }
    expect(planHabitDayToggle(day, 'h1')).toEqual([{ instanceId: 'x', percent: 100 }])
  })

  it('un-completes every completed occurrence, restoring its earlier percent (never 100)', () => {
    const day = {
      status: 'completed',
      instances: [
        { id: 'a', itemId: 'h1', percentComplete: 100, percentBeforeComplete: 40 },
        { id: 'b', itemId: 'o1', percentComplete: 100, percentBeforeComplete: null },
        { id: 'c', itemId: 'o1', percentComplete: 30, percentBeforeComplete: null },
      ],
    }
    expect(planHabitDayToggle(day, 'h1')).toEqual([
      { instanceId: 'a', percent: 40 },
      { instanceId: 'b', percent: 0 },
    ])
  })

  it('does nothing for a day with no occurrence', () => {
    expect(planHabitDayToggle({ status: null, instances: [] }, 'h1')).toEqual([])
  })
})
