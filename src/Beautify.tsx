import { Download, FileText, Check, Palette } from 'lucide-react'
import { Document } from './Document'
import { templates, templateOf } from './design'
import { langs, type Lang } from './model'
import type { Props } from './tools'
export function Beautify({
  db,
  v,
  select,
  update,
  mode,
  setMode,
  pdf,
  word,
  wordBusy,
  missing,
  busy,
  sync,
  correct,
}: {
  db: Props['db']
  v: Props['v']
  select: (id: string) => void
  update: Props['update']
  mode: Lang
  setMode: (mode: Lang) => void
  pdf: () => void
  word: () => void
  wordBusy: boolean
  missing: number
  busy: boolean
  sync: () => void
  correct: () => void
}) {
  const selected = templateOf(db, v)
  return (
    <>
      <div className="heading">
        <div>
          <h1>简历美化</h1>
          <p className="subtitle">选择模板，分别预览中文和英文简历。导出文件只包含当前语言。</p>
        </div>
        <span className="design-tag">
          <Palette />
          模板工作室
        </span>
      </div>
      <div className="beautify-toolbar panel">
        <label>
          套用到
          <select
            aria-label="目标简历"
            value={v?.id || ''}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">主简历</option>
            {db.versions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className="language-picker">
          <span>预览与导出语言</span>
          <div role="group" aria-label="预览与导出语言">
            {(Object.keys(langs) as Lang[]).map((lang) => (
              <button key={lang} aria-pressed={mode === lang} onClick={() => setMode(lang)}>
                {langs[lang]}
              </button>
            ))}
          </div>
        </div>
        <div className="actions">
          <button className="btn" disabled={wordBusy} onClick={word}>
            <FileText />
            {wordBusy ? '正在生成…' : '导出 Word'}
          </button>
          <button className="btn primary" onClick={pdf}>
            <Download />
            导出 PDF
          </button>
        </div>
      </div>
      {missing > 0 && (
        <div className="notice missing-copy">
          <span>当前语言还有 {missing} 个字段待翻译，补齐后即可导出。</span>
          <button className="link" disabled={busy} onClick={sync}>
            {busy ? '同步中…' : '同步译文'}
          </button>
          <button className="link" onClick={correct}>
            手工校对
          </button>
        </div>
      )}
      <div className="beautify-layout">
        <div className="template-picker">
          <div className="template-title">
            <h2>精选模板</h2>
            <small>4 款完整排版</small>
          </div>
          {templates.map((t) => (
            <button
              key={t.id}
              className={'template-card' + (selected === t.id ? ' selected' : '')}
              aria-pressed={selected === t.id}
              onClick={() =>
                update((d, target) => {
                  if (target) {
                    target.template = t.id
                    target.time = Date.now()
                  } else {
                    d.template = t.id
                    d.updated = Date.now()
                  }
                })
              }
            >
              <div className="template-thumb">
                <Document db={db} v={v} template={t.id} l={mode} small />
              </div>
              <div className="template-meta">
                <b>{t.name}</b>
                <span>{t.tag}</span>
                {selected === t.id && <Check />}
                <p>{t.desc}</p>
              </div>
            </button>
          ))}
          <p className="template-note">
            模板选择自动保存。内容与项目顺序沿用所选简历，PDF 保留排版，Word 可继续编辑。
          </p>
        </div>
        <div className="design-preview">
          <div className="design-preview-title">
            <span>
              {v?.name || '主简历'} · {langs[mode]} 预览
            </span>
            <small>A4</small>
          </div>
          <div className="design-paper-scroll">
            <Document db={db} v={v} l={mode} />
          </div>
        </div>
      </div>
    </>
  )
}
