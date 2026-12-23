// Names for the ids inside a proposal: a real task's title, or the title of a
// task the proposal would create (its id is "new:<ref>").
import { NEW_PREFIX } from './validateProposal.js'

export function titleResolver(items, changes) {
  return (id) => {
    if (typeof id === 'string' && id.startsWith(NEW_PREFIX)) {
      const ref = id.slice(NEW_PREFIX.length)
      return changes?.find((c) => c.kind === 'create' && c.ref === ref)?.title ?? 'New task'
    }
    return items.find((i) => i.id === id)?.title ?? 'Task'
  }
}
