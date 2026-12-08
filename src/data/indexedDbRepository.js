import { getDb } from './db.js'
import { generateId } from './idGenerator.js'
import { isRichTextEmpty } from '../utils/richText.js'

const nowIso = () => new Date().toISOString()

// IndexedDB (per spec, and correctly enforced by fake-indexeddb) does not
// accept booleans as index keys. isUnscheduled/finalized are indexed, so
// they're stored as 0/1 and converted back to booleans at the read boundary.
const toItemRecord = (item) => ({ ...item, isUnscheduled: item.isUnscheduled ? 1 : 0 })
const fromItemRecord = (record) => (record ? { ...record, isUnscheduled: Boolean(record.isUnscheduled) } : record)
const toInstanceRecord = (inst) => ({ ...inst, finalized: inst.finalized ? 1 : 0 })
const fromInstanceRecord = (record) => (record ? { ...record, finalized: Boolean(record.finalized) } : record)

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').Item|null>} */
export async function getItem(id) {
  const db = await getDb()
  const item = await db.get('items', id)
  return fromItemRecord(item) ?? null
}

/** @returns {Promise<import('./types.js').Item[]>} */
export async function getAllItems() {
  const db = await getDb()
  const all = await db.getAll('items')
  return all.filter((i) => !i.archived).map(fromItemRecord)
}

/**
 * Every item including archived ones (deleted items that kept finalized
 * history). Only for looking up the parent of an instance that is still shown
 * on its day; never for lists the user picks from.
 * @returns {Promise<import('./types.js').Item[]>}
 */
export async function getAllItemsWithHistory() {
  const db = await getDb()
  return (await db.getAll('items')).map(fromItemRecord)
}

/**
 * @param {{categoryId?: string, isRecurring?: boolean, hasNotes?: boolean, searchText?: string}} [filter]
 * @returns {Promise<import('./types.js').Item[]>}
 */
export async function getBacklogItems(filter = {}) {
  const db = await getDb()
  const idx = db.transaction('items').store.index('isUnscheduled')
  let results = await idx.getAll(IDBKeyRange.only(1))
  results = results.filter((i) => !i.archived).map(fromItemRecord)

  if (filter.categoryId) {
    results = results.filter((i) => i.categoryId === filter.categoryId)
  }
  if (filter.isRecurring !== undefined) {
    results = results.filter((i) => Boolean(i.recurrence) === filter.isRecurring)
  }
  if (filter.hasNotes) {
    results = results.filter((i) => !isRichTextEmpty(i.notes))
  }
  if (filter.searchText) {
    const q = filter.searchText.toLowerCase()
    results = results.filter(
      (i) => i.title.toLowerCase().includes(q) || i.notes.toLowerCase().includes(q)
    )
  }
  return results
}

/**
 * Upserts an item. Generates an id and timestamps if absent.
 *
 * `preserveTimestamp` keeps the passed-in `updatedAt` instead of stamping
 * "now" — used only by the sync engine when writing a record pulled from the
 * cloud, so last-write-wins comparisons stay meaningful (stamping "now" on
 * every pull made freshly-synced records look locally edited and could clobber
 * a real edit made moments later).
 * @param {Partial<import('./types.js').Item>} item
 * @param {{preserveTimestamp?: boolean}} [opts]
 * @returns {Promise<import('./types.js').Item>}
 */
export async function saveItem(item, { preserveTimestamp = false } = {}) {
  const db = await getDb()
  const existing = item.id ? fromItemRecord(await db.get('items', item.id)) : null
  const merged = {
    id: item.id ?? generateId(),
    title: '',
    durationMinutes: null,
    notes: '',
    categoryId: null,
    percentComplete: 0,
    groupId: null,
    parentIds: [],
    childIds: [],
    recurrence: null,
    isUnscheduled: true,
    isAllDay: false,
    isHabit: false,
    archived: false,
    order: nextOrder(),
    syncEnabled: true,
    createdAt: nowIso(),
    ...existing,
    ...item,
    updatedAt: preserveTimestamp && item.updatedAt ? item.updatedAt : nowIso(),
  }
  if (!merged.title || !merged.title.trim()) {
    throw new Error('Item title is required')
  }
  await db.put('items', toItemRecord(merged))
  return merged
}

