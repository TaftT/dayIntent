import { describe, it, expect, beforeEach, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'

// ---- In-memory stand-in for the Realtime Database -------------------------
const fake = vi.hoisted(() => {
  const f = { tree: {}, gate: null }
  const parts = (p) => String(p).split('/').filter(Boolean)
  f.read = (path) => parts(path).reduce((n, k) => (n == null ? n : n[k]), f.tree) ?? null
  f.write = (path, value) => {
    const ks = parts(path)
    if (ks.length === 0) return
    let n = f.tree
    for (const k of ks.slice(0, -1)) n = n[k] ??= {}
    if (value === null || value === undefined) delete n[ks.at(-1)]
    else n[ks.at(-1)] = JSON.parse(JSON.stringify(value))
  }
  return f
})

vi.mock('../../firebase/config.js', () => ({ rtdb: {}, auth: null, firebaseEnabled: true }))
vi.mock('firebase/database', () => {
  const snap = (v, key) => ({
    exists: () => v != null,
    val: () => v,
    key,
    forEach: (cb) => Object.entries(v ?? {}).forEach(([k, c]) => cb({ key: k, val: () => c })),
  })
  return {
    ref: (_db, path = '') => ({ path }),
    get: async (r) => {
      if (fake.gate) await fake.gate
      let v = fake.read(r.path)
      if (r.limit && v) v = Object.fromEntries(Object.entries(v).slice(0, r.limit))
      return snap(v, r.path.split('/').pop())
    },
    query: (r, c) => ({ ...r, ...c }),
    limitToFirst: (n) => ({ limit: n }),
    set: async (r, v) => fake.write(r.path, v),
    remove: async (r) => fake.write(r.path, null),
    update: async (r, updates) => Object.entries(updates).forEach(([p, v]) => fake.write(`${r.path}/${p}`, v)),
    runTransaction: async (r, fn) => {
      const next = fn(fake.read(r.path))
      if (next !== undefined) fake.write(r.path, next)
      return { committed: next !== undefined }
    },
    onChildAdded: () => () => {},
    onChildChanged: () => () => {},
    onChildRemoved: () => () => {},
    onValue: () => () => {},
  }
})

import { _resetDbForTests } from '../../data/db.js'
import * as localRepo from '../../data/indexedDbRepository.js'
import { deriveMasterKey, generateSalt, generateDataKey, wrapKey, encryptJson, decryptJson, unwrapKey } from '../../firebase/crypto.js'
import { start, stop, pushInstance, WrongKeyError } from '../syncEngine.js'

const UID = 'u1'
let masterKey

async function envelope(payload) {
  const dataKey = await generateDataKey()
  const { wrappedKey, keyIv } = await wrapKey(dataKey, masterKey)
  const { ciphertext, iv } = await encryptJson(payload, dataKey)
  return { wrappedKey, keyIv, ciphertext, iv }
}
async function cloudInstance(id) {
  const rec = fake.read(`users/${UID}/instances/${id}`)
  const dataKey = await unwrapKey(rec.wrappedKey, rec.keyIv, masterKey)
  return { rec, value: await decryptJson({ ciphertext: rec.ciphertext, iv: rec.iv }, dataKey) }
}

const OLD = '2026-10-31T10:00:00.000Z'
const NEW = '2026-11-01T10:00:00.000Z'

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  _resetDbForTests()
  fake.tree = {}
  fake.gate = null
  localStorage.clear()
  masterKey = await deriveMasterKey('pw', generateSalt())
  stop()
})

// The cloud holds a completed instance (phone); the desktop's local copy is a
// stale, uncompleted one of the same instance.
async function seed() {
  const item = await localRepo.saveItem({ title: 'Task', syncEnabled: true })
  const stale = await localRepo.saveInstance(
    { itemId: item.id, date: '2026-11-01', percentComplete: 0, updatedAt: OLD },
    { preserveTimestamp: true },
  )
  const completed = { ...stale, percentComplete: 100, finalized: true, status: 'completed', updatedAt: NEW }
  fake.write(`users/${UID}/instances/${stale.id}`, {
    itemId: item.id,
    updatedAt: NEW,
    ...(await envelope(completed)),
  })
  return { item, stale }
}

describe('sync push guards', () => {
  it('does not let a push replace a newer cloud copy (compare-and-set)', async () => {
    const { stale } = await seed()
    await start(UID, masterKey)
    // A stale write that somehow carries an older timestamp must lose.
    await pushInstance({ ...stale, percentComplete: 0, updatedAt: OLD }, true)
    expect((await cloudInstance(stale.id)).value.percentComplete).toBe(100)
  })

  it('still lets a genuine newer edit through', async () => {
    const { stale } = await seed()
    await start(UID, masterKey)
    await pushInstance({ ...stale, percentComplete: 40, updatedAt: '2026-11-02T10:00:00.000Z' }, true)
    expect((await cloudInstance(stale.id)).value.percentComplete).toBe(40)
  })

  it('holds back local writes made before the first reconcile finishes', async () => {
    const { stale } = await seed()
    let release
    fake.gate = new Promise((r) => (release = r))
    const started = start(UID, masterKey)
    // Mid-reconcile (cloud not yet read): even a write stamped "now" must not go up.
    await pushInstance({ ...stale, percentComplete: 0, updatedAt: '2026-12-01T00:00:00.000Z' }, true)
    expect((await cloudInstance(stale.id)).value.percentComplete).toBe(100)
    fake.gate = null
    release()
    await started
    // Reconcile pulled the cloud's completed copy down onto this device.
    expect((await localRepo.getInstance(stale.id)).percentComplete).toBe(100)
  })
})

