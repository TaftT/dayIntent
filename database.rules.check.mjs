// Tests database.rules.json against the Firebase emulator. Run from a scratch folder that has
// @firebase/rules-unit-testing and firebase installed:
//   firebase emulators:exec --only database --project demo-rules "node database.rules.check.mjs database.rules.json"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { ref, set, update, remove, get } from 'firebase/database'
import fs from 'fs'
const env = await initializeTestEnvironment({ projectId: 'demo-rules', database: { rules: fs.readFileSync(process.argv[2], 'utf8'), host: '127.0.0.1', port: 9000 } })
const me = env.authenticatedContext('u1').database()
const other = env.authenticatedContext('u2').database()
const env4 = { wrappedKey: 'a', keyIv: 'b', ciphertext: 'c', iv: 'd' }
const rec = { updatedAt: '2026-01-01T00:00:00Z', ...env4 }
let fail = 0
const ok = async (n, p) => { try { await assertSucceeds(p); console.log('ok  ', n) } catch (e) { fail++; console.log('FAIL', n, e.message) } }
const no = async (n, p) => { try { await assertFails(p); console.log('ok  ', n) } catch (e) { fail++; console.log('FAIL (allowed)', n) } }
await ok('item', set(ref(me, 'users/u1/items/i1'), rec))
await ok('instance', set(ref(me, 'users/u1/instances/x1'), { itemId: 'i1', ...rec }))
await ok('category/group/journal/weather', Promise.all(['categories','groups','journals','weatherDays'].map((c) => set(ref(me, `users/u1/${c}/k`), rec))))
await ok('aiProfile (single record)', set(ref(me, 'users/u1/aiProfile'), rec))
await no('aiProfile plaintext field', set(ref(me, 'users/u1/aiProfile'), { ...rec, text: 'goals' }))
await ok('salt', set(ref(me, 'users/u1/meta/salt'), 'c2FsdA=='))
await ok('verifier (no updatedAt)', set(ref(me, 'users/u1/meta/verifier'), env4))
await ok('recovery/keyWrap', Promise.all(['recovery','keyWrap'].map((c) => set(ref(me, `users/u1/meta/${c}`), { wrapped: 'w', iv: 'i' }))))
await ok('multipath update + tombstones', update(ref(me), { 'users/u1/items/i1': null, 'users/u1/deletedItems/i1': 'now', 'users/u1/instances/x1': null, 'users/u1/deletedInstances/x1': 'now' }))
await ok('bulk instance update', update(ref(me, 'users/u1/instances'), { a: { itemId: 'i', ...rec }, b: { itemId: 'i', ...rec } }))
await ok('delete whole account', remove(ref(me, 'users/u1')))
await no('plaintext extra field', set(ref(me, 'users/u1/items/p'), { ...rec, title: 'secret' }))
await no('missing ciphertext', set(ref(me, 'users/u1/items/p'), { updatedAt: 'x', wrappedKey: 'a', keyIv: 'b', iv: 'd' }))
await no('non-string ciphertext', set(ref(me, 'users/u1/items/p'), { ...rec, ciphertext: 5 }))
await no('oversize ciphertext', set(ref(me, 'users/u1/items/p'), { ...rec, ciphertext: 'x'.repeat(1000001) }))
await no('unknown top-level node', set(ref(me, 'users/u1/junk'), 'x'))
await no('unknown meta node', set(ref(me, 'users/u1/meta/evil'), 'x'))
await no('instance bad itemId', set(ref(me, 'users/u1/instances/p'), { ...rec, itemId: 7 }))
await no('huge id', set(ref(me, 'users/u1/items/' + 'k'.repeat(200)), rec))
await no('other user write', set(ref(other, 'users/u1/items/p'), rec))
await no('other user read', get(ref(other, 'users/u1/items')))
await no('unauth write', set(ref(env.unauthenticatedContext().database(), 'users/u1/items/p'), rec))
await no('write outside users', set(ref(me, 'stuff'), 1))
await env.cleanup()
console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0)
