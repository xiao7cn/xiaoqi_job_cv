import { createServer } from 'node:http'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import mysql from 'mysql2/promise'
import { parseBackup } from '../src/model.ts'

const env = process.env
const port = Number(env.ARK_PORT)
const origin = env.ARK_ORIGIN
const secure = origin?.startsWith('https://')
if (
  !Number.isInteger(port) ||
  port < 1024 ||
  port > 65535 ||
  (!secure && origin !== 'http://127.0.0.1:' + port) ||
  new URL(origin).origin !== origin ||
  !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(env.ARK_LOGIN_HASH || '') ||
  !env.ARK_DB_USER ||
  !env.ARK_DB_PASSWORD ||
  !env.ARK_DB_NAME
) {
  throw Error('Missing or invalid Resume Ark settings')
}
const [salt, hash] = env.ARK_LOGIN_HASH.split(':')
const pool = mysql.createPool({
  host: '127.0.0.1',
  port: Number(env.ARK_DB_PORT || 3306),
  socketPath: env.ARK_DB_SOCKET || undefined,
  user: env.ARK_DB_USER,
  password: env.ARK_DB_PASSWORD,
  database: env.ARK_DB_NAME,
  charset: 'utf8mb4',
  connectionLimit: 4,
  queueLimit: 20,
  connectTimeout: 5000,
  jsonStrings: true,
})
const sessions = new Map()
const sessionTTL = 12 * 3600
const cookieName = secure ? '__Secure-resumeArk' : 'resumeArk'
const cookie = (id, age) =>
  cookieName +
  '=' +
  id +
  '; Path=/cv/; HttpOnly; SameSite=Strict; Max-Age=' +
  age +
  (secure ? '; Secure' : '')
let attempts = []
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.zip': 'application/zip',
  '.woff2': 'font/woff2',
}
function reply(res, status, value = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}
async function body(req, limit) {
  let bytes = 0
  const pieces = []
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > limit) throw Object.assign(Error(), { status: 413 })
    pieces.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(pieces).toString('utf8'))
  } catch {
    throw Object.assign(Error(), { status: 400 })
  }
}

async function handle(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  )
  const path = req.url.split('?')[0]
  const method = req.method
  if (path === '/cv/api/health' && method === 'GET') {
    const [rows] = await pool.execute('SELECT revision FROM ark_workspace WHERE owner_id=1')
    return reply(res, rows.length ? 200 : 503, { ready: !!rows.length })
  }
  if (!path.startsWith('/cv/api/')) {
    if (
      !['GET', 'HEAD'].includes(method) ||
      !/^\/cv\/(?:index\.html|logo\.svg|sky\.svg|resume-ark-extension\.zip|assets\/[a-zA-Z0-9_.-]+)?$/.test(
        path,
      )
    )
      return reply(res, 404)
    const file = path.slice(4) || 'index.html'
    const type = mime[extname(file)]
    if (!type) return reply(res, 404)
    const bytes = await readFile(new URL('../web/' + file, import.meta.url))
    res.writeHead(200, { 'Content-Type': type })
    return res.end(bytes)
  }
  if (
    method !== 'GET' &&
    (req.headers.origin !== origin ||
      req.headers['content-type']?.split(';')[0] !== 'application/json')
  )
    return reply(res, 403)
  const token = req.headers.cookie
    ?.split('; ')
    .find((x) => x.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1)
  const now = Date.now()
  for (const [id, expiry] of sessions) if (expiry <= now) sessions.delete(id)
  if (path === '/cv/api/login' && method === 'POST') {
    attempts = attempts.filter((t) => now - t < 60000)
    if (attempts.length >= 10) return reply(res, 429)
    attempts.push(now)
    const password = (await body(req, 2048))?.password
    if (
      typeof password !== 'string' ||
      !timingSafeEqual(Buffer.from(hash, 'hex'), await promisify(scrypt)(password, salt, 32))
    )
      return reply(res, 401)
    sessions.delete(token)
    if (sessions.size >= 20) sessions.delete(sessions.keys().next().value)
    const id = randomBytes(32).toString('hex')
    sessions.set(id, now + sessionTTL * 1000)
    res.setHeader('Set-Cookie', cookie(id, sessionTTL))
    return reply(res, 200)
  }
  if (path === '/cv/api/logout' && method === 'POST') {
    sessions.delete(token)
    res.setHeader('Set-Cookie', cookie('', 0))
    return reply(res, 200)
  }
  if (!sessions.has(token)) return reply(res, 401)
  if (path !== '/cv/api/workspace') return reply(res, 404)
  if (method === 'GET') {
    const [rows] = await pool.execute(
      'SELECT revision,document FROM ark_workspace WHERE owner_id=1',
    )
    if (!rows.length) return reply(res, 503)
    const { revision, document } = rows[0]
    return reply(res, 200, { revision, db: document === null ? null : JSON.parse(document) })
  }
  if (method === 'PUT') {
    const input = await body(req, 8 * 1024 * 1024)
    if (!Number.isSafeInteger(input?.revision) || input.revision < 0) return reply(res, 400)
    let db
    try {
      db = parseBackup(JSON.stringify(input.db))
    } catch {
      return reply(res, 422)
    }
    const [update] = await pool.execute(
      'UPDATE ark_workspace SET document=?, revision=revision+1 WHERE owner_id=1 AND revision=?',
      [JSON.stringify(db), input.revision],
    )
    if (!update.affectedRows) return reply(res, 409)
    return reply(res, 200, { revision: input.revision + 1 })
  }
  return reply(res, 405)
}
const server = createServer((req, res) =>
  handle(req, res).catch((err) => {
    if (res.headersSent) return res.destroy()
    if (!err.status && err.code !== 'ENOENT') console.error('Request failed', err.code || 'unknown')
    reply(res, err.status || (err.code === 'ENOENT' ? 404 : 503))
  }),
)
server.requestTimeout = 30000
server.listen(port, '127.0.0.1', () => console.log('Resume Ark listening on loopback port', port))
process.on('SIGTERM', () => server.close(() => pool.end()))
