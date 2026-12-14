import React, { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Files,
  Send,
  Settings,
  PanelLeft,
  ChevronRight,
  CloudCheck,
  Star,
  Plus,
  Upload,
  Search,
  LayoutGrid,
  List,
  ArrowUpDown,
  Ellipsis,
  PenLine,
  Copy,
  Trash2,
  Eye,
  X,
  Check,
  ArrowLeft,
  Download,
  BookOpen,
  RefreshCw,
  ArrowRight,
  Bookmark,
  ChevronDown,
  Clock3,
  FolderOpen,
  Palette,
  FileText,
} from 'lucide-react'
import {
  blank,
  change,
  getCell,
  langs,
  literal,
  pending,
  version,
  parseBackup,
  type DB,
  type Version,
  type Lang,
  type Group,
} from './model'
import { resumeFilename } from './resume'
import { demo } from './demo'
import { Document, shade, colors } from './Document'
import { Editor, ImportForm, translate, download } from './tools'
import { Jobs } from './Jobs'
import { Beautify } from './Beautify'
import { RemoteGate, useRemoteSave, remote, type Workspace } from './Remote'
import './style.css'
import './forms.css'
import './design.css'

const storage = 'resume-ark-1'
const nav = ['我的简历', '投递中心', '简历美化', '数据设置']
const icons = [Files, Send, Palette]
const date = (n: number) =>
  new Date(n)
    .toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
    .replaceAll('/', '.')
const ago = (n: number) => {
  const m = Math.floor((Date.now() - n) / 60000)
  return m < 1
    ? '刚刚'
    : m < 60
      ? m + ' 分钟前'
      : m < 1440
        ? Math.floor(m / 60) + ' 小时前'
        : m < 10080
          ? Math.floor(m / 1440) + ' 天前'
          : date(n)
}
let storageFailed = false
function load() {
  try {
    const raw = localStorage.getItem(storage)
    return raw ? parseBackup(raw) : demo()
  } catch {
    // Do not overwrite unreadable local data.
    storageFailed = true
    return blank()
  }
}
type Modal =
  | 'new'
  | 'copy'
  | 'rename'
  | 'import'
  | 'help'
  | 'delete'
  | 'reset'
  | 'restore'
  | 'preview'
  | 'jobs'
  | ''
