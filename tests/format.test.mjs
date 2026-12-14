import test from 'node:test'
import assert from 'node:assert/strict'
import { formatSelection, translateFormatted } from '../src/format.ts'
test('format selection, list toggles and mixed inline emphasis', async () => {
  const a = formatSelection('第一行\n第二行', 0, 3, 'bold')
  assert.equal(a.text, '**第一行**\n第二行')
  assert.equal(formatSelection(a.text, a.start, a.end, 'bold').text, '第一行\n第二行')
  const b = formatSelection('一\n二\n三', 0, 3, 'number')
  assert.equal(b.text, '1. 一\n2. 二\n三')
  assert.equal(formatSelection(b.text, b.start, b.end, 'number').text, '一\n二\n三')
  assert.equal(
    await translateFormatted('- **管理**\n- 设计与*架构*', async (s) => 'T(' + s + ')'),
    '- **T(管理)**\n- T(设计与)*T(架构)*',
  )
})