/**
 * Hard-deletes if the item has zero finalized instances, otherwise soft-deletes
 * (archived: true) and removes only its non-finalized instances.
 * @param {string} id
 */
export async function deleteItem(id) {
  const db = await getDb()
  const item = await db.get('items', id)
  if (!item) return

  const allInstances = await getInstancesForItem(id)
  const finalizedInstances = allInstances.filter((i) => i.finalized)
  const nonFinalizedInstances = allInstances.filter((i) => !i.finalized)

  const tx = db.transaction(['items', 'instances'], 'readwrite')
  for (const inst of nonFinalizedInstances) {
    await tx.objectStore('instances').delete(inst.id)
  }
  if (finalizedInstances.length > 0) {
    await tx.objectStore('items').put({ ...item, archived: true, updatedAt: nowIso() })
  } else {
    await tx.objectStore('items').delete(id)
  }
  await tx.done

  // clean up parent/child references
  const others = await getAllItems()
  for (const other of others) {
    const hasParent = other.parentIds.includes(id)
    const hasChild = other.childIds.includes(id)
    if (hasParent || hasChild) {
      await saveItem({
        ...other,
        parentIds: hasParent ? other.parentIds.filter((x) => x !== id) : other.parentIds,
        childIds: hasChild ? other.childIds.filter((x) => x !== id) : other.childIds,
      })
    }
  }
}

/**
 * Removes every cloud-synced item (syncEnabled) and its instances from this
 * device's local store, leaving local-only items untouched. Called on
 * sign-out so synced data doesn't linger un-editable on the device — it's in
 * the encrypted cloud and returns on the next sign-in. Parent/child links
 * from a surviving local item to a purged one are stripped. Guarded upstream
 * so it only runs on an actual sign-out, never on app start while signed out.
 */
export async function purgeSyncedItems() {
  const db = await getDb()
  const tx = db.transaction(['items', 'instances'], 'readwrite')
  const itemsStore = tx.objectStore('items')
  const instancesStore = tx.objectStore('instances')

  const allItems = await itemsStore.getAll()
  const purged = new Set()
  for (const item of allItems) {
    if (!item.syncEnabled) continue
    purged.add(item.id)
    await itemsStore.delete(item.id)
  }
  if (purged.size > 0) {
    for (const inst of await instancesStore.getAll()) {
      if (purged.has(inst.itemId)) await instancesStore.delete(inst.id)
    }
    for (const item of allItems) {
      if (purged.has(item.id)) continue
      const parentIds = (item.parentIds ?? []).filter((x) => !purged.has(x))
      const childIds = (item.childIds ?? []).filter((x) => !purged.has(x))
      if (parentIds.length !== (item.parentIds?.length ?? 0) || childIds.length !== (item.childIds?.length ?? 0)) {
        await itemsStore.put({ ...item, parentIds, childIds, updatedAt: nowIso() })
      }
    }
  }
  await tx.done
}

/**
 * Empties every store on this device. Goes straight to IndexedDB (never the synced
 * wrapper), so nothing is pushed to the cloud and no delete is recorded there.
 */
export async function clearAllLocalData() {
  const db = await getDb()
  const names = [...db.objectStoreNames]
  const tx = db.transaction(names, 'readwrite')
  for (const name of names) await tx.objectStore(name).clear()
  await tx.done
}

/**
 * Turns every synced item into a local-only one, keeping its updatedAt. Used when
 * the account is deleted: the cloud copy is gone, but the user keeps their data here.
 */
