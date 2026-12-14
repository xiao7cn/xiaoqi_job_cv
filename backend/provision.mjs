import mysql from 'mysql2/promise'
import { randomBytes, scryptSync } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'

const domain = process.env.ARK_DOMAIN
if (!domain || !/^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$/.test(domain))
  throw Error('Set ARK_DOMAIN to the site hostname')
const config = process.argv[2]
if (!config || existsSync(config)) throw Error('Config already exists or path not set')
const socketPath = process.env.ARK_DB_SOCKET
const port = Number(process.env.ARK_DB_PORT || 3306)
const dbName = process.env.ARK_DB_NAME || 'resume_ark'
if (!/^[a-z0-9_]+$/.test(dbName) || (socketPath && !/^\/[\w./-]+$/.test(socketPath)))
  throw Error('Invalid database settings')
const [adminPassword, login] = readFileSync(0, 'utf8').split('\n')
if (!login || login.length < 12 || Buffer.byteLength(login) > 300 || adminPassword === login)
  throw Error('Choose an independent 12+ character login password.')
const salt = randomBytes(16).toString('hex')
const hash = salt + ':' + scryptSync(login, salt, 32).toString('hex')
const user = 'ark_' + randomBytes(6).toString('hex')
const secret = 'Ark!9' + randomBytes(24).toString('hex')
const address = { host: '127.0.0.1', port, socketPath }
const listener = createServer()
await new Promise((resolve, reject) =>
  listener.once('error', reject).listen(0, '127.0.0.1', resolve),
)
const backendPort = listener.address().port
const settings = [
  'ARK_ORIGIN=https://' + domain,
  'ARK_PORT=' + backendPort,
  'ARK_LOGIN_HASH=' + hash,
  'ARK_DB_NAME=' + dbName,
  'ARK_DB_USER=' + user,
  'ARK_DB_PASSWORD=' + secret,
  'ARK_DB_PORT=' + port,
  socketPath ? 'ARK_DB_SOCKET=' + socketPath : '',
]
let admin
try {
  admin = await mysql.createConnection({ ...address, user: 'root', password: adminPassword })
  // A pre-existing database without our config may belong to another application.
  await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [dbName])
  await admin.query('USE ??', [dbName])
  for (const sql of readFileSync(new URL('schema.sql', import.meta.url), 'utf8').split(';')) {
    if (sql.trim()) await admin.query(sql)
  }
  const account = socketPath ? 'localhost' : '127.0.0.1'
  await admin.query('CREATE USER ?@? IDENTIFIED BY ?', [user, account, secret])
  await admin.query('GRANT SELECT, UPDATE ON ??.ark_workspace TO ?@?', [dbName, user, account])
  const app = await mysql.createConnection({ ...address, user, password: secret, database: dbName })
  await app.execute('SELECT revision FROM ark_workspace WHERE owner_id=1')
  await app.end()
  writeFileSync(config, settings.join('\n') + '\n', { mode: 0o600, flag: 'wx' })
  console.log('MySQL 初始化完成。已分配本机端口 ' + backendPort)
} catch (error) {
  console.error('MySQL 初始化失败，错误代码', error.code || 'unknown')
  process.exitCode = 1
} finally {
  listener.close()
  await admin?.end()
}
