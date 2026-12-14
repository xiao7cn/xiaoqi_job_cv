import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.ts'
import {
  getCell,
  change,
  pending,
  move,
  ordered,
  version,
  parseBackup,
  validUrl,
  removeRow,
} from '../src/model.ts'
import { parseText, alignEnglish } from '../src/import.ts'
test('overrides survive master changes, stale translations are cleared, copies are independent', () => {
  const d = demo(),
    v = d.versions[0],
    k = 'summary.desc'
  assert.equal(pending(d, v, 'en').length, 0)
  change(d, v, k, 'zh', '版本内容')
  change(d, v, k, 'en', 'Role content')
  change(d, undefined, k, 'zh', '主简历内容')
  assert.equal(getCell(d, v, k).en, 'Role content')
  assert.deepEqual(
    pending(d, d.versions[1], 'en').map((x) => x.k),
    [k],
  )
  const copy = version('Copy', 2, v)
  change(d, v, k, 'zh', '版本二')
  assert.equal(getCell(d, v, k).en, undefined)
  assert.equal(getCell(d, copy, k).en, 'Role content')
})
test('reorder/hide are local, master deletes clean references', () => {
  const d = demo(),
    v = d.versions[0],
    before = ordered(d, undefined, 'project')
  const first = ordered(d, v, 'project')[0]
  move(d, v, first, 1)
  assert.equal(ordered(d, v, 'project')[1].id, first.id)
  assert.deepEqual(ordered(d, undefined, 'project'), before)
  v.hidden.push(first.id)
  change(d, v, first.id + '.role', 'zh', '经理')
  assert(!pending(d, v, 'en').length)
  removeRow(d, first)
  assert(!JSON.stringify(d).includes(first.id))
  assert.equal(parseBackup(JSON.stringify(d)).versions.length, 5)
  assert.throws(() => parseBackup('{}'))
})
test('import standard bilingual sections and maintain dates', () => {
  const d = parseText(
    '李明\n后端开发\na@b.com\n工作经历\n2021.09 - 至今 示例公司 | 架构师\n汇报对象：CTO\n管理团队\n2019-01 至 2021-08 A公司\n项目经历\n交易平台',
  )
  const work = ordered(d, undefined, 'work')
  assert.equal(work.length, 2)
  const k = work[0].id
  assert.equal(d.cells[k + '.from'].zh, '2021-09')
  assert.equal(d.cells[k + '.report'].zh, 'CTO')
  assert.equal(d.cells[k + '.role'].zh, '架构师')
  const mapped = alignEnglish(
    d,
    parseText('Ming Li\nBackend Developer\nExperience\nSample | Architect'),
  )
  assert.equal(mapped.cells['info.name'].en, 'Ming Li')
  assert.equal(mapped.cells[k + '.company'].en, 'Sample')
  assert.equal(mapped.cells[k + '.company'].zh, '示例公司')
})
test('job URLs must use HTTPS and belong to the selected site', () => {
  assert(validUrl('JobsDB 香港', 'https://hk.jobsdb.com/job/123'))
  for (const u of [
    'https://liepin.com.example.com/j',
    'https://liepin.com@external.example/j',
    'https://liepin.com/',
    'http://liepin.com/j',
  ])
    assert(!validUrl('猎聘', u))
})

test('legacy skill lists migrate once, retaining translated, hidden and overridden skills', () => {
  const legacy = parseText('张三')
  legacy.rows.push({ g: 'skill', id: 'skill' })
  legacy.cells['skill.desc'] = {
    zh: '架构，Go、Python',
    en: 'Architecture, Go, Python',
    hk: '架構、Go、Python',
  }
  const first = version('First', 0),
    second = version('Second', 1)
  first.hidden.push('skill')
  second.over['skill.desc'] = { zh: '系统设计\nGo\nJava', en: 'System design, Go, Java' }
  legacy.versions.push(first, second)
  const d = parseBackup(JSON.stringify(legacy))
  const rows = ordered(d, undefined, 'skill')
  assert.equal(rows.length, 3)
  assert.deepEqual(
    d.versions[0].hidden,
    rows.map((row) => row.id),
  )
  assert.deepEqual(d.cells[rows[0].id + '.skill'], { zh: '架构', en: 'Architecture', hk: '架構' })
  assert.equal(d.versions[1].over[rows[0].id + '.skill'].en, 'System design')
  assert.equal(d.cells[rows[0].id + '.level'], undefined)
  assert.deepEqual(parseBackup(JSON.stringify(d)), d)
  legacy.cells['skill.desc'].en = 'Architecture, Go'
  const unmatched = parseBackup(JSON.stringify(legacy))
  const left = ordered(unmatched, undefined, 'skill')
  assert.equal(left.length, 1)
  assert.deepEqual(unmatched.cells[left[0].id + '.skill'], legacy.cells['skill.desc'])
})

test('structured skill import, localized levels and decimal years', async () => {
  const { skillText, resumeSections } = await import('../src/resume.ts')
  const d = parseText('张三\n专业技能\n架构 | 精通 | 5.5年\nGo, Java\nPython | 熟练 | 1')
  const rows = ordered(d, undefined, 'skill')
  assert.equal(rows.length, 4)
  const merged = alignEnglish(d, parseText('Zhang\nSkills\nArchitecture\nGo,Java\nPython'))
  assert.deepEqual(skillText(merged, undefined, rows[0].id, 'en'), {
    name: 'Architecture',
    detail: 'Advanced · 5.5 years',
  })
  assert.equal(skillText(merged, undefined, rows[0].id, 'zh').detail, '精通 · 5.5 年')
  assert.equal(skillText(merged, undefined, rows[3].id, 'en').detail, 'Proficient · 1 year')
  assert.equal(skillText(merged, undefined, rows[3].id, 'hk').detail, '熟練 · 1 年')
  assert.equal(skillText(merged, undefined, rows[1].id, 'en').detail, '')
  const v = version('Test', 0)
  v.hidden.push(rows[0].id)
  assert.equal(resumeSections(merged, v, 'en').find((s) => s.g === 'skill').rows.length, 3)
})