describe('key verifier', () => {
  const verifier = () => fake.read(`users/${UID}/meta/verifier`)

  it('refuses a wrong key before writing anything, and leaves sync disarmed', async () => {
    const { stale } = await seed()
    const wrong = await deriveMasterKey('not-the-password', generateSalt())
    const before = JSON.stringify(fake.tree)

    await expect(start(UID, wrong)).rejects.toBeInstanceOf(WrongKeyError)
    expect(JSON.stringify(fake.tree)).toBe(before) // nothing written, no verifier planted

    // A later local save must not reach the cloud under the wrong key.
    await pushInstance({ ...stale, percentComplete: 5, updatedAt: '2099-01-01T00:00:00.000Z' }, true)
    expect(JSON.stringify(fake.tree)).toBe(before)
  })

  it('creates the verifier for an existing account on its first correct unlock', async () => {
    await seed()
    expect(verifier()).toBeNull()
    await start(UID, masterKey)
    expect(verifier()).not.toBeNull()
  })

  it('after the verifier exists, rejects a wrong key even on an otherwise empty cloud read', async () => {
    await start(UID, masterKey) // fresh account: defines the verifier
    expect(verifier()).not.toBeNull()
    stop()
    const wrong = await deriveMasterKey('other', generateSalt())
    await expect(start(UID, wrong)).rejects.toBeInstanceOf(WrongKeyError)
    await expect(start(UID, masterKey)).resolves.toBeUndefined()
  })
})

describe('clearing this device', () => {
  const synced = ['items', 'instances', 'categories', 'journals', 'deletedItems', 'deletedInstances']
  const cloudData = () => JSON.stringify(synced.map((k) => fake.read(`users/${UID}/${k}`)))

  it('never removes anything from the cloud, and the next sync brings the data back', async () => {
    const item = await localRepo.saveItem({ title: 'Task', syncEnabled: true })
    await localRepo.saveInstance({ itemId: item.id, date: '2026-11-01' })
    await localRepo.saveCategory({ name: 'Health', color: '#fff' })
    await localRepo.saveJournal({ date: '2026-11-01', content: '<p>hi</p>' })
    await start(UID, masterKey) // first sync pushes everything up
    stop()
    const cloudBefore = cloudData()
    expect(fake.read(`users/${UID}/items/${item.id}`)).not.toBeNull()

    await localRepo.clearAllLocalData()
    expect(await localRepo.getAllItems()).toHaveLength(0)

    await start(UID, masterKey) // sign-in / unlock / resync after the wipe
    expect(cloudData()).toBe(cloudBefore) // not a single cloud record changed or was removed
    expect(fake.read(`users/${UID}/deletedItems`)).toBeNull() // and no delete was recorded
    expect((await localRepo.getAllItems()).map((i) => i.title)).toEqual(['Task'])
    expect(await localRepo.getAllInstances()).toHaveLength(1)
    expect(await localRepo.getAllCategories()).toHaveLength(1)
    expect(await localRepo.getAllJournals()).toHaveLength(1)
  })
})

describe('AI profile sync', () => {
  const profilePath = `users/${UID}/aiProfile`
  const openProfile = async () => {
    const rec = fake.read(profilePath)
    const dataKey = await unwrapKey(rec.wrappedKey, rec.keyIv, masterKey)
    return { rec, value: await decryptJson({ ciphertext: rec.ciphertext, iv: rec.iv }, dataKey) }
  }

  it('pulls a newer cloud copy down and keeps its timestamp', async () => {
    const { getAiProfile } = await import('../../ai/aiProfile.js')
    fake.write(profilePath, { updatedAt: NEW, ...(await envelope({ text: 'train for a 10k' })) })
    await start(UID, masterKey)
    expect(getAiProfile()).toEqual({ text: 'train for a 10k', updatedAt: NEW })
  })

  it('pushes a newer local copy up, encrypted', async () => {
    const { setAiProfile } = await import('../../ai/aiProfile.js')
    setAiProfile('never after 6pm', { updatedAt: NEW })
    await start(UID, masterKey)
    const { rec, value } = await openProfile()
    expect(value).toEqual({ text: 'never after 6pm' })
    expect(rec.updatedAt).toBe(NEW)
    expect(JSON.stringify(rec)).not.toContain('6pm')
  })

  it('never lets an older local copy replace a newer cloud one', async () => {
    const { setAiProfile, getAiProfile } = await import('../../ai/aiProfile.js')
    fake.write(profilePath, { updatedAt: NEW, ...(await envelope({ text: 'cloud' })) })
    setAiProfile('stale local', { updatedAt: OLD })
    await start(UID, masterKey)
    expect(getAiProfile().text).toBe('cloud')
    expect((await openProfile()).value.text).toBe('cloud')
  })
})
