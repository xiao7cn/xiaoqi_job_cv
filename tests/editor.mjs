import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { page, browser } from './browser.mjs'
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('resume-ark-1')))
const section = (name) => page.locator('.sectionnav button').filter({ hasText: name }).click()
const arrow = (label) =>
  page.getByRole('button', { name: '将' + label + '翻译为英文', exact: true })
const undo = page.getByRole('button', { name: '撤销翻译', exact: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  assert.equal(await page.getByText('翻译管理', { exact: true }).count(), 0)
  await page.getByText('编辑主简历', { exact: true }).click()
  assert.equal(await page.locator('.translate-field').count(), 3)
  const cityEnglish = page.getByLabel('所在地（英文）', { exact: true })
  await cityEnglish.fill('Shanghai, China')
  const info = await state()
  await arrow('所在地').click()
  assert.equal(await cityEnglish.inputValue(), 'Shanghai')
  const expected = structuredClone(info.cells)
  expected['info.city'].en = 'Shanghai'
  assert.deepEqual((await state()).cells, expected)
  await undo.click()
  assert.deepEqual((await state()).cells, info.cells)
  await page.locator('.shortcut').first().click()
  await arrow('所在地').click()
  assert.deepEqual((await state()).cells, info.cells)
  assert.equal((await state()).versions[0].over['info.city'].en, 'Shanghai')
  await undo.click()
  assert.deepEqual((await state()).versions[0].over, info.versions[0].over)
  await page.reload()
  await page.getByText('编辑主简历', { exact: true }).click()
  await section('项目经历')
  const first = page.locator('.block').first()
  const select = first.getByRole('combobox', { name: '从工作经历选择公司' })
  const before = await state()
  const work = before.rows.find((x) => x.g === 'work')
  const project = before.rows.find((x) => x.g === 'project')
  const company = before.cells[work.id + '.company']
  await select.selectOption(company.zh)
  assert.deepEqual((await state()).cells[project.id + '.company'], company)
  await first.getByLabel('公司名称', { exact: true }).fill('自定义公司')
  assert.equal((await state()).cells[project.id + '.company'].zh, '自定义公司')
  await first.getByLabel('公司名称（英文）', { exact: true }).fill('Custom Company')
  await page.evaluate(() =>
    Object.defineProperty(window, 'Translator', { configurable: true, value: undefined }),
  )
  await arrow('公司名称').first().click()
  await page.locator('.toast').filter({ hasText: '当前浏览器没有本地英译模型' }).waitFor()
  assert.equal(
    await first.getByLabel('公司名称（英文）', { exact: true }).inputValue(),
    'Custom Company',
  )
  await section('个人简介')
  const area = page.getByLabel('个人简介', { exact: true })
  await area.fill('架构设计\n团队管理')
  await area.evaluate((el) => {
    el.focus()
    el.setSelectionRange(0, 4)
  })
  await page
    .getByRole('toolbar', { name: '个人简介排版' })
    .getByRole('button', { name: '加粗', exact: true })
    .click()
  assert.equal(await area.inputValue(), '**架构设计**\n团队管理')
  await area.evaluate((el) => {
    el.focus()
    el.setSelectionRange(0, el.value.length)
  })
  await page
    .getByRole('toolbar', { name: '个人简介排版' })
    .getByRole('button', { name: '无序列表', exact: true })
    .click()
  assert.equal(await page.locator('.richpreview').first().locator('li').count(), 2)
  await page
    .getByLabel('个人简介（英文）', { exact: true })
    .fill('- **Architecture**\n- Team leadership')
  await section('个人优势')
  const strength = page.getByLabel('个人优势', { exact: true })
  await strength.fill('可靠\n高效')
  await strength.evaluate((el) => {
    el.focus()
    el.setSelectionRange(0, el.value.length)
  })
  await page
    .getByRole('toolbar', { name: '个人优势排版' })
    .getByRole('button', { name: '有序列表', exact: true })
    .click()
  assert.equal(await page.locator('.richpreview').first().locator('ol li').count(), 2)
  await page.getByLabel('个人优势（英文）', { exact: true }).fill('1. Reliable\n2. Efficient')
  await section('基本信息')
  await page.getByLabel('所在地', { exact: true }).fill('深圳')
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('resume-ark-1')).cells['info.city'].en === 'Shenzhen',
  )
  await page.getByLabel('所在地（英文）', { exact: true }).fill('Shenzhen, China (manual)')
  await page.waitForTimeout(1200)
  assert.equal((await state()).cells['info.city'].en, 'Shenzhen, China (manual)')
  await page.getByLabel('所在地', { exact: true }).fill('北京')
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('resume-ark-1')).cells['info.city'].en === 'Beijing',
  )
  await page.reload()
  await page.getByText('预览', { exact: true }).click()
  assert.equal(await page.locator('.previewbody .entry[lang="zh-CN"] .richtext ul li').count(), 2)
  assert.equal(
    await page.locator('.previewbody .entry[lang="zh-CN"] .richtext b').innerText(),
    '架构设计',
  )
  assert.equal(await page.locator('.previewbody .entry[lang="zh-CN"] .richtext ol li').count(), 2)
  await page.pdf({ path: '/tmp/ark-rich.pdf', preferCSSPageSize: true })
  const printed = execFileSync('pdftotext', ['/tmp/ark-rich.pdf', '-']).toString()
  assert.match(printed, /架构设计/)
  assert(!printed.includes('**'))
  await page.locator('.previewbar select').selectOption('en')
  assert.equal(await page.locator('.previewbody .richtext b').innerText(), 'Architecture')
  await page.keyboard.press('Escape')
  await page.getByText('编辑主简历', { exact: true }).click()
  await section('个人简介')
  await page.setViewportSize({ width: 375, height: 820 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.screenshot({ path: '/tmp/ark-editor-mobile.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.screenshot({ path: '/tmp/ark-editor-desktop.png', fullPage: true })
  assert.deepEqual(errors, [])
  console.log(
    'Company selection/free entry, text formatting, inline English editing, persistence, mobile and preview passed',
  )
  // Deterministic local model for synchronization/race tests. No external data requests.
  await page.addInitScript(() => {
    window.translated = []
    Object.defineProperty(window, 'Translator', {
      configurable: true,
      value: {
        availability: async () => 'available',
        create: async () => ({
          translate: async (s) => {
            window.translated.push(s)
            await new Promise((r) => setTimeout(r, 250))
            return 'EN ' + s
          },
          destroy() {},
        }),
      },
    })
  })
  await page.reload()
  await page.getByText('编辑主简历', { exact: true }).click()
  await section('个人简介')
  const zh = page.getByLabel('个人简介', { exact: true }),
    en = page.getByLabel('个人简介（英文）', { exact: true })
  await zh.fill('')
  assert(await arrow('个人简介').isDisabled())
  await zh.fill('- **架构**\n- 管理')
  await arrow('个人简介').click()
  assert(await arrow('个人简介').isDisabled())
  await page.waitForFunction(
    () => document.querySelector('.english-field textarea').value === '- **EN 架构**\n- EN 管理',
  )
  assert.deepEqual(await page.evaluate(() => window.translated), ['架构', '管理'])
  await arrow('个人简介').click()
  await en.fill('Hand-written English')
  await page.waitForTimeout(450)
  assert.equal(await en.inputValue(), 'Hand-written English')
  await arrow('个人简介').click()
  await zh.fill('改写后的简介')
  await page.waitForTimeout(450)
  assert.equal(await en.inputValue(), '')
  await page.waitForFunction(
    () => document.querySelector('.english-field textarea').value === 'EN 改写后的简介',
  )
  await page.getByLabel('简历语言').selectOption('hk')
  await page.getByLabel('个人简介（繁体）', { exact: true }).fill('繁體簡介')
  await arrow('个人简介').click()
  await page.waitForFunction(
    () => document.querySelector('.english-field textarea').value === 'EN 繁體簡介',
  )
  await undo.click()
  assert.equal(await en.inputValue(), 'EN 改写后的简介')
  await page.getByLabel('简历语言').selectOption('zh')
  console.log(
    'Single field translation, undo, version isolation, unavailable model, formatting and in-flight edit protection passed',
  )
  await zh.fill('- **新内容**\n- 项目介绍')
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem('resume-ark-1')).cells['summary.desc'].en ===
      '- **EN 新内容**\n- EN 项目介绍',
  )
  await zh.fill('第一稿')
  await page.waitForTimeout(950)
  await en.fill('Hand reviewed while translation is running')
  await page.waitForTimeout(700)
  assert.equal(
    (await state()).cells['summary.desc'].en,
    'Hand reviewed while translation is running',
  )
  await zh.fill('较旧原文')
  await page.waitForTimeout(950)
  await zh.fill('最终原文')
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem('resume-ark-1')).cells['summary.desc'].en === 'EN 最终原文',
  )
  assert.equal((await state()).cells['summary.desc'].zh, '最终原文')
  console.log(
    'Automatic English, formatting preservation, manual-edit race and source-edit race passed',
  )
} finally {
  await browser.close()
}
