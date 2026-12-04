#!/usr/bin/env node
// Local admin dashboard for DayIntent. Run with `npm run admin` (or `npm run admin:demo`).
//
// Safety design:
//  - It runs only on this computer and listens on 127.0.0.1, never on the network.
//  - Every request needs a random token printed when the server starts, and the Host and
//    Origin headers are checked, so a web page you visit can't talk to it.
//  - Admin power comes from a Firebase service-account key you keep OUT of the repo
//    (see admin/README.md). Nothing admin-related is deployed with the public app.
//  - Your users' data is end-to-end encrypted, so this shows counts, sizes and account details only.

const fs = require('fs')
const path = require('path')
const http = require('http')
const crypto = require('crypto')
const { summarizeUserData, summarizeTotals, checkDeleteRequest } = require('./lib.cjs')

const ROOT = path.join(__dirname, '..')
const PORT = Number(process.env.ADMIN_PORT) || 4545
const DEMO = process.argv.includes('--demo')
const AUDIT_LOG = path.join(__dirname, 'audit.log')
const TOKEN = crypto.randomBytes(18).toString('hex')

function audit(line) {
  const entry = `${new Date().toISOString()} ${line}`
  console.log(`[admin] ${line}`)
  try {
    fs.appendFileSync(AUDIT_LOG, entry + '\n')
  } catch {
    /* logging is best effort */
  }
}

// ---------------------------------------------------------------- real backend
function readEnvLocal(name) {
  try {
    const text = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8')
    const m = text.match(new RegExp(`^${name}=(.*)$`, 'm'))
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : null
  } catch {
    return null
  }
}

function findKeyFile() {
  const candidates = [process.env.GOOGLE_APPLICATION_CREDENTIALS, path.join(__dirname, 'serviceAccount.json')].filter(Boolean)
  return candidates.find((f) => fs.existsSync(f)) ?? null
}

function realBackend() {
  const keyFile = findKeyFile()
  if (!keyFile) {
    console.error(
      '\nNo service-account key found.\n' +
        '  1. Firebase console > Project settings > Service accounts > Generate new private key\n' +
        '  2. Save it as admin/serviceAccount.json (it is git-ignored) or set GOOGLE_APPLICATION_CREDENTIALS\n' +
        '  Or run `npm run admin:demo` to look around with fake data.\n',
    )
    process.exit(1)
  }
  const admin = require('firebase-admin')
  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8'))
  const credential = admin.credential.cert(key)
  const databaseURL =
    process.env.ADMIN_DATABASE_URL || readEnvLocal('VITE_FIREBASE_DATABASE_URL') || `https://${key.project_id}-default-rtdb.firebaseio.com`
  admin.initializeApp({ credential, databaseURL })
  const auth = admin.auth()
  const db = admin.database()

  return {
    label: key.project_id,
    async listAuthUsers() {
      const out = []
      let pageToken
      do {
        const page = await auth.listUsers(1000, pageToken)
        for (const u of page.users) {
          out.push({
            uid: u.uid,
            email: u.email ?? null,
            emailVerified: u.emailVerified,
            disabled: u.disabled,
            createdAt: u.metadata.creationTime ? new Date(u.metadata.creationTime).toISOString() : null,
            lastSignIn: u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toISOString() : null,
            providers: u.providerData.map((p) => p.providerId),
          })
        }
        pageToken = page.pageToken
      } while (pageToken)
      return out
    },
    async listDataUids() {
      const { access_token: token } = await credential.getAccessToken()
      const res = await fetch(`${databaseURL}/users.json?shallow=true&access_token=${encodeURIComponent(token)}`)
      if (!res.ok) throw new Error(`Database listing failed (${res.status})`)
      return Object.keys((await res.json()) ?? {})
    },
    async readUserData(uid) {
      return (await db.ref(`users/${uid}`).get()).val()
    },
    async deleteData(uid) {
      await db.ref(`users/${uid}`).remove()
    },
    async deleteAuth(uid) {
      try {
        await auth.deleteUser(uid)
      } catch (err) {
        if (err.code !== 'auth/user-not-found') throw err
      }
    },
    async setDisabled(uid, disabled) {
      await auth.updateUser(uid, { disabled })
    },
  }
}

