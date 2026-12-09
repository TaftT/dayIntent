// Assigns each timed instance a stagger index within its overlap cluster:
// an instance's index is one more than the highest index of any
// already-placed (earlier-starting) instance it directly overlaps. Blocks
// are processed in start-time order, so a later-starting block always ends
// up with a higher index than anything it overlaps — cascading rightward
// and rendering on top, rather than splitting into equal-width columns.
export function computeOverlapIndices(blocks) {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))
  const indexById = new Map()
  const placed = []
  for (const block of sorted) {
    let maxIndex = -1
    for (const p of placed) {
      if (p.end > block.start && p.start < block.end) {
        maxIndex = Math.max(maxIndex, p.index)
      }
    }
    const index = maxIndex + 1
    indexById.set(block.id, index)
    placed.push({ ...block, index })
  }
  return indexById
}

// Blocks that overlap AND start within this many minutes of each other are
// treated as simultaneous: they sit side by side instead of stacking.
export const SIDE_BY_SIDE_MINUTES = 10

/**
 * Full day-view layout. Blocks that overlap and start within
 * SIDE_BY_SIDE_MINUTES of the group's first block share one band and are split
 * into columns; every other overlap still cascades (later block on top) as in
 * computeOverlapIndices. A group cascades as a unit.
 * @returns {Map<string, {index: number, col: number, cols: number}>}
 */
export function computeOverlapLayout(blocks) {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))
  const overlaps = (a, b) => a.end > b.start && a.start < b.end

  // 1. Group near-simultaneous overlapping blocks.
  const groups = []
  for (const block of sorted) {
    const group = groups.find(
      (g) => block.start - g.anchor <= SIDE_BY_SIDE_MINUTES && g.members.some((m) => overlaps(m, block)),
    )
    if (group) group.members.push(block)
    else groups.push({ anchor: block.start, members: [block] })
  }

  // 2. Columns inside each group (greedy, by start time).
  const layout = new Map()
  const placedGroups = []
  for (const group of groups) {
    const colEnds = []
    const colOf = new Map()
    for (const m of group.members) {
      let c = colEnds.findIndex((end) => end <= m.start)
      if (c === -1) c = colEnds.length
      colEnds[c] = m.end
      colOf.set(m.id, c)
    }
    // 3. The group's cascade level: one above anything already placed that it overlaps.
    let maxIndex = -1
    for (const p of placedGroups) {
      if (p.members.some((pm) => group.members.some((m) => overlaps(pm, m)))) maxIndex = Math.max(maxIndex, p.index)
    }
    group.index = maxIndex + 1
    placedGroups.push(group)
    for (const m of group.members) {
      layout.set(m.id, { index: group.index, col: colOf.get(m.id), cols: colEnds.length })
    }
  }
  return layout
}