function App({ initial }: { initial?: Workspace }) {
  const [db, set] = useState(() => initial?.db ?? load()),
    [page, go] = useState(0),
    [collapsed, collapse] = useState(false)
  const [modal, show] = useState<Modal>(''),
    [id, select] = useState(''),
    [menu, toggle] = useState(''),
    [query, search] = useState(''),
    [list, view] = useState(false),
    [sort, order] = useState('最近更新')
  const [name, rename] = useState(''),
    [color, pick] = useState(0),
    [l, language] = useState<Lang>('zh'),
    [g, section] = useState<Group>('info')
  const [msg, say] = useState(''),
    [saved, save] = useState(true),
    [restore, backup] = useState<DB>()
  const cloud = useRemoteSave(initial, db)
  const timer = useRef<number>(0)
  const toast = (text: string) => {
    say(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 3200)
  }
  useEffect(() => {
    if (remote) return
    try {
      if (storageFailed) throw Error()
      localStorage.setItem(storage, JSON.stringify(db))
      save(true)
    } catch {
      save(false)
    }
  }, [db])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        show('')
        toggle('')
        collapse(false)
      }
    }
    const sync = (e: StorageEvent) => {
      if (e.key === storage && e.newValue) {
        set(parseBackup(e.newValue))
        show('')
        go(0)
      }
    }
    window.addEventListener('keydown', key)
    if (!remote) window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const v = db.versions.find((x) => x.id === id)
  const [docMode, setDocMode] = useState<Lang>('zh')
  const [wordBusy, setWordBusy] = useState(false)
  const outputMissing = pending(db, v, docMode)
  function update(fn: (d: DB, v?: Version) => void) {
    set((old) => {
      const d = structuredClone(old)
      fn(
        d,
        d.versions.find((x) => x.id === id),
      )
      return d
    })
  }
  function navigate(n: number) {
    go(n)
    collapse(false)
    window.scrollTo(0, 0)
    show('')
    toggle('')
  }
  function edit(target = '', lang: Lang = 'zh', group: Group = 'info') {
    select(target)
    language(lang)
    section(group)
    navigate(4)
  }
  function open(m: Modal, t?: Version) {
    select(t?.id ?? '')
    rename(m === 'rename' ? t!.name : m === 'copy' ? t!.name + ' 副本' : '')
    pick(t?.color ?? db.versions.length % 6)
    show(m)
    language('zh')
    if (m === 'preview') setDocMode('zh')
  }
  function star(t: Version) {
    update((d) => {
      const x = d.versions.find((a) => a.id === t.id)!
      x.star = !x.star
    })
  }
  const matched = db.versions
    .filter((x) => x.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) =>
      sort === '按名称'
        ? a.name.localeCompare(b.name, 'zh')
        : sort === '收藏优先'
          ? Number(b.star) - Number(a.star) || b.time - a.time
          : b.time - a.time,
    )
  const print = () => {
    if (outputMissing.length) {
      toast('有未翻译字段，请先补全译文')
      return
    }
    const title = document.title
    document.title = resumeFilename(db, v, docMode)
    try {
      window.print()
    } finally {
      document.title = title
    }
  }
  async function word() {
    if (wordBusy) return
    if (outputMissing.length) return toast('有未翻译字段，请先补全译文')
    setWordBusy(true)
    try {
      await (await import('./word')).exportWord(db, v, docMode)
    } catch {
      toast('Word 生成失败，请重试')
    } finally {
      setWordBusy(false)
    }
  }
  function pdf() {
    if (outputMissing.length) return toast('请先补全当前语言的译文')
    show('preview')
    requestAnimationFrame(() => requestAnimationFrame(print))
  }
  const [busy, wait] = useState(false)
  const [autoStatus, setAutoStatus] = useState('中文修改后自动翻译，英文可直接手工校对')
  async function sync(lang: Lang, manual = true) {
    if (busy || lang === 'zh') return
    const todo = pending(db, v, lang)
    if (!todo.length) {
      if (manual) toast('译文已是最新')
      return
    }
    wait(true)
    try {
      const out = await translate(
        todo.map((x) => x.c.zh),
        lang,
        manual,
      )
      update((d, target) => {
        if (id && !target) return
        todo.forEach(({ k, c }, i) => {
          const cur = getCell(d, target, k)
          if (out[i] && cur.zh === c.zh && !cur[lang])
            change(d, target?.over[k] ? target : undefined, k, lang, out[i])
        })
      })
      if (lang === 'en')
        setAutoStatus(
          out.every(Boolean) ? '英文已同步，可直接手工校对' : '部分字段待翻译，可重试或手工填写',
        )
      if (manual) toast('已同步 ' + out.filter(Boolean).length + ' 个字段')
    } catch (e) {
      if (lang === 'en') setAutoStatus((e as Error).message)
      if (manual) toast((e as Error).message)
    } finally {
      wait(false)
    }
  }
  // Give a field requested by the user priority over the background translator.
  const [manualFields, setManualFields] = useState<{ owner?: string; k: string }[]>([])
  async function translateOne(k: string, text: string) {
    const request = { owner: v?.id, k }
    setManualFields((active) => [...active, request])
    try {
      if (literal(text)) return text
      const [result] = await translate([text], 'en', true)
      return result
    } finally {
      setManualFields((active) => active.filter((item) => item !== request))
    }
  }
  // Only source changes or pending translations schedule work. Status-only renders do not retry.
  const dirty = [undefined, ...db.versions].flatMap((target) =>
    pending(db, target, 'en')
      .filter(
        (x) =>
          (!target || target.over[x.k]) &&
          !manualFields.some((item) => item.owner === target?.id && item.k === x.k),
      )
      .map((x) => ({ ...x, owner: target?.id })),
  )
  const translatingField = manualFields.length > 0
  const translationKey = JSON.stringify(dirty.map((x) => [x.owner, x.k, x.c.zh]))
  useEffect(() => {
    if (busy) return
    if (!dirty.length) {
      setAutoStatus(translatingField ? '正在翻译所选字段…' : '英文已同步，可直接手工校对')
      return
    }
    setAutoStatus('等待自动翻译…')
    let current = true
    const timer = setTimeout(async () => {
      if (current) setAutoStatus('正在自动翻译…')
      try {
        const out = await translate(
          dirty.map((x) => x.c.zh),
          'en',
          false,
        )
        if (!current) return
        if (out.some(Boolean))
          set((old) => {
            const d = structuredClone(old)
            dirty.forEach(({ owner, k, c }, i) => {
              const dest = owner ? d.versions.find((x) => x.id === owner)?.over[k] : d.cells[k]
              if (dest && dest.zh === c.zh && !dest.en && out[i]) dest.en = out[i]
            })
            return d
          })
        if (current)
          setAutoStatus(
            out.every(Boolean)
              ? '英文已同步，可直接手工校对'
              : '部分内容需启用浏览器翻译模型，或在下方手工填写',
          )
      } catch (e) {
        if (current) setAutoStatus((e as Error).message)
      }
    }, 850)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [translationKey, busy, translatingField])
  const helpers = { db, v, l, g, language, section, update, edit, toast, sync, busy, autoStatus }
  const current = page === 4 ? v?.name || '主简历' : nav[page]
  const stars = db.versions.filter((t) => t.star)
  return (
    <div className={'app' + (collapsed ? ' collapsed' : '')} onClick={() => toggle('')}>
      <div className="scrim" onClick={() => collapse(false)} />
      <aside>
        <div className="brand">
          <img src={remote ? '/cv/logo.svg' : '/logo.svg'} />
          简历方舟
        </div>
        <div className="sidenav">
          <div className="caption">工作空间</div>
          {icons.slice(0, 3).map((Icon, i) => (
            <button
              key={i}
              className={page === i || (i === 0 && page === 4) ? 'active' : ''}
              onClick={() => {
                if (i !== 2 || page !== 4) select('')
                if (i === 2) setDocMode(page === 4 ? l : 'zh')
                navigate(i)
              }}
            >
              <Icon />
              {nav[i]}
            </button>
          ))}
          <hr />
          <div className="caption">
            星标简历 <Star size={13} />
          </div>
          {stars.map((t) => (
            <button className="shortcut" key={t.id} onClick={() => edit(t.id)} style={shade(t)}>
              <span className="dot" />
              <span className="clip">{t.name}</span>
            </button>
          ))}
          {!stars.length && <small>点击星标即可收藏版本</small>}
        </div>
        <div className="bottom">
          <button onClick={() => show('help')}>
            <BookOpen />
            使用指南
          </button>
          <button className={page === 3 ? 'active' : ''} onClick={() => navigate(3)}>
            <Settings />
            数据设置
          </button>
          <hr />
          <button className="person" onClick={() => navigate(3)}>
            <span className="avatar">{db.cells['info.name']?.zh.slice(0, 1) || '我'}</span>
            <div>
              <b className="clip">{db.cells['info.name']?.zh || '个人用户'}</b>
              <small>{db.demo ? '示例工作区' : '个人工作区'}</small>
            </div>
            <ChevronRight size={15} />
          </button>
        </div>
      </aside>
      <main>
        <div className="topbar">
          <button aria-label="切换侧栏" onClick={() => collapse(!collapsed)}>
            <PanelLeft />
          </button>
          <i />
          <span>工作空间</span>
          <ChevronRight size={14} />
          {page === 4 && (
            <>
              <button onClick={() => navigate(0)}>我的简历</button>
              <ChevronRight size={14} />
            </>
          )}
          <b className="clip">{current}</b>
          <div className={'saved' + (!saved ? ' danger' : '')}>
            <CloudCheck />
            {remote
              ? cloud.status === 'saved'
                ? '已保存到 MySQL'
                : cloud.status === 'saving'
                  ? '正在保存…'
                  : '尚未同步'
              : saved
                ? '已自动保存'
                : '未保存，请导出备份'}
          </div>
        </div>
        <div className="wrap">
          {remote && cloud.banner}
          {!saved && (
            <p className="notice">
              无法保存至浏览器。请在关闭前到数据设置导出备份，并检查浏览器的本地存储权限和可用空间。
            </p>
          )}
          {page === 0 && (
            <>
              <div className="heading">
                <h1>我的简历</h1>
                <div className="actions">
                  <button className="btn" onClick={() => open('import')}>
                    <Upload />
                    导入简历
                  </button>
                  <button className="btn primary" onClick={() => open('new')}>
                    <Plus />
                    新建版本
                  </button>
                </div>
              </div>
              <div className="hero">
                <div className="heroTitle">
                  <h2>主简历</h2>
                  <span>
                    <RefreshCw />
                    同步源
                  </span>
                </div>
                <p>统一维护个人信息、技能与经历，自动同步到各岗位版本。</p>
                <div className="actions">
                  <button className="btn primary" onClick={() => edit()}>
                    <PenLine />
                    编辑主简历
                  </button>
                  <button className="link" onClick={() => open('preview')}>
                    预览
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
              <div className="toolbar">
                <h2>岗位版本</h2>
                <span className="count">{db.versions.length}</span>
                <div className="filters">
                  <label className="search">
                    <Search />
                    <input
                      placeholder="搜索简历版本"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    {query && (
                      <button aria-label="清除" onClick={() => search('')}>
                        <X />
                      </button>
                    )}
                  </label>
                  <label className="sort">
                    <ArrowUpDown />
                    {sort}
                    <ChevronDown size={14} />
                    <select aria-label="排序" value={sort} onChange={(e) => order(e.target.value)}>
                      {['最近更新', '按名称', '收藏优先'].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <div className="switch">
                    {[LayoutGrid, List].map((Icon, i) => (
                      <button
                        aria-label={i ? '列表' : '网格'}
                        key={i}
                        className={list === !!i ? 'on' : ''}
                        onClick={() => view(!!i)}
                      >
                        <Icon />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className={list ? 'list' : 'cards'}>
                {matched.map((t) => (
                  <div className="card" key={t.id} style={shade(t)}>
                    <button
                      className="card-edit"
                      aria-label={'编辑 ' + t.name}
                      onClick={() => edit(t.id)}
                    >
                      <div className="stage" aria-hidden="true">
                        <Document db={db} v={t} small />
                        <span className="peek">
                          <PenLine />
                          编辑简历
                        </span>
                      </div>
                      <div className="meta">
                        <span className="editname clip">{t.name}</span>
                        <div className="sub">
                          <Clock3 />
                          {ago(t.time)} 更新
                          <span className="divider" />
                          {pending(db, t, 'en').length ? '英文待同步' : '中 / EN'}
                        </div>
                      </div>
                    </button>
                    <button
                      className={'star' + (t.star ? ' starred' : '')}
                      title={t.star ? '取消星标' : '添加星标'}
                      onClick={() => star(t)}
                    >
                      <Star />
                    </button>
                    <button
                      className="more"
                      aria-label={'更多 ' + t.name}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggle(menu === t.id ? '' : t.id)
                      }}
                    >
                      <Ellipsis />
                    </button>
                    {menu === t.id && (
                      <div className="dropdown">
                        <button onClick={() => edit(t.id)}>
                          <PenLine />
                          编辑简历
                        </button>
                        <button onClick={() => open('rename', t)}>
                          <Bookmark />
                          版本设置
                        </button>
                        <button onClick={() => open('copy', t)}>
                          <Copy />
                          复制版本
                        </button>
                        <button onClick={() => open('preview', t)}>
                          <Download />
                          预览与导出
                        </button>
                        <button className="danger" onClick={() => open('delete', t)}>
                          <Trash2 />
                          删除版本
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {!query && (
                  <button className="addcard" onClick={() => open('new')}>
                    <Plus />
                    新建版本
                  </button>
                )}
              </div>
              {query && !matched.length && (
                <div className="empty">
                  <FolderOpen />
                  没有找到匹配的版本
                  <button className="link" onClick={() => search('')}>
                    清空搜索
                  </button>
                </div>
              )}
            </>
          )}
          {page === 4 && (
            <>
              <div className="heading">
                <button className="back" aria-label="返回我的简历" onClick={() => navigate(0)}>
                  <ArrowLeft />
                </button>
                <h1 className="clip">{current}</h1>
                <div className="actions">
                  <button
                    className="btn primary"
                    onClick={() => {
                      setDocMode(l)
                      show('preview')
                    }}
                  >
                    <Eye />
                    预览与导出
                  </button>
                </div>
              </div>
              {db.demo && !v && (
                <div className="notice demo">
                  当前是示例工作区，清空后即可从头填写。
                  <button className="link" onClick={() => show('reset')}>
                    清空示例
                  </button>
                </div>
              )}
              <Editor key={v?.id || 'master'} {...helpers} translateOne={translateOne} />
            </>
          )}
          {page === 1 && (
            <Jobs
              {...helpers}
              preview={(vid, lang) => {
                select(vid)
                language(lang)
                setDocMode(lang)
                show('preview')
              }}
            />
          )}
          {page === 2 && (
            <Beautify
              db={db}
              v={v}
              select={select}
              update={update}
              mode={docMode}
              setMode={setDocMode}
              pdf={pdf}
              word={word}
              wordBusy={wordBusy}
              missing={outputMissing.length}
              busy={busy}
              sync={() => sync(docMode)}
              correct={() => edit(id, docMode, outputMissing[0]?.g)}
            />
          )}
          {page === 3 && (
            <>
              <div className="heading">
                <h1>数据设置</h1>
              </div>
              <div className="panel settings">
                {remote ? (
                  <>
                    <h2>MySQL 工作区</h2>
                    <p>
                      已登录的设备共用同一份简历。旧版用户请在原浏览器导出 JSON
                      备份，再点击「恢复备份」迁移。恢复会覆盖当前工作区。
                    </p>
                    <button
                      className="link"
                      disabled={cloud.status !== 'saved'}
                      onClick={() =>
                        cloud.logout().catch(() => toast('退出失败，请检查网络后重试'))
                      }
                    >
                      退出登录
                    </button>
                  </>
                ) : (
                  <>
                    <h2>本地工作区</h2>
                    <p>
                      简历和投递记录保存在当前浏览器的本站数据中。更换浏览器、网址或清理缓存前，请导出
                      JSON 备份。
                    </p>
                  </>
                )}
                <div className="actions">
                  <button
                    className="btn primary"
                    onClick={() => download('简历方舟-' + date(Date.now()) + '.json', db)}
                  >
                    <Download />
                    导出备份
                  </button>
                  <label className="btn">
                    <Upload />
                    恢复备份
                    <input
                      hidden
                      type="file"
                      accept=".json"
                      onChange={async (e) => {
                        try {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (file) {
                            backup(parseBackup(await file.text()))
                            show('restore')
                          }
                        } catch {
                          toast('无法读取，请选择有效的简历方舟备份')
                        }
                      }}
                    />
                  </label>
                </div>
                <hr />
                <h2>{db.demo ? '清空示例工作区' : '清空工作区'}</h2>
                <p>清空全部个人资料、岗位版本和投递记录，开始维护全新的主简历。</p>
                <button className="btn danger" onClick={() => show('reset')}>
                  <Trash2 />
                  清空所有数据
                </button>
              </div>
            </>
          )}
        </div>
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show('')
          }}
        >
          <div className={'dialog ' + modal} role="dialog" aria-modal="true">
            <div className="dialoghead">
              <h2>
                {
                  {
                    new: '新建版本',
                    copy: '复制版本',
                    rename: '版本设置',
                    import: '导入简历',
                    help: '使用指南',
                    delete: '删除版本',
                    reset: '清空所有数据',
                    restore: '恢复备份',
                    preview: v?.name || '主简历',
                    jobs: '',
                  }[modal]
                }
              </h2>
              <button aria-label="关闭" onClick={() => show('')}>
                <X />
              </button>
            </div>
            {['new', 'copy', 'rename'].includes(modal) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (
                    !name.trim() ||
                    db.versions.some(
                      (x) => x.name === name.trim() && (modal !== 'rename' || x.id !== id),
                    )
                  )
                    return toast('请填写不同的版本名称')
                  if (modal === 'rename')
                    update((_, t) =>
                      Object.assign(t!, { name: name.trim(), color, time: Date.now() }),
                    )
                  else {
                    const t = version(name.trim(), color, modal === 'copy' ? v : undefined)
                    update((d) => d.versions.unshift(t))
                    search('')
                    edit(t.id)
                  }
                  show('')
                }}
              >
                <p>
                  {modal === 'new'
                    ? '从主简历创建，按岗位调整内容与项目顺序。'
                    : modal === 'copy'
                      ? '保留本版的独立修改，未修改的字段继续跟随主简历。'
                      : '调整版本名称与简历主题。'}
                </p>
                <label>
                  版本名称
                  <input
                    autoFocus
                    required
                    value={name}
                    maxLength={45}
                    placeholder="例如：高级后端工程师"
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <label>主题色</label>
                <div className="palette">
                  {colors.map((c, i) => (
                    <button
                      type="button"
                      aria-label={c}
                      key={c}
                      style={{ background: c }}
                      onClick={() => pick(i)}
                    >
                      {color === i && <Check />}
                    </button>
                  ))}
                </div>
                <footer>
                  <button type="button" className="btn" onClick={() => show('')}>
                    取消
                  </button>
                  <button className="btn primary">
                    {modal === 'rename' ? '保存' : '创建并编辑'}
                  </button>
                </footer>
              </form>
            )}
            {modal === 'preview' && (
              <>
                <div className="previewbar">
                  <select
                    aria-label="预览语言"
                    value={docMode}
                    onChange={(e) => setDocMode(e.target.value as Lang)}
                  >
                    {Object.entries(langs).map(([k, s]) => (
                      <option key={k} value={k}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <button className="btn" onClick={() => edit(id, docMode)}>
                    <PenLine />
                    编辑
                  </button>
                  <button className="btn" disabled={wordBusy} onClick={word}>
                    <FileText />
                    {wordBusy ? '正在生成…' : '导出 Word'}
                  </button>
                  <button className="btn primary" onClick={print}>
                    <Download />
                    导出 PDF
                  </button>
                </div>
                {!!outputMissing.length && (
                  <div className="notice">
                    有 {outputMissing.length} 个字段待翻译
                    <button className="link" disabled={busy} onClick={() => sync(docMode)}>
                      {busy ? '同步中…' : '同步译文'}
                    </button>
                  </div>
                )}
                <div className="previewbody">
                  <Document db={db} v={v} l={docMode} />
                </div>
              </>
            )}
            {modal === 'help' && (
              <div className="guide">
                <h3>01　建立主简历</h3>
                <p>
                  首次打开为示例工作区。到数据设置清空示例，或导入自己的简历。点击编辑主简历，逐项维护资料。
                </p>
                <h3>02　创建岗位版本</h3>
                <p>
                  版本默认继承主简历。修改某一项后该项独立，可随时恢复同步。点击岗位卡片直接编辑。右上角「预览与导出」可查看当前版本。更多菜单可复制或更换主题。
                </p>
                <h3>03　同步与导出</h3>
                <p>
                  编辑中文时自动更新英文，左右对照校对。到简历美化选择模板，切换中文或英文单独预览，导出当前语言。Word
                  导出为可编辑的 DOCX；PDF 在打印窗口选择“另存为 PDF”。
                </p>
                <h3>04　投递岗位</h3>
                <p>
                  在投递中心登记职位链接，导出任务并配合 Chrome 扩展投递。
                  {remote
                    ? '资料保存到 MySQL，请定期备份。'
                    : '数据仅保存在当前浏览器，请定期备份。'}
                </p>
              </div>
            )}
            {modal === 'import' && <ImportForm {...helpers} replace={set} close={() => show('')} />}
            {['delete', 'reset', 'restore'].includes(modal) && (
              <>
                <p>
                  {modal === 'delete'
                    ? '删除「' + v?.name + '」及其独立修改？主简历与投递记录会保留。'
                    : modal === 'restore'
                      ? '用备份替换整个工作区？当前资料、版本与投递记录将被覆盖。'
                      : '这将永久删除主简历、所有版本和投递记录。建议先导出备份。'}
                </p>
                <footer>
                  <button className="btn" onClick={() => show('')}>
                    取消
                  </button>
                  <button
                    className="btn red"
                    onClick={() => {
                      if (modal === 'delete')
                        update((d) => {
                          d.versions = d.versions.filter((x) => x.id !== id)
                        })
                      else {
                        set(modal === 'reset' ? blank() : restore!)
                        search('')
                        navigate(0)
                      }
                      show('')
                      toast('已完成')
                    }}
                  >
                    确认{modal === 'restore' ? '恢复' : '删除'}
                  </button>
                </footer>
              </>
            )}
          </div>
        </div>
      )}
      {msg && <div className="toast">{msg}</div>}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  remote ? <RemoteGate>{(initial) => <App initial={initial} />}</RemoteGate> : <App />,
)