// ---------------------------------------------------------------- demo backend
function demoBackend() {
  const day = 24 * 60 * 60 * 1000
  const iso = (daysAgo) => new Date(Date.now() - daysAgo * day).toISOString()
  const blob = (n) => 'x'.repeat(n)
  const records = (count, size, ago) =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`r${i}`, { updatedAt: iso(ago + (i % 5)), ciphertext: blob(size) }]))
  const users = [
    { uid: 'demoUser0001', email: 'alex@example.com', emailVerified: true, disabled: false, createdAt: iso(210), lastSignIn: iso(0), providers: ['password'] },
    { uid: 'demoUser0002', email: 'sam@example.com', emailVerified: true, disabled: false, createdAt: iso(90), lastSignIn: iso(3), providers: ['password'] },
    { uid: 'demoUser0003', email: 'jordan@example.com', emailVerified: false, disabled: false, createdAt: iso(12), lastSignIn: iso(12), providers: ['password'] },
    { uid: 'demoUser0004', email: 'riley@example.com', emailVerified: false, disabled: true, createdAt: iso(300), lastSignIn: iso(250), providers: ['password'] },
    { uid: 'demoUser0005', email: 'casey@example.com', emailVerified: true, disabled: false, createdAt: iso(2), lastSignIn: iso(1), providers: ['password'] },
  ]
  const data = {
    demoUser0001: { items: records(140, 600, 1), instances: records(900, 420, 0), categories: records(6, 300, 30), groups: records(3, 300, 30), journals: records(160, 1800, 0), deletedItems: { a: iso(40) }, meta: { salt: 's', verifier: {}, recovery: {} } },
    demoUser0002: { items: records(40, 600, 3), instances: records(250, 420, 3), categories: records(4, 300, 20), journals: records(30, 1500, 5), meta: { salt: 's', verifier: {} } },
    demoUser0003: { items: records(4, 600, 12), instances: records(12, 420, 12), meta: { salt: 's', verifier: {} } },
    demoUser0004: { items: records(10, 600, 260), meta: { salt: 's' } },
    orphanUid0099: { items: records(5, 600, 200), meta: { salt: 's' } },
  }
  return {
    label: 'demo (fake data)',
    async listAuthUsers() {
      return users.map((u) => ({ ...u }))
    },
    async listDataUids() {
      return Object.keys(data)
    },
    async readUserData(uid) {
      return data[uid] ?? null
    },
    async deleteData(uid) {
      delete data[uid]
    },
    async deleteAuth(uid) {
      const i = users.findIndex((u) => u.uid === uid)
      if (i >= 0) users.splice(i, 1)
    },
    async setDisabled(uid, disabled) {
      const u = users.find((x) => x.uid === uid)
      if (u) u.disabled = disabled
    },
  }
}

const backend = DEMO ? demoBackend() : realBackend()

// ---------------------------------------------------------------- overview
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

async function overview() {
  const [authUsers, dataUids] = await Promise.all([backend.listAuthUsers(), backend.listDataUids()])
  const authIds = new Set(authUsers.map((u) => u.uid))
  const orphanIds = dataUids.filter((uid) => !authIds.has(uid))
  const read = async (uid) => summarizeUserData(await backend.readUserData(uid))
  const users = await mapLimit(authUsers, 5, async (u) => ({ ...u, data: await read(u.uid) }))
  const orphans = await mapLimit(orphanIds, 5, async (uid) => ({ uid, data: await read(uid) }))
  return {
    project: backend.label,
    demo: DEMO,
    generatedAt: new Date().toISOString(),
    quotaBytes: 1024 * 1024 * 1024, // the free (Spark) database storage limit, for scale
    totals: summarizeTotals(users, orphans),
    users,
    orphans,
  }
}

async function deleteUser({ uid, mode, confirm }) {
  const authUsers = await backend.listAuthUsers()
  const email = authUsers.find((u) => u.uid === uid)?.email ?? null
  const problem = checkDeleteRequest({ uid, mode, confirm }, email)
  if (problem) return { status: 400, body: { error: problem } }
  await backend.deleteData(uid)
  if (mode === 'account') await backend.deleteAuth(uid)
  audit(`DELETE ${mode === 'account' ? 'account+data' : 'data only'} uid=${uid} email=${email ?? '(none)'}`)
  return { status: 200, body: { ok: true } }
}

// ---------------------------------------------------------------- http
const allowedHosts = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`])
const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })
  res.end(type === 'application/json' ? JSON.stringify(body) : body)
}
const readBody = (req) =>
  new Promise((resolve, reject) => {
    let s = ''
    req.on('data', (c) => {
      s += c
      if (s.length > 10_000) req.destroy()
    })
    req.on('end', () => {
      try {
        resolve(s ? JSON.parse(s) : {})
      } catch (e) {
        reject(e)
      }
    })
  })

const server = http.createServer(async (req, res) => {
  try {
    if (!allowedHosts.has(req.headers.host)) return send(res, 403, { error: 'Forbidden host' })
    const url = new URL(req.url, `http://${req.headers.host}`)

    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'), 'text/html; charset=utf-8')
    }
    if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' })

    const origin = req.headers.origin
    if (origin && !allowedHosts.has(origin.replace(/^https?:\/\//, ''))) return send(res, 403, { error: 'Forbidden origin' })
    const given = Buffer.from(String(req.headers['x-admin-token'] ?? ''))
    const want = Buffer.from(TOKEN)
    if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return send(res, 401, { error: 'Missing or wrong token. Use the link printed in the terminal.' })

    if (req.method === 'GET' && url.pathname === '/api/overview') return send(res, 200, await overview())
    if (req.method === 'POST' && url.pathname === '/api/users/delete') {
      const out = await deleteUser(await readBody(req))
      return send(res, out.status, out.body)
    }
    if (req.method === 'POST' && url.pathname === '/api/users/disable') {
      const { uid, disabled } = await readBody(req)
      if (typeof uid !== 'string' || typeof disabled !== 'boolean') return send(res, 400, { error: 'Bad request' })
      await backend.setDisabled(uid, disabled)
      audit(`${disabled ? 'DISABLE' : 'ENABLE'} uid=${uid}`)
      return send(res, 200, { ok: true })
    }
    return send(res, 404, { error: 'Not found' })
  } catch (err) {
    console.error('[admin] error:', err)
    send(res, 500, { error: err?.message ?? 'Server error' })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nDayIntent admin${DEMO ? ' (DEMO - fake data)' : ''} for ${backend.label}`)
  console.log(`Open: http://127.0.0.1:${PORT}/?token=${TOKEN}\n`)
  console.log('Keep this window open while you use it. Press Ctrl+C to stop.')
})
