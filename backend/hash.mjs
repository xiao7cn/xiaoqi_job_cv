import { randomBytes, scryptSync } from 'node:crypto'
let password = ''
process.stdin.setEncoding('utf8')
for await (const chunk of process.stdin) password += chunk
password = password.replace(/\r?\n$/, '')
if (password.length < 12 || Buffer.byteLength(password) > 300)
  throw Error('Login password must be 12 to 300 bytes')
const salt = randomBytes(16).toString('hex')
console.log(salt + ':' + scryptSync(password, salt, 32).toString('hex'))
