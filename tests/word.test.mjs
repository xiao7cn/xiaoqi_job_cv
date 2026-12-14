import test from 'node:test'
import assert from 'node:assert/strict'
import { createWord } from '../src/word.ts'
import { demo } from '../src/demo.ts'
import { parseBackup, ordered } from '../src/model.ts'
import { templates, templateOf } from '../src/design.ts'
import { unzipSync, strFromU8 } from 'fflate'
import mammoth from 'mammoth'
import { execFileSync } from 'node:child_process'
function contents(bytes) {
  return strFromU8(bytes)
}
test('all Word templates contain one language per document, editable tables, emphasis and numbered lists', async () => {
  for (const t of templates) {
    const d = demo(),
      v = d.versions[0]
    v.template = t.id
    d.cells['summary.desc'] = {
      zh: '- **架构能力**\n- 团队管理',
      en: '- **Architecture**\n- Team leadership',
    }
    d.cells['strength.desc'] = { zh: '1. 可靠\n2. 高效', en: '1. Reliable\n2. Efficient' }
    const hidden = ordered(d, v, 'project')[0]
    v.hidden.push(hidden.id)
    for (const lang of ['zh', 'en']) {
      const bytes = Buffer.from(await (await createWord(d, v, lang)).arrayBuffer()),
        files = unzipSync(bytes)
      const xml = contents(files['word/document.xml'])
      execFileSync(
        'python3',
        ['-c', 'import sys,xml.etree.ElementTree as E;E.fromstring(sys.stdin.read())'],
        { input: xml },
      )
      const { value: text } = await mammoth.extractRawText({ buffer: bytes })
      for (const [zh, en] of [
        ['陈远航', 'Ethan Chen'],
        ['架构能力', 'Architecture'],
        ['可靠', 'Reliable'],
        ['首席技术官', 'Chief Technology Officer'],
      ]) {
        assert.equal(text.includes(zh), lang === 'zh', t.id + ' ' + lang + ' ' + zh)
        assert.equal(text.includes(en), lang === 'en', t.id + ' ' + lang + ' ' + en)
      }
      assert(!text.includes('**'))
      assert(!text.includes(d.cells[hidden.id + '.project'][lang]))
      assert(xml.includes('<w:b/>'))
      assert.match(xml, /<w:numPr>/)
      const grid = xml.match(/<w:tblGrid>.*?<\/w:tblGrid>/g)
      assert(grid.length > 2)
      assert(grid.every((x) => (x.match(/<w:gridCol /g) || []).length === 1))
      assert.equal(
        contents(files['docProps/core.xml']).includes(lang === 'en' ? t.id : t.name),
        true,
      )
    }
  }
})
test('single-language Word and template inheritance, backup compatibility', async () => {
  const d = demo(),
    v = d.versions[0]
  d.template = 'minimal'
  assert.equal(templateOf(d, v), 'minimal')
  v.template = 'executive'
  assert.equal(templateOf(d, v), 'executive')
  assert.equal(parseBackup(JSON.stringify(d)).template, 'minimal')
  const old = demo()
  assert.doesNotThrow(() => parseBackup(JSON.stringify(old)))
  assert.throws(() => parseBackup(JSON.stringify({ ...d, template: 'bad' })))
  const buffer = Buffer.from(await (await createWord(d, v, 'en')).arrayBuffer())
  const { value } = await mammoth.extractRawText({ buffer })
  assert(value.includes('Ethan Chen'))
  assert(!value.includes('陈远航'))
  const xml = contents(unzipSync(buffer)['word/document.xml'])
  assert(
    xml
      .match(/<w:tblGrid>.*?<\/w:tblGrid>/g)
      .every((x) => (x.match(/<w:gridCol /g) || []).length === 1),
  )
})
