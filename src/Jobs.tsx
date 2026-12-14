import { TextEditor } from './TextEditor'
import { useState } from 'react'
import { Send, Plus, ExternalLink, Download, Trash2, PenLine } from 'lucide-react'
import {
  type Job,
  type Site,
  type Lang,
  langs,
  uid,
  sites,
  states,
  validUrl,
  pending,
  read,
  getCell,
} from './model'
import { download, type Props } from './tools'
export function Jobs({
  db,
  update,
  preview,
  toast,
}: Props & { preview: (id: string, l: Lang) => void }) {
  const [draft, set] = useState<Job>(),
    [filter, tab] = useState('全部'),
    [del, ask] = useState('')
  const jobs = db.jobs.filter((x) => filter === '全部' || x.status === filter)
  function task(j: Job) {
    const v = db.versions.find((x) => x.id === j.ver)
    if (j.ver && !v) return toast('此版本已删除，请重新选择')
    if (pending(db, v, j.lang).length) return toast('请先补全该版本的译文')
    const info = (f: string) => read(getCell(db, v, 'info.' + f), j.lang, f)
    if (!info('name') || !info('email')) return toast('请先完善姓名和邮箱')
    download(j.company + '-' + j.role + '.ark.json', {
      company: j.company,
      role: j.role,
      site: j.site,
      url: j.url,
      version: j.versionName,
      language: langs[j.lang],
      name: info('name'),
      email: info('email'),
      phone: info('phone'),
      city: info('city'),
      website: info('url'),
    })
  }
  return (
    <>
      <div className="heading">
        <h1>投递中心</h1>
        <button
          className="btn primary"
          onClick={() =>
            set({
              id: uid(),
              company: '',
              role: '',
              site: 'BOSS直聘',
              url: '',
              ver: '',
              versionName: '主简历',
              lang: 'zh',
              status: states[0],
              time: Date.now(),
              note: '',
            })
          }
        >
          <Plus />
          添加职位
        </button>
      </div>
      <div className="panel jobhelp">
        <h2>招聘平台</h2>
        <div className="actions">
          {Object.entries(sites).map(([s, a]) => (
            <a className="btn" key={s} href={a[1]} target="_blank" rel="noreferrer">
              {s}
              <ExternalLink />
            </a>
          ))}
        </div>
        <details>
          <summary>如何使用自动投递助手？</summary>
          <p>
            1.{' '}
            <a
              href={
                import.meta.env.VITE_STORAGE === 'mysql'
                  ? '/cv/resume-ark-extension.zip'
                  : '/resume-ark-extension.zip'
              }
              download="resume-ark-extension.zip"
            >
              下载 Chrome 扩展
            </a>
            ，解压后到 chrome://extensions 开启开发者模式，选择“加载已解压的扩展程序”。
          </p>
          <p>
            2. 添加职位详情页链接，选择版本与语言，保存简历 PDF
            并下载投递任务。在浏览器中登录相应平台，打开该职位详情页。
          </p>
          <p>
            3. 打开扩展，选择任务文件和 PDF。核对职位后授权本次操作。助手会尝试填写表单、附加 PDF
            并点击投递。平台也可能使用站内简历，请先核对；BOSS
            的立即沟通仅开启对话。登录、问卷、跳转或无法识别页面时请手动继续。
          </p>
          <p>4. 以平台回执为准，在此更新状态。任务文件含联系方式，请妥善保管。</p>
        </details>
      </div>
      <div className="tabs">
        {['全部', ...states].map((s) => (
          <button key={s} className={s === filter ? 'active' : ''} onClick={() => tab(s)}>
            {s}
          </button>
        ))}
      </div>
      {!jobs.length && (
        <div className="panel empty">
          <Send />
          {filter === '全部' ? '还没有投递记录，点击「添加职位」开始' : '此状态暂无职位'}
        </div>
      )}
      {jobs.map((j) => (
        <div className="panel job" key={j.id}>
          <div className="row">
            <h2>
              <a href={j.url} target="_blank" rel="noreferrer">
                {j.role} <ExternalLink size={15} />
              </a>
            </h2>
            <select
              value={j.status}
              onChange={(e) =>
                update((d) => {
                  d.jobs.find((x) => x.id === j.id)!.status = e.target.value
                })
              }
            >
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button aria-label="修改" onClick={() => set(j)}>
              <PenLine />
            </button>
            <button aria-label="删除" onClick={() => ask(j.id)}>
              <Trash2 />
            </button>
          </div>
          <p>
            {j.company}　·　{j.site}　·　{j.versionName} / {langs[j.lang]}　·　
            {new Date(j.time).toLocaleDateString()}
          </p>
          {j.note && <p>{j.note}</p>}
          <div className="actions">
            {del === j.id ? (
              <>
                <button
                  className="btn danger"
                  onClick={() =>
                    update((d) => {
                      d.jobs = d.jobs.filter((x) => x.id !== j.id)
                    })
                  }
                >
                  确认删除
                </button>
                <button className="btn" onClick={() => ask('')}>
                  取消
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn"
                  disabled={!!j.ver && !db.versions.some((x) => x.id === j.ver)}
                  onClick={() => preview(j.ver, j.lang)}
                >
                  预览简历 PDF
                </button>
                <button className="btn" onClick={() => task(j)}>
                  <Download />
                  下载投递任务
                </button>
              </>
            )}
          </div>
        </div>
      ))}
      {draft && (
        <div className="overlay">
          <form
            className="dialog"
            onSubmit={(e) => {
              e.preventDefault()
              if (!validUrl(draft.site, draft.url))
                return toast('请使用对应平台的 HTTPS 职位详情页链接')
              const versionName = draft.ver
                ? db.versions.find((x) => x.id === draft.ver)?.name
                : '主简历'
              if (!versionName) return toast('请选择有效版本')
              update((d) => {
                d.jobs = [{ ...draft, versionName }, ...d.jobs.filter((x) => x.id !== draft.id)]
              })
              set(undefined)
              tab('全部')
            }}
          >
            <h2>职位信息</h2>
            <div className="formgrid">
              <label>
                招聘平台
                <select
                  value={draft.site}
                  onChange={(e) => set({ ...draft, site: e.target.value as Site })}
                >
                  {Object.keys(sites).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                公司
                <input
                  required
                  value={draft.company}
                  onChange={(e) => set({ ...draft, company: e.target.value })}
                />
              </label>
              <label className="wide">
                职位名称
                <input
                  required
                  value={draft.role}
                  onChange={(e) => set({ ...draft, role: e.target.value })}
                />
              </label>
              <label className="wide">
                职位链接
                <input
                  type="url"
                  required
                  value={draft.url}
                  placeholder={sites[draft.site][1]}
                  onChange={(e) => set({ ...draft, url: e.target.value })}
                />
              </label>
              <label>
                简历版本
                <select value={draft.ver} onChange={(e) => set({ ...draft, ver: e.target.value })}>
                  <option value="">主简历</option>
                  {db.versions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                语言
                <select
                  value={draft.lang}
                  onChange={(e) => set({ ...draft, lang: e.target.value as Lang })}
                >
                  {Object.entries(langs).map(([k, s]) => (
                    <option value={k} key={k}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <div className="wide">
                <label htmlFor="job-note">备注</label>
                <TextEditor
                  key={draft.id}
                  id="job-note"
                  label="备注"
                  rows={3}
                  value={draft.note}
                  onChange={(note) => set({ ...draft, note })}
                />
              </div>
            </div>
            <footer>
              <button className="btn" type="button" onClick={() => set(undefined)}>
                取消
              </button>
              <button className="btn primary">保存职位</button>
            </footer>
          </form>
        </div>
      )}
    </>
  )
}
