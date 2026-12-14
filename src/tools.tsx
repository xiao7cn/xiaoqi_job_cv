import { TextEditor, type TextHistory } from './TextEditor'
import { translateFormatted } from './format'
import { useState } from 'react'
import {
  ArrowRight,
  LoaderCircle,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  Upload,
  Languages,
} from 'lucide-react'
import {
  addRow,
  levels,
  repeatable,
  uid,
  fields,
  labels,
  sections,
  groups,
  key,
  getCell,
  change,
  read,
  ordered,
  move,
  removeRow,
  shared,
  langs,
  type Cell,
  type DB,
  type Group,
  type Version,
  type Lang,
} from './model'
import { parseText, alignEnglish, extract } from './import'
export type Props = {
  db: DB
  v?: Version
  l: Lang
  g: Group
  language: (l: Lang) => void
  section: (g: Group) => void
  update: (fn: (d: DB, v?: Version) => void) => void
  edit: (id?: string, l?: Lang, g?: Group) => void
  toast: (s: string) => void
  sync: (l: Lang) => void
  busy: boolean
  autoStatus: string
}
export function download(filename: string, obj: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }),
  )
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const memory: Record<string, string> = {
  北京: 'Beijing',
  上海: 'Shanghai',
  深圳: 'Shenzhen',
  广州: 'Guangzhou',
  杭州: 'Hangzhou',
  香港: 'Hong Kong',
  中国香港: 'Hong Kong, China',
  本科: 'BSc',
  硕士: 'Master’s degree',
  技术总监: 'Engineering Director',
  技术负责人: 'Engineering Lead',
  项目经理: 'Project Manager',
  首席技术官: 'Chief Technology Officer',
  后端开发工程师: 'Backend Engineer',
  高级后端开发工程师: 'Senior Backend Engineer',
  软件工程师: 'Software Engineer',
  架构师: 'Architect',
  风控系统架构师: 'Risk Systems Architect',
  'AI Agent 开发工程师': 'AI Agent Engineer',
  计算机科学与技术: 'Computer Science and Technology',
}
type TranslatorApi = {
  availability: (a: object) => Promise<string>
  create: (a: object) => Promise<{ translate: (s: string) => Promise<string>; destroy: () => void }>
}
export async function translate(texts: string[], l: Lang, manual: boolean) {
  if (l === 'hk') {
    const { Converter } = await import('opencc-js/cn2t')
    return texts.map(Converter({ from: 'cn', to: 'hk' }))
  }
  const result = texts.map((s) => (Object.hasOwn(memory, s) ? memory[s] : ''))
  if (result.every(Boolean)) return result
  const api = (window as Window & { Translator?: TranslatorApi }).Translator,
    opts = { sourceLanguage: 'zh', targetLanguage: 'en' }
  const status = await api?.availability(opts)
  if (!api || status === 'unavailable' || (!manual && status !== 'available')) {
    if (result.some(Boolean)) return result
    throw Error('当前浏览器没有本地英译模型，请使用桌面版 Chrome 或手动填写')
  }
  const translator = await api.create(opts)
  try {
    for (const [i, text] of texts.entries())
      if (!result[i]) result[i] = await translateFormatted(text, (s) => translator.translate(s))
  } finally {
    translator.destroy()
  }
  return result
}
const englishLabels: Record<string, string> = {
  skill: 'Skill',
  name: 'Full name',
  title: 'Target role',
  city: 'Location',
  phone: 'Phone',
  email: 'Email',
  url: 'Website',
  desc: 'Description',
  company: 'Company',
  role: 'Position',
  from: 'Start date',
  to: 'End date',
  team: 'Department',
  report: 'Reports to',
  project: 'Project',
  tech: 'Technology',
  school: 'Institution',
  major: 'Major',
  degree: 'Degree',
  label: 'Title',
}
type EditorProps = Props & { translateOne: (key: string, text: string) => Promise<string> }

