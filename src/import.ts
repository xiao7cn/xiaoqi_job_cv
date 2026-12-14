import {
  addRow,
  blank,
  fields,
  sections,
  key,
  shared,
  splitSkills,
  levels,
  repeatable,
  type DB,
  type Group,
  type Row,
} from './model.ts'
const heads: Partial<Record<Group, RegExp>> = {
  info: /^(基本信息|个人信息|联系方式|contact|personal information)$/i,
  summary:
    /^(个人简介|简介|自我评价|关于我|职业概述|summary|profile|professional summary|about me)$/i,
  skill: /^(技能|专业技能|技术栈|核心技能|技能专长|(technical )?skills)$/i,
  strength: /^(个人优势|核心优势|特长|strengths)$/i,
  work: /^(工作经历|职业经历|工作经验|工作履历|就业经历|employment( history)?|((professional|work) )?experience)$/i,
  project: /^(项目经验|项目经历|项目介绍|项目|代表项目|(selected )?projects?( experience)?)$/i,
  edu: /^(教育背景|教育经历|学历|education)$/i,
  extra:
    /^(其他信息|其他|证书|获奖经历|语言能力|certifications|awards|languages|additional information)$/i,
}
export function parseText(text: string) {
  const d = blank()
  let g: Group = 'info',
    id = 'info',
    lastDate = ''
  const put = (f: string, s: string) => {
    if (!s) return
    const k = key(id, f)
    d.cells[k] = { zh: [d.cells[k]?.zh, s.trim()].filter(Boolean).join('\n') }
  }
  for (let line of text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const part = sections.find((h) =>
      heads[h]?.test(line.replace(/[:：]$/, '').replace(/\s+/g, ' ')),
    )
    if (part) {
      g = part
      id = repeatable(g) ? '' : g
      lastDate = ''
      if (g === 'extra') id = addRow(d, g, { label: line })
      continue
    }
    if (g === 'skill') {
      for (const item of splitSkills(line.replace(/^[-•]\s*/, ''))) {
        const [name, level, years] = item.split(/\s*[|｜·]\s*/)
        const match = levels.find((x) =>
          [x.zh, x.hk, x.en.toLowerCase()].includes(level?.toLowerCase()),
        )
        const duration = years?.match(/^(\d+(?:\.\d+)?)\s*(?:年|years?)?$/i)
        if (name && (!level || match) && (!years || duration) && (match || duration))
          addRow(d, 'skill', { skill: name, level: match?.zh || '', years: duration?.[1] || '' })
        else addRow(d, 'skill', { skill: item })
      }
      continue
    }
    if (g === 'info') {
      const patterns = {
        email: /[\w.+-]+@[\w.-]+\.\w+/,
        url: /(?:https?:\/\/|www\.|github\.com\/|linkedin\.com\/)[^\s|]+/i,
        phone: /\+?\d[ \d()-]{6,}\d/,
      }
      for (const [f, p] of Object.entries(patterns)) {
        const hit = line.match(p)?.[0]
        if (hit) {
          put(f, hit)
          line = line.replace(hit, '')
        }
      }
      line = line
        .replace(/(联系方式|手机号?|电话|邮箱|姓名|phone|email|tel|name)\s*[:：]/gi, '')
        .replace(/[|·]+/g, ' ')
        .trim()
      if (!line) continue
      if (/^(所在地|城市|地址|location)[:：]/i.test(line)) {
        put('city', line.split(/[:：]/).slice(1).join(''))
        continue
      }
      if (!d.cells['info.name'] && line.length < 45) {
        put('name', line)
        continue
      }
      if (!d.cells['info.title'] && line.length < 45) {
        put('title', line.replace(/^求职意向[:：]/, ''))
        continue
      }
      g = 'summary'
      id = g
    }
    if (['work', 'edu', 'project'].includes(g)) {
      const m = line.match(
        /((?:19|20)\d\d)[./年-](\d{1,2})月?\s*(?:-|–|—|~|至|to)\s*(?:((?:19|20)\d\d)[./年-](\d{1,2})月?|至?今|现在|present|current)/i,
      )
      if (!id || (m && lastDate)) {
        id = addRow(d, g, {})
        lastDate = ''
      }
      if (m) {
        put('from', m[1] + '-' + m[2].padStart(2, '0'))
        if (m[3]) put('to', m[3] + '-' + m[4].padStart(2, '0'))
        lastDate = m[0]
        line = line.replace(m[0], '').trim()
      }
      if (!line) continue
      const label = fields[g][0]
      if (!d.cells[key(id, label)]) {
        const [a, ...b] = line.split(/\s*[|｜·]\s*|\s{2,}/)
        put(label, a)
        put(fields[g][1], b.join(' '))
        continue
      }
      const tag = line.match(
        /^(汇报对象|职位|岗位|担任职位|技术栈|部门|reports to|role)[:：]\s*(.+)$/i,
      )
      if (tag) {
        const f = /汇报|reports/i.test(tag[1])
          ? 'report'
          : tag[1] === '技术栈'
            ? 'tech'
            : tag[1] === '部门'
              ? 'team'
              : 'role'
        if (fields[g].includes(f)) {
          put(f, tag[2])
          continue
        }
      }
    }
    put('desc', line)
  }
  return d
}
export function alignEnglish(d: DB, source: DB) {
  const result = structuredClone(d)
  for (const g of sections) {
    const targets = d.rows.filter((r) => r.g === g)
    source.rows
      .filter((r) => r.g === g)
      .forEach((row: Row, i) => {
        const dest = targets[i]
        if (!dest) return
        for (const f of fields[g]) {
          const val = source.cells[key(row.id, f)]?.zh
          const k = key(dest.id, f)
          if (val && !shared.includes(f))
            result.cells[k] = { ...(result.cells[k] ?? { zh: '' }), en: val }
        }
      })
  }
  return result
}
export async function extract(file: File) {
  if (file.size > 15 * 1024 * 1024) throw Error('文件请小于 15 MB')
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = (
      await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ).default
    const task = pdf.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true })
    const doc = await task.promise
    let text = ''
    try {
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const content = await page.getTextContent()
        for (const item of content.items)
          if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '')
        text += '\n'
      }
    } finally {
      await task.destroy()
    }
    if (!text.trim()) throw Error('未提取到文本。扫描版请先进行文字识别。')
    return text
  }
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import('mammoth')
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
  }
  if (!/\.(txt|md)$/i.test(file.name)) throw Error('请选择 PDF、DOCX、TXT 或 Markdown')
  return file.text()
}
