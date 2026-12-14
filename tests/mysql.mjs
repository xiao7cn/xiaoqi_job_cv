// Uses an isolated disposable workspace. Refuse non-loopback or non-test targets.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:' + Number(process.env.TEST_PORT) + '/cv/'
const password = readFileSync(process.env.TEST_LOGIN_FILE, 'utf8').trim()
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
})
const errors = []
async function signIn() {
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base)
  await page.getByLabel('登录密码').fill(password)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await page.locator('.hero').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('resume-ark-1')), null)
  return page
}
async function editor(page) {
  await page.getByText('编辑主简历', { exact: true }).click()
  return page.getByLabel('姓名', { exact: true })
}
try {
  assert.equal((await fetch(base + 'api/workspace')).status, 401)
  const a = await signIn()
  const prior = await (await a.request.get(base + 'api/workspace')).json()
  assert(
    !prior.db || prior.db.cells['info.name']?.zh?.startsWith('集成测试'),
    'Requires a disposable empty DB',
  )
  const name = await editor(a)
  const stamp = '集成测试' + Date.now()
  await name.fill(stamp)
  await a.getByText('已保存到 MySQL', { exact: true }).waitFor()
  const b = await signIn()
  const copy = await editor(b)
  assert.equal(await copy.inputValue(), stamp)
  await name.fill(stamp + '甲')
  await a.getByText('已保存到 MySQL', { exact: true }).waitFor()
  await copy.fill(stamp + '乙')
  await b.locator('.remote-warning').filter({ hasText: '其他页面' }).waitFor()
  const latest = await (await a.request.get(base + 'api/workspace')).json()
  assert.equal(latest.db.cells['info.name'].zh, stamp + '甲')
  assert.equal((await a.request.put(base + 'api/workspace', { data: latest })).status(), 403)
  await a.getByText('数据设置', { exact: true }).first().click()
  await a.getByRole('button', { name: '退出登录' }).click()
  await a.getByLabel('登录密码').waitFor()
  assert.equal((await a.request.get(base + 'api/workspace')).status(), 401)
  assert.deepEqual(errors, [])
  console.log('MySQL auth, save, independent browser, stale write, origin check and logout passed')
} finally {
  await browser.close()
}
