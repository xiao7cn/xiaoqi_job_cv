import {
  groups,
  enGroups,
  sections,
  fields,
  ordered,
  getCell,
  read,
  key,
  type DB,
  type Version,
  type Lang,
  type Group,
} from './model.ts'
export const hkGroups = {
  info: '基本資料',
  summary: '個人簡介',
  strength: '個人優勢',
  skill: '專業技能',
  work: '工作經歷',
  project: '項目經歷',
  edu: '教育經歷',
  extra: '其他資訊',
}
export const heading = (g: Group, l: Lang) =>
  (l === 'en' ? enGroups : l === 'hk' ? hkGroups : groups)[g]
export function resumeText(db: DB, v: Version | undefined, id: string, l: Lang) {
  const t = (f: string) => read(getCell(db, v, key(id, f)), l, f)
  return {
    title: ['project', 'company', 'school', 'label'].map(t).filter(Boolean).join(' · '),
    dates:
      t('from') || t('to')
        ? [t('from'), t('to') || (l === 'en' ? 'Present' : '至今')].filter(Boolean).join(' – ')
        : '',
    sub: [
      t('role'),
      t('team'),
      t('report') &&
        (l === 'en' ? 'Reports to: ' : l === 'hk' ? '匯報對象：' : '汇报对象：') + t('report'),
      t('major'),
      t('degree'),
    ]
      .filter(Boolean)
      .join(' / '),
    desc: t('desc'),
    tech: t('tech'),
  }
}
export function skillText(db: DB, v: Version | undefined, id: string, l: Lang) {
  const field = (f: string) => read(getCell(db, v, key(id, f)), l, f).trim()
  const years = field('years')
  const duration =
    years && (l === 'en' ? years + (Number(years) === 1 ? ' year' : ' years') : years + ' 年')
  return { name: field('skill'), detail: [field('level'), duration].filter(Boolean).join(' · ') }
}
export function resumeSections(db: DB, v: Version | undefined, l: Lang) {
  return sections
    .slice(1)
    .map((g) => ({
      g,
      rows: ordered(db, v, g).filter(
        (r) =>
          !v?.hidden.includes(r.id) &&
          (g === 'skill'
            ? skillText(db, v, r.id, l).name
            : fields[g].some((f) => read(getCell(db, v, key(r.id, f)), l, f))),
      ),
    }))
    .filter((s) => s.rows.length)
}

export function resumeFilename(db: DB, v: Version | undefined, lang: Lang) {
  const name = read(getCell(db, v, 'info.name'), lang, 'name')
  const label = v?.name || (lang === 'en' ? 'Resume' : lang === 'hk' ? '主簡歷' : '主简历')
  return [name, label, lang]
    .filter(Boolean)
    .join('-')
    .replace(/[\\/:*?"<>|]/g, '_')
}