function FieldTranslation({
  label,
  fieldKey,
  cell,
  source,
  translateOne,
  update,
  toast,
  v,
}: Pick<EditorProps, 'translateOne' | 'update' | 'toast' | 'v'> & {
  label: string
  fieldKey: string
  cell: Cell
  source: string
}) {
  const inherited = Boolean(v && !v.over[fieldKey])
  const [loading, setLoading] = useState(false)
  const [undo, setUndo] = useState<{ previous: Cell; result: string; inherited: boolean }>()
  const canUndo =
    undo &&
    cell.en === undo.result &&
    cell.zh === undo.previous.zh &&
    cell.hk === undo.previous.hk &&
    !inherited
  function save(value: string, restoreInheritance = false) {
    update((d, target) => {
      // A late response must not overwrite edits, a removed row, or a reset version.
      if (target?.id !== v?.id || inherited !== Boolean(target && !target.over[fieldKey])) return
      const current = getCell(d, target, fieldKey)
      if (current.zh !== cell.zh || current.hk !== cell.hk || current.en !== cell.en) return
      if (restoreInheritance && target) delete target.over[fieldKey]
      else change(d, target, fieldKey, 'en', value)
      if (target) target.time = Date.now()
      else d.updated = Date.now()
    })
  }
  async function run() {
    if (loading || !source.trim()) return
    setLoading(true)
    try {
      const result = await translateOne(fieldKey, source)
      if (!result?.trim()) throw Error('没有生成译文，请重试或手工填写')
      if (result === cell.en) {
        toast(label + '的英文已是最新')
        return
      }
      setUndo(cell.en || inherited ? { previous: cell, result, inherited } : undefined)
      save(result)
    } catch (error) {
      toast(
        error instanceof Error && error.name === 'Error'
          ? error.message
          : '翻译失败，请重试或手工填写英文',
      )
    } finally {
      setLoading(false)
    }
  }
  const tip = loading
    ? '正在翻译' + label
    : source.trim()
      ? '将' + label + '翻译为英文'
      : '请先填写中文'
  return (
    <>
      <button
        type="button"
        className="translate-field"
        title={tip}
        aria-label={'将' + label + '翻译为英文'}
        aria-busy={loading}
        disabled={loading || !source.trim()}
        onClick={run}
      >
        {loading ? <LoaderCircle aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
      </button>
      {canUndo && (
        <button
          type="button"
          className="link undo-translation"
          disabled={loading}
          onClick={() => {
            save(undo.previous.en || '', undo.inherited)
            setUndo(undefined)
          }}
        >
          <RotateCcw />
          撤销翻译
        </button>
      )}
    </>
  )
}
export function Editor({
  db,
  v,
  l,
  g,
  section,
  update,
  language,
  busy,
  sync,
  autoStatus,
  translateOne,
  toast,
}: EditorProps) {
  const rows = ordered(db, v, g),
    many = repeatable(g),
    source: Lang = l === 'hk' ? 'hk' : 'zh'
  const [deleting, ask] = useState('')
  const [histories] = useState(() => new Map<string, TextHistory>())
  const stamp = (d: DB, t?: Version) => {
    if (t) t.time = Date.now()
    else d.updated = Date.now()
  }
  const companies = db.rows
    .filter((r) => r.g === 'work')
    .map((r) => getCell(db, v, key(r.id, 'company')))
    .filter((c, i, a) => c.zh.trim() && a.findIndex((x) => x.zh === c.zh) === i)
  return (
    <>
      <div className="editorbar">
        <select
          aria-label="简历语言"
          value={source}
          onChange={(e) => language(e.target.value as Lang)}
        >
          <option value="zh">简体中文 / English</option>
          <option value="hk">繁體中文 / English</option>
        </select>
        <span>
          {v
            ? '修改的字段仅在此版本生效。其余内容跟随主简历。'
            : '主简历的修改将同步至所有未单独调整的字段。'}
        </span>
      </div>
      <div className="inline-translation">
        <div>
          <b>英文自动同步</b>
          <small role="status">{autoStatus}</small>
        </div>
        <button className="link" disabled={busy} onClick={() => sync('en')}>
          {busy ? '同步中…' : '启用 / 重试自动翻译'}
        </button>
        {source === 'hk' && (
          <button className="link" disabled={busy} onClick={() => sync('hk')}>
            同步繁体
          </button>
        )}
        <small className="translation-help">
          点击两栏之间的 → 单独翻译这一项。英文可直接修改，日期与联系方式自动共享。
        </small>
      </div>
      <div className="editor">
        <div className="panel sectionnav">
          {sections.map((s) => (
            <button key={s} className={g === s ? 'active' : ''} onClick={() => section(s)}>
              {groups[s]}
              {repeatable(s) && <small>{ordered(db, v, s).length}</small>}
            </button>
          ))}
        </div>
        <div className="panel details">
          <div className="row">
            <h2>{groups[g]}</h2>
            {many && !v && (
              <button
                className="link"
                onClick={() => {
                  const id = uid()
                  update((d) => {
                    addRow(d, g, {}, id)
                    stamp(d)
                  })
                  requestAnimationFrame(() =>
                    document.getElementById(key(id, fields[g][0]) + '-' + source)?.focus(),
                  )
                }}
              >
                <Plus />
                添加{g === 'skill' ? '技能' : groups[g]}
              </button>
            )}
          </div>
          {many && v && <p>在主简历中添加条目。当前版本可单独修改、排序或隐藏。</p>}
          {g === 'skill' && (
            <p className="skill-note">
              每行一项技能。成熟度和掌握年限由中英文简历共用，留空时不显示。
            </p>
          )}
          <div className={'bilingual-editor-scroll' + (g === 'skill' ? ' skills-editor' : '')}>
            <div className="bilingual-editor-inner">
              {g !== 'skill' && (
                <div className="field-column-head">
                  <b>{source === 'zh' ? '中文内容' : '繁體中文'}</b>
                  <b>English</b>
                </div>
              )}
              {many && !rows.length && <div className="empty">暂无{groups[g]}</div>}
              {rows.map((r, i) => {
                const hidden = v?.hidden.includes(r.id)
                return (
                  <div className="block" key={r.id}>
                    {(many || (v && g !== 'info')) && (
                      <div className="row record">
                        <b className="clip">
                          {getCell(db, v, key(r.id, fields[g][0])).zh.slice(0, 24) ||
                            groups[g] + ' ' + (i + 1)}
                        </b>
                        {many &&
                          [ArrowUp, ArrowDown].map((Icon, n) => (
                            <button
                              key={n}
                              title={n ? '下移' : '上移'}
                              disabled={n ? i === rows.length - 1 : !i}
                              onClick={() =>
                                update((d, t) => {
                                  move(d, t, r, n ? 1 : -1)
                                  stamp(d, t)
                                })
                              }
                            >
                              <Icon />
                            </button>
                          ))}
                        {v ? (
                          <button
                            title={hidden ? '显示此项' : '隐藏此项'}
                            onClick={() =>
                              update((d, t) => {
                                t!.hidden = hidden
                                  ? t!.hidden.filter((x) => x !== r.id)
                                  : [...t!.hidden, r.id]
                                stamp(d, t)
                              })
                            }
                          >
                            {hidden ? (
                              <>
                                <EyeOff />
                                已隐藏
                              </>
                            ) : (
                              <Eye />
                            )}
                          </button>
                        ) : deleting === r.id ? (
                          <>
                            <button onClick={() => ask('')}>取消</button>
                            <button
                              className="danger"
                              onClick={() =>
                                update((d) => {
                                  removeRow(d, r)
                                  stamp(d)
                                })
                              }
                            >
                              从所有版本删除
                            </button>
                          </>
                        ) : (
                          <button title="删除" onClick={() => ask(r.id)}>
                            <Trash2 />
                          </button>
                        )}
                      </div>
                    )}
                    {!hidden && (
                      <div className="bilingual-fields">
                        {fields[g].map((f) => {
                          const k = key(r.id, f),
                            c = getCell(db, v, k),
                            multi = f === 'desc',
                            rich = multi && (g === 'summary' || g === 'strength'),
                            common = shared.includes(f),
                            display = multi && !many ? groups[g] : labels[f]
                          const setValue = (lang: Lang, text: string) =>
                            update((d, t) => {
                              change(d, t, k, lang, text)
                              stamp(d, t)
                            })
                          const render = (lang: Lang) => {
                            const en = lang === 'en',
                              accessible =
                                display + (en ? '（英文）' : source === 'hk' ? '（繁体）' : '')
                            const value = common ? c.zh : lang === 'zh' ? c.zh : read(c, lang, f)
                            const editLang = common ? 'zh' : lang
                            return (
                              <div
                                className={
                                  'field-language ' + (en ? 'english-field' : 'chinese-field')
                                }
                              >
                                <label htmlFor={k + '-' + lang}>
                                  <span>
                                    {en ? englishLabels[f] : display}
                                    <small>
                                      {en && g !== 'skill'
                                        ? common
                                          ? '两种语言共享'
                                          : value
                                            ? '可手工校对'
                                            : c.zh.trim()
                                              ? '待自动翻译 / 手工填写'
                                              : ''
                                        : ''}
                                    </small>
                                  </span>
                                </label>
                                {multi ? (
                                  <TextEditor
                                    key={lang}
                                    id={k + '-' + lang}
                                    label={accessible}
                                    rich={rich}
                                    rows={rich ? 6 : 5}
                                    value={value}
                                    placeholder={en ? '自动翻译后可直接修改，也可手工填写' : ''}
                                    histories={histories}
                                    source={lang === 'zh' ? undefined : c.zh}
                                    field={{ cell: c, inherited: Boolean(v && !v.over[k]) }}
                                    onChange={(text, previous) => {
                                      if (!previous) return setValue(editLang, text)
                                      update((d, t) => {
                                        const restored =
                                          editLang === 'zh'
                                            ? previous.cell
                                            : {
                                                ...getCell(d, t, k),
                                                [editLang]: previous.cell[editLang],
                                              }
                                        const master = getCell(d, undefined, k)
                                        if (
                                          t &&
                                          previous.inherited &&
                                          (['zh', 'en', 'hk'] as const).every(
                                            (a) => master[a] === restored[a],
                                          )
                                        )
                                          delete t.over[k]
                                        else (t?.over ?? d.cells)[k] = restored
                                        stamp(d, t)
                                      })
                                    }}
                                  />
                                ) : (
                                  <input
                                    id={k + '-' + lang}
                                    aria-label={labels[f] + (en ? '（英文）' : '')}
                                    type={['from', 'to'].includes(f) ? 'month' : 'text'}
                                    value={value}
                                    readOnly={en && common}
                                    placeholder={
                                      g === 'skill'
                                        ? en
                                          ? 'Skill name'
                                          : '例如 Go'
                                        : en && !common
                                          ? '自动翻译 / 手工填写'
                                          : g === 'project' && f === 'company'
                                            ? '选择已有公司，或自填'
                                            : ''
                                    }
                                    onChange={(e) => setValue(editLang, e.target.value)}
                                  />
                                )}
                              </div>
                            )
                          }
                          return (
                            <div className="field-row" key={k}>
                              {v?.over[k] && (
                                <button
                                  className="link reset"
                                  onClick={() =>
                                    update((d, t) => {
                                      delete t!.over[k]
                                      stamp(d, t)
                                    })
                                  }
                                >
                                  <RotateCcw />
                                  恢复同步
                                </button>
                              )}
                              {g === 'project' && f === 'company' && (
                                <div className="company-selector">
                                  <label>
                                    选择曾任职公司
                                    <select
                                      aria-label="从工作经历选择公司"
                                      value=""
                                      onChange={(e) => {
                                        const chosen = companies.find(
                                          (x) => x.zh === e.target.value,
                                        )
                                        if (chosen)
                                          update((d, t) => {
                                            if (t) t.over[k] = structuredClone(chosen)
                                            else d.cells[k] = structuredClone(chosen)
                                            stamp(d, t)
                                          })
                                      }}
                                    >
                                      <option value="">从工作经历选择，也可在下方自填</option>
                                      {companies.map((x) => (
                                        <option key={x.zh} value={x.zh}>
                                          {x.zh}
                                          {x.en ? ' / ' + x.en : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                </div>
                              )}
                              {g === 'skill' && f !== 'skill' ? (
                                <div className="skill-attribute">
                                  <label htmlFor={k}>{labels[f]}</label>
                                  {f === 'level' ? (
                                    <select
                                      id={k}
                                      aria-label={labels[f]}
                                      value={c.zh}
                                      onChange={(e) => setValue('zh', e.target.value)}
                                    >
                                      <option value="">未设置</option>
                                      {levels.map((x) => (
                                        <option key={x.zh} value={x.zh}>
                                          {x[source]}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <div className="skill-years">
                                      <input
                                        id={k}
                                        aria-label={labels[f]}
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        step="any"
                                        placeholder="选填"
                                        value={c.zh}
                                        onChange={(e) => {
                                          if (!e.target.validity.rangeUnderflow)
                                            setValue('zh', e.target.value)
                                        }}
                                      />
                                      <span>年</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className={rich ? 'field-pair with-preview' : 'field-pair'}>
                                  {render(source)}
                                  {!common && (
                                    <FieldTranslation
                                      key={v?.id || 'master'}
                                      label={display}
                                      fieldKey={k}
                                      cell={c}
                                      source={read(c, source, f)}
                                      v={v}
                                      update={update}
                                      translateOne={translateOne}
                                      toast={toast}
                                    />
                                  )}
                                  {render('en')}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export function ImportForm({
  db,
  replace,
  edit,
  toast,
  close,
}: Props & { replace: (d: DB) => void; close: () => void }) {
  const [text, write] = useState(''),
    [en, mode] = useState(false),
    [loading, load] = useState(false),
    [result, review] = useState<DB>()
  const parsed = parseText(text)
  return (
    <>
      {!result ? (
        <>
          <p>选择文本型 PDF、DOCX、TXT 或粘贴简历。文件仅在浏览器中解析。</p>
          <select value={en ? 1 : 0} onChange={(e) => mode(e.target.value === '1')}>
            <option value="0">中文简历 · 建立新主简历</option>
            <option value="1">英文简历 · 匹配当前主简历</option>
          </select>
          <label className="uploader">
            <Upload />
            {loading ? '解析中…' : '选择简历文件'}
            <input
              type="file"
              hidden
              disabled={loading}
              accept=".txt,.md,.pdf,.docx"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                e.target.value = ''
                load(true)
                try {
                  write(await extract(file))
                } catch (err) {
                  toast((err as Error).message || '文件解析失败')
                } finally {
                  load(false)
                }
              }}
            />
          </label>
          <TextEditor
            id="import-text"
            label="简历文本"
            rows={8}
            placeholder={'或在此粘贴简历文本…\n建议使用个人简介、工作经历、项目经历等独立小标题。'}
            value={text}
            onChange={write}
          />
          <footer>
            <button className="btn" onClick={close}>
              取消
            </button>
            <button
              className="btn primary"
              disabled={!text.trim() || loading}
              onClick={() => {
                if (!Object.values(parsed.cells).some((c) => c.zh.trim()))
                  return toast('未识别出内容，请检查简历文本')
                const result = en ? alignEnglish(db, parsed) : parsed
                if (
                  en &&
                  !Object.keys(result.cells).some((k) => result.cells[k].en !== db.cells[k]?.en)
                )
                  return toast('未匹配到新的译文，请核对中英文简历的章节和顺序')
                review(result)
              }}
            >
              核对识别结果
            </button>
          </footer>
        </>
      ) : (
        <>
          <p className="notice">
            {en
              ? '按类别和顺序匹配，覆盖下方列出的英文译文。未匹配内容不导入，请核实顺序。'
              : '确认后将替换主简历并移除旧岗位版本，保留投递记录。请先备份现有数据。'}
          </p>
          <div className="review">
            {result.rows.map((r) => (
              <div key={r.id}>
                <b>{groups[r.g]}</b>
                {fields[r.g].map((f) => {
                  const k = key(r.id, f),
                    val = result.cells[k]?.[en ? 'en' : 'zh']
                  return (
                    val &&
                    (!en || db.cells[k]?.en !== val) &&
                    (en ? (
                      <div className="import-translation-pair" key={f}>
                        <div>
                          <small>{labels[f]} · 中文</small>
                          <p>{db.cells[k]?.zh || '未填写'}</p>
                        </div>
                        <div>
                          <small>English</small>
                          <p>{val}</p>
                        </div>
                      </div>
                    ) : (
                      <p key={f}>
                        {labels[f]} · {val}
                      </p>
                    ))
                  )
                })}
              </div>
            ))}
          </div>
          <footer>
            <button className="btn" onClick={() => review(undefined)}>
              返回修改
            </button>
            <button
              className="btn primary"
              onClick={() => {
                replace({ ...result, jobs: db.jobs, updated: Date.now() })
                edit('', en ? 'en' : 'zh')
                toast('导入完成，请核对各栏信息')
              }}
            >
              确认导入
            </button>
          </footer>
        </>
      )}
    </>
  )
}
