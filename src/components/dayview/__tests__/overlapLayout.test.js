import { describe, it, expect } from 'vitest'
import { computeOverlapLayout } from '../overlapLayout.js'

describe('computeOverlapLayout', () => {
  it('puts overlapping blocks that start within 10 minutes side by side', () => {
    const l = computeOverlapLayout([
      { id: 'a', start: 600, end: 660 },
      { id: 'b', start: 605, end: 650 },
    ])
    expect(l.get('a')).toEqual({ index: 0, col: 0, cols: 2 })
    expect(l.get('b')).toEqual({ index: 0, col: 1, cols: 2 })
  })

  it('still cascades a block that starts more than 10 minutes later', () => {
    const l = computeOverlapLayout([
      { id: 'a', start: 600, end: 660 },
      { id: 'b', start: 615, end: 650 },
    ])
    expect(l.get('a')).toEqual({ index: 0, col: 0, cols: 1 })
    expect(l.get('b')).toEqual({ index: 1, col: 0, cols: 1 })
  })

  it('does not group blocks that start close together but do not overlap', () => {
    const l = computeOverlapLayout([
      { id: 'a', start: 600, end: 605 },
      { id: 'b', start: 605, end: 650 },
    ])
    expect(l.get('b').cols).toBe(1)
  })

  it('cascades a later block over a whole side-by-side group', () => {
    const l = computeOverlapLayout([
      { id: 'a', start: 600, end: 700 },
      { id: 'b', start: 602, end: 700 },
      { id: 'c', start: 630, end: 690 },
    ])
    expect(l.get('c').index).toBe(1)
    expect(l.get('a').cols).toBe(2)
  })
})
