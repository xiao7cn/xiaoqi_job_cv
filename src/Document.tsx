import { ornamentUrl } from './ornament'
import { RichText } from './RichText'
import { Mail, Phone, MapPin, Globe } from 'lucide-react'
import { type DB, type Version, type Lang, read, getCell, key } from './model'
import { designFor, legacyColors, type TemplateId } from './design'
import { heading, resumeSections, resumeText, skillText } from './resume'
export const colors = legacyColors
export const shade = (v?: Version) => ({ '--tint': colors[v?.color ?? 0] }) as React.CSSProperties
export function Document({
  db,
  v,
  l: lang = 'zh',
  small = false,
  template,
}: {
  db: DB
  v?: Version
  l?: Lang
  small?: boolean
  template?: TemplateId
}) {
  const design = designFor(db, v, template)
  const locale = lang === 'en' ? 'en' : lang === 'hk' ? 'zh-HK' : 'zh-CN'
  const profile = (f: string) => read(getCell(db, v, key('info', f)), lang, f)
  return (
    <article
      lang={locale}
      className={'paper resume-' + design.id + (small ? ' mini' : '')}
      style={{ '--tint': design.color } as React.CSSProperties}
    >
      <header className="resume-header">
        <div className="resume-profile" lang={locale}>
          <h1>{profile('name') || (small ? (lang === 'en' ? 'Your Name' : '姓名') : '')}</h1>
          <div className="title">{profile('title')}</div>
          <img
            className="resume-ornament"
            alt=""
            aria-hidden="true"
            src={ornamentUrl(design.id, design.color)}
          />
          <div className="contacts">
            {[Phone, Mail, MapPin, Globe].map((Icon, i) => {
              const t = profile(['phone', 'email', 'city', 'url'][i])
              return (
                t && (
                  <span key={i}>
                    <Icon />
                    {t}
                  </span>
                )
              )
            })}
          </div>
        </div>
      </header>
      {resumeSections(db, v, lang).map(({ g, rows }) => (
        <section key={g}>
          <div className="resume-section-heading">
            <h2>{heading(g, lang)}</h2>
          </div>
          {g === 'skill' ? (
            <div className="skill-list">
              {rows.map((r) => {
                const { name, detail } = skillText(db, v, r.id, lang)
                return (
                  <div className="skill-item" key={r.id}>
                    <b>{name}</b>
                    {detail && <small>{detail}</small>}
                  </div>
                )
              })}
            </div>
          ) : (
            rows.map((r) => {
              const t = resumeText(db, v, r.id, lang)
              return (
                <div className="entry" lang={locale} key={r.id}>
                  {(t.title || t.dates) && (
                    <div className="entryhead">
                      <b>{t.title}</b>
                      <time>{t.dates}</time>
                    </div>
                  )}
                  {t.sub && <strong>{t.sub}</strong>}
                  {g === 'summary' || g === 'strength' ? (
                    <RichText text={t.desc} />
                  ) : (
                    <p>{t.desc}</p>
                  )}
                  {t.tech && <div className="tech">{t.tech}</div>}
                </div>
              )
            })
          )}
        </section>
      ))}
    </article>
  )
}
