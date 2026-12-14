import { validTemplate, type TemplateId } from './design.ts'
export type Lang = 'zh' | 'en' | 'hk'
export const langs = { zh: '简体中文', en: 'English', hk: '繁體中文' }
export const groups = {
  info: '基本信息',
  summary: '个人简介',
  strength: '个人优势',
  skill: '专业技能',
  work: '工作经历',
  project: '项目经历',
  edu: '教育经历',
  extra: '其他信息',
}
export type Group = keyof typeof groups
export const enGroups: Record<Group, string> = {
  info: 'Profile',
  summary: 'Profile',
  strength: 'Strengths',
  skill: 'Skills',
  work: 'Experience',
  project: 'Projects',
  edu: 'Education',
  extra: 'Additional information',
}
export const fields: Record<Group, string[]> = {
  info: ['name', 'title', 'city', 'phone', 'email', 'url'],
  summary: ['desc'],
  strength: ['desc'],
  skill: ['skill', 'level', 'years'],
  work: ['company', 'role', 'from', 'to', 'team', 'report', 'desc'],
  project: ['project', 'role', 'from', 'to', 'company', 'desc', 'tech'],
  edu: ['school', 'major', 'from', 'to', 'degree', 'desc'],
  extra: ['label', 'desc'],
}
export const labels: Record<string, string> = {
  skill: '技能',
  level: '成熟度',
  years: '掌握年限',
  name: '姓名',
  title: '求职意向',
  city: '所在地',
  phone: '联系电话',
  email: '电子邮箱',
  url: '个人主页',
  desc: '详细描述',
  company: '公司名称',
  role: '担任职位',
  from: '开始时间',
  to: '结束时间（留空至今）',
  team: '所属部门',
  report: '汇报对象',
  project: '项目名称',
  tech: '技术栈',
  school: '学校',
  major: '专业',
  degree: '学历',
  label: '标题',
}
export const sections = Object.keys(groups) as Group[]
export const shared = ['from', 'to', 'phone', 'email', 'url', 'level', 'years']
export const levels = [
  { zh: '入门', hk: '入門', en: 'Beginner' },
  { zh: '熟悉', hk: '熟悉', en: 'Familiar' },
  { zh: '熟练', hk: '熟練', en: 'Proficient' },
  { zh: '精通', hk: '精通', en: 'Advanced' },
  { zh: '专家', hk: '專家', en: 'Expert' },
]
export function splitSkills(text: string) {
  return text
    .split(/[,，、;；\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}
export const repeatable = (g: Group) => !['info', 'summary', 'strength'].includes(g)
export type Cell = { zh: string; en?: string; hk?: string }
export type Row = { id: string; g: Group }
export type Version = {
  template?: TemplateId
  id: string
  name: string
  color: number
  star: boolean
  time: number
  order: string[]
  hidden: string[]
  over: Record<string, Cell>
}
export const sites = {
  BOSS直聘: ['zhipin.com', 'https://www.zhipin.com/'],
  猎聘: ['liepin.com', 'https://www.liepin.com/'],
  'JobsDB 香港': ['hk.jobsdb.com', 'https://hk.jobsdb.com/'],
  CTgoodjobs: ['ctgoodjobs.hk', 'https://www.ctgoodjobs.hk/'],
}
export type Site = keyof typeof sites
export const states = ['待投递', '已投递', '面试中', '已录用', '已结束']
export type Job = {
  id: string
  company: string
  role: string
  url: string
  site: Site
  ver: string
  lang: Lang
  status: string
  note: string
  time: number
  versionName: string
}
export type DB = {
  template?: TemplateId
  schema: 1
  rows: Row[]
  cells: Record<string, Cell>
  versions: Version[]
  jobs: Job[]
  updated: number
  demo: boolean
}
export const uid = () => crypto.randomUUID()
export const key = (id: string, f: string) => id + '.' + f
export const literal = (s: string) => !/[\u3400-\u9fff]/.test(s)
export function read(c: Cell | undefined, l: Lang, f: string): string {
  if (!c) return ''
  if (f === 'level') return levels.find((x) => x.zh === c.zh)?.[l] ?? c.zh
  if (shared.includes(f)) return c.zh
  return c[l] || (literal(c.zh) ? c.zh : '')
}
export function getCell(db: DB, v: Version | undefined, k: string) {
  return v?.over[k] ?? db.cells[k] ?? { zh: '' }
}
export function change(db: DB, v: Version | undefined, k: string, l: Lang, text: string) {
  const c = getCell(db, v, k)
  const next = l === 'zh' && c.zh !== text ? { zh: text } : { ...c, [l]: text }
  if (v) v.over[k] = next
  else db.cells[k] = next
}
export function ordered(db: DB, v: Version | undefined, g: Group) {
  const rows = db.rows.filter((r) => r.g === g)
  if (!v) return rows
  const rank = (id: string) => {
    const i = v.order.indexOf(id)
    return i < 0 ? Infinity : i
  }
  return rows.sort((a, b) => rank(a.id) - rank(b.id))
}
export function move(db: DB, v: Version | undefined, r: Row, d: number) {
  const a = ordered(db, v, r.g),
    i = a.findIndex((x) => x.id === r.id)
  if (!a[i + d]) return
  a.splice(i + d, 0, ...a.splice(i, 1))
  if (v) v.order = [...v.order.filter((id) => !a.some((x) => x.id === id)), ...a.map((x) => x.id)]
  else db.rows = db.rows.map((x) => (x.g === r.g ? a.shift()! : x))
}
export function removeRow(db: DB, r: Row) {
  db.rows = db.rows.filter((x) => x.id !== r.id)
  for (const f of fields[r.g]) {
    delete db.cells[key(r.id, f)]
    for (const v of db.versions) delete v.over[key(r.id, f)]
  }
  for (const v of db.versions) {
    v.order = v.order.filter((id) => id !== r.id)
    v.hidden = v.hidden.filter((id) => id !== r.id)
  }
}
export function pending(db: DB, v: Version | undefined, l: Lang) {
  return db.rows.flatMap((r) =>
    v?.hidden.includes(r.id)
      ? []
      : fields[r.g].flatMap((f) => {
          const k = key(r.id, f),
            c = getCell(db, v, k)
          return c.zh.trim() && !read(c, l, f) ? [{ k, c, g: r.g, f }] : []
        }),
  )
}
export function version(name: string, color: number, base?: Version): Version {
  return {
    ...(base ? structuredClone(base) : { over: {}, order: [], hidden: [] }),
    id: uid(),
    name,
    color,
    time: Date.now(),
    star: false,
  }
}
export function blank(): DB {
  return {
    schema: 1,
    rows: sections.filter((g) => !repeatable(g)).map((g) => ({ g, id: g })),
    cells: {},
    versions: [],
    jobs: [],
    demo: false,
    updated: Date.now(),
  }
}
export function addRow(
  db: DB,
  g: Group,
  data: Record<string, string | string[]>,
  id = uid() as string,
) {
  if (!db.rows.some((r) => r.id === id)) db.rows.push({ g, id })
  for (const [f, val] of Object.entries(data)) {
    const [zh, en] = Array.isArray(val) ? val : [val]
    db.cells[key(id, f)] = { zh, en }
  }
  return id
}
export function validUrl(site: Site, link: string) {
  try {
    const u = new URL(link),
      domain = sites[site][0]
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      (u.hostname === domain || u.hostname.endsWith('.' + domain)) &&
      u.pathname !== '/'
    )
  } catch {
    return false
  }
}
// Older workspaces stored a whole skill list in one multilingual field. Split
// parallel lists only when their lengths agree, so translations stay paired.
function migrateSkills(db: DB) {
  const legacy = db.rows.findIndex((r) => r.g === 'skill' && r.id === 'skill')
  if (legacy === -1) return
  const lists = [db.cells, ...db.versions.map((v) => v.over)]
  const count = new Set(
    lists.flatMap((cells) =>
      Object.values(cells['skill.desc'] ?? {})
        .map(splitSkills)
        .map((a) => a.length)
        .filter(Boolean),
    ),
  )
  const size = count.size === 1 ? [...count][0] : count.size ? 1 : 0
  const rows = Array.from({ length: size }, () => ({ id: uid(), g: 'skill' as const }))
  db.rows.splice(legacy, 1, ...rows)
  for (const cells of lists) {
    const old = cells['skill.desc']
    if (!old) continue
    const parts = Object.entries(old).map(
      ([lang, text]) => [lang, size === 1 ? [text] : splitSkills(text)] as const,
    )
    rows.forEach((r, i) => {
      cells[key(r.id, 'skill')] = {
        zh: '',
        ...Object.fromEntries(parts.map(([lang, text]) => [lang, text[i] ?? ''])),
      }
    })
    delete cells['skill.desc']
  }
  for (const v of db.versions) {
    for (const field of ['order', 'hidden'] as const)
      v[field] = v[field].flatMap((id) => (id === 'skill' ? rows.map((r) => r.id) : [id]))
  }
}
export function parseBackup(raw: string): DB {
  const d: DB = JSON.parse(raw)
  const str = (x: unknown) => typeof x === 'string'
  const cells = (map: DB['cells']) =>
    Object.entries(map).every(
      ([k, c]) => /^[\w-]+\.\w+$/.test(k) && str(c.zh) && Object.values(c).every(str),
    )
  if (
    d?.schema !== 1 ||
    !validTemplate(d.template) ||
    !cells(d.cells) ||
    !Number.isFinite(d.updated) ||
    !d.rows.every((r) => sections.includes(r.g) && /^[\w-]+$/.test(r.id)) ||
    !sections
      .filter((g) => !repeatable(g))
      .every((g) => d.rows.some((r) => r.id === g && r.g === g)) ||
    !d.versions.every(
      (v) =>
        validTemplate(v.template) &&
        str(v.id) &&
        str(v.name) &&
        Number.isInteger(v.color) &&
        v.color >= 0 &&
        v.color < 6 &&
        Number.isFinite(v.time) &&
        v.order.every(str) &&
        v.hidden.every(str) &&
        cells(v.over),
    ) ||
    !d.jobs.every(
      (j) =>
        [j.id, j.company, j.role, j.versionName, j.note, j.ver].every(str) &&
        Object.hasOwn(langs, j.lang) &&
        states.includes(j.status) &&
        validUrl(j.site, j.url) &&
        Number.isFinite(j.time),
    )
  )
    throw Error('备份格式不正确')
  migrateSkills(d)
  return d
}
