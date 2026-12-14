import assert from 'node:assert/strict'
import { page, browser } from './browser.mjs'
import { apply } from '../extension/apply.js'
import { unzipSync, zipSync, strToU8 } from 'fflate'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const temp = mkdtempSync(join(tmpdir(), 'ark-test-'))
const errors = []
page.on('pageerror', (e) => errors.push(e))
const click = async (s) => page.getByText(s, { exact: true }).first().click()
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('resume-ark-1')))
const enough = async () =>
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
try {
  await enough()
  const card = page.locator('.card').first()
  const first = (await state()).versions[0]
  await card.locator('.stage').click()
  assert.equal(await page.locator('.heading h1').innerText(), first.name)
  assert.equal(await page.locator('.previewbody').count(), 0)
  await page.getByRole('button', { name: '预览与导出', exact: true }).click()
  assert.equal(await page.locator('.previewbody .title').innerText(), first.over['info.title'].zh)
  await page.keyboard.press('Escape')
  await page.locator('.back').click()
  await card.locator('.star').click()
  assert.equal((await state()).versions[0].star, !first.star)
  await card.locator('.star').click()
  await card.locator('.more').click()
  await card.locator('.dropdown').getByText('预览与导出').click()
  await page.locator('.previewbody').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '列表', exact: true }).click()
  await page.setViewportSize({ width: 375, height: 820 })
  await card.locator('.sub').click()
  assert.equal(await page.locator('.heading h1').innerText(), first.name)
  assert(await page.getByRole('button', { name: '预览与导出' }).isVisible())
  await page.locator('.back').click()
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.getByRole('button', { name: '网格', exact: true }).click()
  await card.getByRole('button', { name: '编辑 ' + first.name, exact: true }).press('Enter')
  await page.locator('.editor').waitFor()
  await page.locator('.back').click()
  console.log('Card, mobile list, keyboard edit, preview, favorite and menu passed')
  await click('编辑主简历')
  await page.getByLabel('所在地', { exact: true }).fill('深圳')
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('resume-ark-1')).cells['info.city'].en === 'Shenzhen',
    null,
    { timeout: 4500 },
  )
  await page.locator('.sectionnav button').filter({ hasText: '项目经历' }).click()
  await page.locator('.back').click()
  await page.locator('.heading .primary').click()
  await page.getByPlaceholder('例如：高级后端工程师').fill('测试岗位')
  await click('创建并编辑')
  await page.getByLabel('求职意向', { exact: true }).fill('独立职位')
  await page.locator('.sectionnav button').filter({ hasText: '项目经历' }).click()
  await page.getByTitle('下移').first().click()
  await page.getByTitle('隐藏此项').first().click()
  await page.reload()
  const d = await state(),
    v = d.versions[0]
  assert.equal(v.name, '测试岗位')
  assert.equal(v.over['info.title'].zh, '独立职位')
  assert.equal(v.hidden.length, 1)
  assert.equal(d.cells['info.title'].zh, '技术负责人')
  await click('预览')
  await page.locator('.previewbar select').selectOption('hk')
  if (await page.locator('.notice').count()) await click('同步译文')
  await page.locator('.notice').waitFor({ state: 'hidden' })
  await page.locator('.previewbar select').selectOption('en')
  assert.match(await page.locator('.previewbody').innerText(), /Shenzhen/)
  await page.locator('.previewbar select').selectOption('zh')
  const file = join(temp, 'resume.pdf')
  await page.pdf({ path: file, preferCSSPageSize: true })
  const text = execFileSync('pdftotext', [file, '-']).toString()
  assert.match(text, /陈远航/)
  assert.match(text, /实时风险决策引擎/)
  assert(!text.includes('我的简历'))
  await page.keyboard.press('Escape')
  await click('导入简历')
  const upload = page.locator('.uploader input')
  await upload.setInputFiles(file)
  await page.waitForFunction(() => document.querySelector('textarea').value.includes('陈远航'))
  const doc = zipSync({
    'word/document.xml': strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>测试用户</w:t></w:r></w:p></w:body></w:document>',
    ),
  })
  await upload.setInputFiles({
    name: 'test.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(doc),
  })
  await page.waitForFunction(() => document.querySelector('textarea').value.includes('测试用户'))
  await page.locator('textarea').fill('测试用户\n个人简介\n这是新简历')
  await click('核对识别结果')
  await click('确认导入')
  await page.getByLabel('电子邮箱', { exact: true }).fill('test@example.com')
  await page.setViewportSize({ width: 375, height: 800 })
  await enough()
  await page.locator('.back').click()
  await enough()
  await page.getByLabel('切换侧栏').click()
  await click('投递中心')
  await page.locator('summary').click()
  const extension = page.waitForEvent('download')
  await page.locator('.jobhelp a[download]').click()
  const zip = unzipSync(readFileSync(await (await extension).path()))
  assert.ok(zip['manifest.json'] && zip['apply.js'])
  await click('添加职位')
  await page.getByLabel('公司').fill('测试公司')
  await page.getByLabel('职位名称').fill('技术主管')
  await page.getByLabel('职位链接').fill('https://www.zhipin.com/job_detail/1.html')
  await click('保存职位')
  await enough()
  const grab = page.waitForEvent('download')
  await click('下载投递任务')
  const task = await grab
  assert(task.suggestedFilename().endsWith('.ark.json'))
  assert.equal((await state()).jobs.length, 1)
  console.log(
    'Workspace, translation, PDF print, PDF/DOCX import, responsive layout, job export passed',
  )
  const mock = await browser.newPage()
  await mock.route('**/*', (r) =>
    r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<form><input name="email" required><input type="file" accept=".pdf"><button type="button" onclick="this.textContent=123">Submit application</button></form>',
    }),
  )
  const invoke = async (t) =>
    mock.evaluate(
      '(' + apply.toString() + ')(' + JSON.stringify(t) + ', {name:"test.pdf",data:"YQ=="}, true)',
    )
  for (const [site, host] of Object.entries({
    猎聘: 'www.liepin.com',
    'JobsDB 香港': 'hk.jobsdb.com',
    CTgoodjobs: 'www.ctgoodjobs.hk',
    BOSS直聘: 'www.zhipin.com',
  })) {
    const url = 'https://' + host + '/job/42'
    await mock.goto(url)
    assert.match(await invoke({ site, url: url + '0' }), /不匹配/)
    assert.equal(await mock.locator('button').innerText(), 'Submit application')
    assert.match(await invoke({ site, url, email: 'test@example.com' }), /已点击提交/)
    assert.equal(await mock.locator('button').innerText(), '123')
    assert.equal(await mock.locator('[name=email]').inputValue(), 'test@example.com')
    assert.match(await invoke({ site, url }), /已尝试/)
  }
  await mock.unrouteAll()
  const url = 'https://www.zhipin.com/job_detail/123.html'
  await mock.route('**/*', (r) =>
    r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<button onclick="this.textContent=123">立即沟通</button>',
    }),
  )
  await mock.goto(url)
  assert.equal(await mock.locator('button').innerText(), '立即沟通')
  assert.match(await invoke({ site: 'BOSS直聘', url }), /沟通/)
  assert.equal(await mock.locator('button').innerText(), '123')
  console.log('Four simulated domain flows and BOSS contact entry passed')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
