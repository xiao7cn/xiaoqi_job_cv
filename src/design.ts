import type { DB, Version } from './model'
export const templates = [
  {
    id: 'modern',
    name: '明晰 · 现代',
    tag: '清晰专业',
    desc: '流线页眉与细线分区，适合技术研发与产品岗位。',
    color: '#3168ef',
  },
  {
    id: 'executive',
    name: '墨绿 · 领航',
    tag: '沉稳管理',
    desc: '墨绿底色与金色扇纹，适合管理与战略岗位。',
    color: '#176b60',
  },
  {
    id: 'editorial',
    name: '陶橙 · 叙事',
    tag: '温暖精致',
    desc: '陶色枝叶与暖白留白，突出项目成果与个人表达。',
    color: '#b15c38',
  },
  {
    id: 'minimal',
    name: '墨黑 · 极简',
    tag: '专注内容',
    desc: '黑白细线与几何边角，适合金融、风控与正式申请。',
    color: '#263247',
  },
] as const
export type TemplateId = (typeof templates)[number]['id']
export const templateOf = (db: DB, v?: Version) => v?.template ?? db.template ?? 'modern'
export const templateInfo = (id: TemplateId) => templates.find((t) => t.id === id) ?? templates[0]
export const validTemplate = (x: unknown) => x === undefined || templates.some((t) => t.id === x)

export const legacyColors = ['#326af0', '#0b9984', '#8154d9', '#df892b', '#4073a5', '#db5989']
export function designFor(db: DB, v?: Version, override?: TemplateId) {
  const t = templateInfo(override ?? templateOf(db, v))
  return { ...t, color: t.id === 'modern' && v ? legacyColors[v.color] : t.color }
}