export async function detachSyncedItems() {
  const db = await getDb()
  const tx = db.transaction('items', 'readwrite')
  for (const item of await tx.store.getAll()) {
    if (item.syncEnabled) await tx.store.put({ ...item, syncEnabled: false })
  }
  await tx.done
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').Category[]>} */
export async function getAllCategories() {
  const db = await getDb()
  const all = await db.getAll('categories')
  // IndexedDB's natural order is by keyPath (a random-looking uuid), not
  // insertion order, so sort explicitly: by the user's chosen `order`, with
  // categories that predate ordering falling back to when they were created.
  const sortKey = (c) => c.order ?? Date.parse(c.createdAt)
  return all.sort((a, b) => sortKey(a) - sortKey(b) || a.createdAt.localeCompare(b.createdAt))
}

/**
 * @param {Partial<import('./types.js').Category>} category
 * @param {{preserveTimestamp?: boolean}} [opts] - see saveItem
 * @returns {Promise<import('./types.js').Category>}
 */
// Default sort order for new items, categories and groups: the clock, but never equal to or lower
// than the last one handed out, so two created in the same millisecond keep
// the order they were created in.
let lastOrder = 0
function nextOrder() {
  lastOrder = Math.max(Date.now(), lastOrder + 1)
  return lastOrder
}

export async function saveCategory(category, { preserveTimestamp = false } = {}) {
  const db = await getDb()
  const existing = category.id ? await db.get('categories', category.id) : null
  const merged = {
    id: category.id ?? generateId(),
    name: '',
    color: '#3b6fe0',
    order: nextOrder(),
    createdAt: nowIso(),
    ...existing,
    ...category,
    updatedAt: preserveTimestamp && category.updatedAt ? category.updatedAt : nowIso(),
  }
  if (!merged.name || !merged.name.trim()) {
    throw new Error('Category name is required')
  }
  await db.put('categories', merged)
  return merged
}

/**
 * Deletes a category, reassigning affected items' categoryId to null.
 * @param {string} id
 */
export async function deleteCategory(id) {
  const db = await getDb()
  const items = await getAllItems()
  for (const item of items) {
    if (item.categoryId === id) {
      await saveItem({ ...item, categoryId: null })
    }
  }
  await db.delete('categories', id)
}

// ---------------------------------------------------------------------------
// Groups (backlog groups: named, colored, user-ordered; items reference one by groupId)
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').Group[]>} */
export async function getAllGroups() {
  const db = await getDb()
  const all = await db.getAll('groups')
  return all.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name))
}

/**
 * @param {Partial<import('./types.js').Group>} group
 * @param {{preserveTimestamp?: boolean}} [opts] - see saveItem
 * @returns {Promise<import('./types.js').Group>}
 */
export async function saveGroup(group, { preserveTimestamp = false } = {}) {
  const db = await getDb()
  const existing = group.id ? await db.get('groups', group.id) : null
  const merged = {
    id: group.id ?? generateId(),
    name: '',
    color: '#3b6fe0',
    order: nextOrder(),
    createdAt: nowIso(),
    ...existing,
    ...group,
    updatedAt: preserveTimestamp && group.updatedAt ? group.updatedAt : nowIso(),
  }
  if (!merged.name || !merged.name.trim()) {
    throw new Error('Group name is required')
  }
  await db.put('groups', merged)
  return merged
}

/**
 * Deletes a group, taking its tasks out of it (the tasks are kept).
 * @param {string} id
 */
export async function deleteGroup(id) {
  const db = await getDb()
  const items = await getAllItems()
  for (const item of items) {
    if (item.groupId === id) {
      await saveItem({ ...item, groupId: null })
    }
  }
  await db.delete('groups', id)
}

// ---------------------------------------------------------------------------
// Scheduled Instances
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').ScheduledInstance|null>} */
export async function getInstance(id) {
  const db = await getDb()
  const inst = await db.get('instances', id)
  return fromInstanceRecord(inst) ?? null
}

/** @returns {Promise<import('./types.js').ScheduledInstance[]>} */
export async function getAllInstances() {
  const db = await getDb()
  const all = await db.getAll('instances')
  return all.map(fromInstanceRecord)
}

/** @returns {Promise<import('./types.js').ScheduledInstance[]>} */
export async function getInstancesForDate(date) {
  const db = await getDb()
  const results = await db.getAllFromIndex('instances', 'date', date)
  return results.map(fromInstanceRecord)
}

/** @returns {Promise<import('./types.js').ScheduledInstance[]>} */
export async function getInstancesForDateRange(startDate, endDate) {
  const db = await getDb()
  const range = IDBKeyRange.bound(startDate, endDate)
  const results = await db.getAllFromIndex('instances', 'date', range)
  return results.map(fromInstanceRecord)
}

/** @returns {Promise<import('./types.js').ScheduledInstance[]>} */
export async function getInstancesForItem(itemId) {
  const db = await getDb()
  const results = await db.getAllFromIndex('instances', 'itemId', itemId)
  return results.map(fromInstanceRecord)
}

/**
 * Returns all non-finalized instances with date <= the given date, ascending by date.
 * Used by the rollover pass.
 * @param {string} throughDate
 * @returns {Promise<import('./types.js').ScheduledInstance[]>}
 */
