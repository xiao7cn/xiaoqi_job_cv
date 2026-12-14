import assert from 'node:assert/strict'
import { page, browser } from './browser.mjs'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { unzipSync, strFromU8 } from 'fflate'
const dir = mkdtempSync(join(tmpdir(), 'ark-design-'))
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('resume-ark-1')))
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  await page.getByText('编辑主简历', { exact: true }).click()
  for (const b of await page.locator('.sectionnav button').all()) {
    await b.click()
    for (const pair of await page.locator('.field-pair').all()) {
      const left = await pair.locator('.chinese-field').boundingBox(),
        right = await pair.locator('.english-field').boundingBox()
      assert(Math.abs(left.y - right.y) < 2)
      assert(left.x + left.width <= right.x)
      const a = await pair
          .locator('.chinese-field')
          .locator('input,textarea')
          .first()
          .boundingBox(),
        b = await pair.locator('.english-field').locator('input,textarea').first().boundingBox()
      assert(Math.abs(a.y - b.y) < 2)
    }
  }
  await page.getByText('简历美化', { exact: true }).first().click()
  const picker = page.locator('.language-picker')
  const switchLanguage = (name) => picker.getByRole('button', { name, exact: true }).click()
  assert.equal(await picker.locator('[aria-pressed=true]').innerText(), '简体中文')
  assert.equal(await page.locator('.template-card').count(), 4)
  await page.evaluate(() => {
    window.print = () => {
      window.__filename = document.title
      window.__print = document.querySelector('.previewbody .paper')?.lang
    }
  })
  const languages = [
    ['zh', '简体中文', 'zh-CN', '陈远航', '上海交通大学'],
    ['en', 'English', 'en', 'Ethan Chen', 'Shanghai Jiao Tong University'],
  ]
  for (const id of ['modern', 'executive', 'editorial', 'minimal']) {
    const button = page.locator('.template-card').filter({ has: page.locator('.resume-' + id) })
    await button.click()
    assert.equal((await state()).template, id)
    for (const [lang, label, locale] of languages) {
      await switchLanguage(label)
      const checkLanguage = (text) => {
        for (const [code, , , name, school] of languages) {
          for (const token of [name, school])
            assert.equal(
              text.replace(/\s+/g, ' ').includes(token),
              code === lang,
              id + ' ' + lang + ' ' + token,
            )
        }
      }
      const papers = page.locator('.beautify-layout .paper')
      assert.equal(await papers.count(), 5)
      for (const paper of await papers.all()) {
        assert.equal(await paper.getAttribute('lang'), locale)
        assert.equal(await paper.locator('.resume-profile').count(), 1)
        assert(
          await paper.locator('.resume-ornament').evaluate(async (image) => {
            await image.decode()
            return (
              image.naturalWidth > 0 &&
              image.getBoundingClientRect().left >=
                image.parentElement.querySelector('h1').getBoundingClientRect().right - 1
            )
          }),
        )
        checkLanguage(await paper.innerText())
        assert(
          (await paper.locator('.skill-list').innerText()).includes(
            lang === 'en' ? 'Advanced · 8 years' : '精通 · 8 年',
          ),
        )
      }
      const grab = page.waitForEvent('download', { timeout: 20000 })
      await page.getByRole('button', { name: '导出 Word', exact: true }).click()
      const doc = await grab
      assert(doc.suggestedFilename().endsWith('-' + lang + '.docx'))
      const bytes = readFileSync(await doc.path()),
        parts = unzipSync(bytes),
        xml = strFromU8(parts['word/document.xml'])
      const drawing = Object.keys(parts).find(
        (path) => path.startsWith('word/media/') && path.endsWith('.png'),
      )
      assert(drawing && parts[drawing].length > 500)
      assert(xml.includes('<wp:anchor'))
      checkLanguage(xml)
      assert(xml.includes(lang === 'en' ? 'Advanced · 8 years' : '精通 · 8 年'))
      await page.evaluate(() => {
        window.__print = undefined
      })
      await page.getByRole('button', { name: '导出 PDF', exact: true }).click()
      await page.waitForFunction((arg) => window.__print === arg, locale)
      assert.equal(
        await page.evaluate(() => window.__filename),
        doc.suggestedFilename().slice(0, -5),
      )
      const pdf = join(dir, id + '-' + lang + '.pdf')
      await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true })
      const text = execFileSync('pdftotext', ['-layout', pdf, '-']).toString()
      checkLanguage(text)
      assert(
        text.replace(/\s+/g, ' ').includes(lang === 'en' ? 'Advanced · 8 years' : '精通 · 8 年'),
      )
      assert(!text.includes('精选模板'))
      await page.keyboard.press('Escape')
    }
  }
  await page.screenshot({ path: '/tmp/ark-beautify-final.png', fullPage: true })
  const version = (await state()).versions[0]
  await page.getByLabel('目标简历').selectOption(version.id)
  await page
    .locator('.template-card')
    .filter({ has: page.locator('.resume-executive') })
    .click()
  assert.equal((await state()).template, 'minimal')
  assert.equal((await state()).versions[0].template, 'executive')
  await page.reload()
  await page.getByText('简历美化', { exact: true }).first().click()
  await page.getByLabel('目标简历').selectOption(version.id)
  assert.equal(await page.locator('.design-preview .resume-executive').count(), 1)
  await switchLanguage('English')
  assert(!(await page.locator('.design-preview').innerText()).includes('陈远航'))
  await switchLanguage('简体中文')
  await page.setViewportSize({ width: 375, height: 820 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const visible = await page.locator('.design-preview .resume-profile').all()
  assert.equal(visible.length, 1)
  const profile = await visible[0].boundingBox()
  assert(profile.x >= 0 && profile.x + profile.width <= 375)
  await page.screenshot({ path: '/tmp/ark-beautify-mobile.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 960 })
  // Multi-page content must remain selectable and complete in printed PDF.
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('resume-ark-1'))
    d.cells['summary.desc'] = {
      zh: Array.from({ length: 80 }, (_, i) => '中文长段落 ' + i).join('\n'),
      en: Array.from({ length: 80 }, (_, i) => 'English long paragraph ' + i).join('\n'),
    }
    localStorage.setItem('resume-ark-1', JSON.stringify(d))
  })
  await page.reload()
  await page.getByText('预览', { exact: true }).click()
  for (const [lang, , , , school] of languages) {
    await page.locator('.previewbar select').selectOption(lang)
    const long = join(dir, 'long-' + lang + '.pdf')
    await page.pdf({ path: long, preferCSSPageSize: true })
    const text = execFileSync('pdftotext', [long, '-']).toString()
    assert.equal(text.includes('中文长段落 79'), lang === 'zh')
    assert.equal(text.includes('English long paragraph 79'), lang === 'en')
    assert(text.replace(/\s+/g, ' ').includes(school))
    assert(text.split('\f').length > 2)
  }
  assert.deepEqual(errors, [])
  console.log(
    'Bilingual editing, single-language previews and exports for four templates, persistent per-version design, DOCX downloads, PDF export and long-document pagination passed',
  )
} finally {
  await browser.close()
}
