import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LockKeyhole, CloudCheck } from 'lucide-react'
import { blank, parseBackup, type DB } from './model'
import './remote.css'

export type Workspace = { db: DB; revision: number }
export const remote = import.meta.env.VITE_STORAGE === 'mysql'
async function api(action: string, method = 'GET', data?: unknown) {
  const response = await fetch('/cv/api/' + action, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw response.status
  return response.json()
}
function Login({ success }: { success: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      className="remote-login panel"
      onSubmit={async (e) => {
        e.preventDefault()
        const password = new FormData(e.currentTarget).get('password')
        setBusy(true)
        try {
          await api('login', 'POST', { password })
          success()
        } catch (code) {
          setError(
            code === 401
              ? '密码不正确，请重试'
              : code === 429
                ? '请稍后再试'
                : '暂时无法登录，请检查服务连接',
          )
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="brand">
        <img src="/cv/logo.svg" alt="" />
        简历方舟
      </div>
      <h1>登录个人工作区</h1>
      <p>登录后可在不同设备上管理你的简历和岗位版本。</p>
      <label>
        登录密码
        <input
          required
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="请输入工作区密码"
        />
      </label>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        <LockKeyhole />
        {busy ? '登录中…' : '登录'}
      </button>
    </form>
  )
}
export function RemoteGate({ children }: { children: (initial: Workspace) => ReactNode }) {
  const [workspace, set] = useState<Workspace>()
  const [status, update] = useState('loading')
  async function load() {
    update('loading')
    try {
      const data = await api('workspace')
      if (!Number.isSafeInteger(data.revision)) throw Error()
      set({
        db:
          data.db === null && data.revision === 0 ? blank() : parseBackup(JSON.stringify(data.db)),
        revision: data.revision,
      })
    } catch (e) {
      update(e === 401 ? 'login' : 'unavailable')
    }
  }
  useEffect(() => {
    void load()
  }, [])
  if (workspace) return children(workspace)
  return (
    <div className="remote-screen">
      {status === 'login' ? (
        <Login success={load} />
      ) : (
        <div className="remote-login panel">
          <CloudCheck />
          <p>
            {status === 'loading'
              ? '正在加载工作区…'
              : '工作区加载失败。请检查网络或数据库连接后重试。'}
          </p>
          {status === 'unavailable' && (
            <button className="btn primary" onClick={load}>
              重新加载
            </button>
          )}
        </div>
      )}
    </div>
  )
}

type Status = 'saved' | 'saving' | 'error' | 'login' | 'conflict' | 'invalid'
export function useRemoteSave(initial: Workspace | undefined, db: DB) {
  const [status, show] = useState<Status>('saved')
  const queue = useRef({
    revision: initial?.revision ?? 0,
    latest: db,
    saved: db,
    running: false,
    blocked: false,
  })
  // Serialize writes and send the most recent snapshot after each acknowledgment.
  async function flush() {
    const q = queue.current
    if (q.running || q.blocked || q.latest === q.saved || !initial) return
    q.running = true
    show('saving')
    try {
      while (q.latest !== q.saved) {
        const current = q.latest
        const ack = await api('workspace', 'PUT', { revision: q.revision, db: current })
        if (ack.revision !== q.revision + 1) throw Error()
        q.revision = ack.revision
        q.saved = current
      }
      show('saved')
    } catch (code) {
      q.blocked = true
      show(
        code === 409
          ? 'conflict'
          : code === 401
            ? 'login'
            : [413, 422].includes(Number(code))
              ? 'invalid'
              : 'error',
      )
    } finally {
      q.running = false
    }
  }
  useEffect(() => {
    if (!initial) return
    const q = queue.current
    q.latest = db
    if (q.latest === q.saved || q.blocked) return
    show('saving')
    const timer = window.setTimeout(flush, 350)
    return () => clearTimeout(timer)
  }, [db, initial])
  useEffect(() => {
    if (!initial) return
    const before = (e: BeforeUnloadEvent) => {
      if (queue.current.saved !== queue.current.latest) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const hide = () => {
      if (document.hidden) void flush()
    }
    window.addEventListener('beforeunload', before)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('beforeunload', before)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [initial])
  const retry = () => {
    queue.current.blocked = false
    void flush()
  }
  async function logout() {
    if (queue.current.saved !== queue.current.latest) return
    await api('logout', 'POST', {})
    location.reload()
  }
  const banner =
    status === 'login' ? (
      <div className="remote-screen remote-expired">
        <Login success={retry} />
      </div>
    ) : status !== 'saved' && status !== 'saving' ? (
      <div className="notice remote-warning">
        {status === 'conflict'
          ? '其他页面已保存了更新。请先导出本页备份，再刷新加载最新内容。'
          : status === 'invalid'
            ? '数据过大或格式有误，请先导出备份。'
            : '暂时无法保存到服务器，请检查连接或导出备份。'}
        {status !== 'conflict' && (
          <button className="link" onClick={retry}>
            重试保存
          </button>
        )}
      </div>
    ) : null
  return { status, banner, logout }
}