export async function getPendingInstancesThrough(throughDate) {
  const db = await getDb()
  const range = IDBKeyRange.bound([0, ''], [0, throughDate])
  const results = await db.getAllFromIndex('instances', 'finalized_date', range)
  return results.map(fromInstanceRecord).sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * @param {Partial<import('./types.js').ScheduledInstance>} instance
 * @param {{preserveTimestamp?: boolean}} [opts] - see saveItem
 * @returns {Promise<import('./types.js').ScheduledInstance>}
 */
export async function saveInstance(instance, { preserveTimestamp = false } = {}) {
  const db = await getDb()
  const existing = instance.id ? fromInstanceRecord(await db.get('instances', instance.id)) : null
  const merged = {
    id: instance.id ?? generateId(),
    itemId: instance.itemId,
    date: instance.date,
    time: null,
    durationMinutes: null,
    isAllDay: false,
    notes: '',
    percentComplete: 0,
    startPercent: null,
    status: 'pending',
    finalized: false,
    finalPercent: null,
    createdAt: nowIso(),
    ...existing,
    ...instance,
    updatedAt: preserveTimestamp && instance.updatedAt ? instance.updatedAt : nowIso(),
  }
  await db.put('instances', toInstanceRecord(merged))
  return merged
}

export async function deleteInstance(id) {
  const db = await getDb()
  await db.delete('instances', id)
}

/** @param {import('./types.js').ScheduledInstance[]} instances */
export async function bulkSaveInstances(instances) {
  const db = await getDb()
  const tx = db.transaction('instances', 'readwrite')
  for (const instance of instances) {
    await tx.store.put(toInstanceRecord(instance))
  }
  await tx.done
}

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').DayJournal|null>} */
export async function getJournalForDate(date) {
  const db = await getDb()
  const journal = await db.get('journals', date)
  return journal ?? null
}

/** @returns {Promise<import('./types.js').DayJournal[]>} */
export async function getAllJournals() {
  const db = await getDb()
  return db.getAll('journals')
}

/**
 * @param {Partial<import('./types.js').DayJournal>} journal
 * @param {{preserveTimestamp?: boolean}} [opts] - see saveItem
 * @returns {Promise<import('./types.js').DayJournal>}
 */
export async function saveJournal(journal, { preserveTimestamp = false } = {}) {
  const db = await getDb()
  const existing = journal.date ? await db.get('journals', journal.date) : null
  const merged = {
    content: '',
    mood: null,
    spouseMood: null,
    screenTimeMinutes: null,
    ...existing,
    ...journal,
    updatedAt: preserveTimestamp && journal.updatedAt ? journal.updatedAt : nowIso(),
  }
  await db.put('journals', merged)
  return merged
}

// ---------------------------------------------------------------------------
// Weather history (what the weather actually was)
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').WeatherDay[]>} */
export async function getAllWeatherDays() {
  const db = await getDb()
  return db.getAll('weatherDays')
}

/** @returns {Promise<import('./types.js').WeatherDay|null>} */
export async function getWeatherDay(id) {
  const db = await getDb()
  return (await db.get('weatherDays', id)) ?? null
}

/**
 * @param {import('./types.js').WeatherDay} day - already merged by the caller (hours are a union, never a partial overwrite)
 * @param {{preserveTimestamp?: boolean}} [opts] - see saveItem
 */
export async function saveWeatherDay(day, { preserveTimestamp = false } = {}) {
  const db = await getDb()
  const saved = { ...day, updatedAt: preserveTimestamp && day.updatedAt ? day.updatedAt : nowIso() }
  await db.put('weatherDays', saved)
  return saved
}

/** Drop recorded days before `beforeDate` ('YYYY-MM-DD') from this device. */
export async function pruneWeatherDays(beforeDate) {
  const db = await getDb()
  const tx = db.transaction('weatherDays', 'readwrite')
  for (const day of await tx.store.getAll()) {
    if (day.date < beforeDate) await tx.store.delete(day.id)
  }
  await tx.done
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/** @returns {Promise<import('./types.js').Item[]>} */
export async function searchItems(query) {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const all = await getAllItems()
  return all.filter(
    (i) => i.title.toLowerCase().includes(q) || i.notes.toLowerCase().includes(q)
  )
}
