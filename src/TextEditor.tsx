import { useLayoutEffect, useRef, useState } from 'react'
import { Bold, Italic, List, ListOrdered, Undo2, Redo2, Eye, ChevronDown } from 'lucide-react'
import { formatSelection, type Format } from './format'
import { RichText } from './RichText'
import type { Cell } from './model'

// Keep translations alongside the original text, since changing Chinese invalidates them.
export type FieldState = { cell: Cell; inherited: boolean }
type Position = { start: number; end: number; scroll: number }
type Revision = Position & { text: string; field?: FieldState }
export type TextHistory = { past: Revision[]; future: Revision[]; text: string; source?: string }

function position(el: HTMLTextAreaElement): Position {
  return { start: el.selectionStart, end: el.selectionEnd, scroll: el.scrollTop }
}

function append(stack: Revision[], entry: Revision) {
  // Bound both the number of edits and the memory used by large pasted documents.
  let size = entry.text.length
  let i = stack.length
  while (i > 0 && stack.length - i < 79 && (size += stack[i - 1].text.length) <= 2000000) i--
  return [...stack.slice(i), entry]
}

const formats = [
  ['bold', Bold, '加粗'],
  ['italic', Italic, '斜体'],
  ['bullet', List, '无序列表'],
  ['number', ListOrdered, '有序列表'],
] as const

export function TextEditor({
  id,
  value,
  label,
  onChange,
  rich = false,
  rows = 5,
  placeholder,
  field,
  histories,
  source,
}: {
  id: string
  value: string
  label: string
  onChange: (text: string, prior?: FieldState) => void
  rich?: boolean
  rows?: number
  placeholder?: string
  field?: FieldState
  histories?: Map<string, TextHistory>
  source?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const selection = useRef<Position>({ start: 0, end: 0, scroll: 0 })
  const pending = useRef<Position | null>(null)
  const group = useRef<{ type: string; end: number; time: number } | null>(null)
  const composing = useRef(false)
  const [history, setHistory] = useState<TextHistory>(
    () => histories?.get(id) ?? { text: value, source, past: [], future: [] },
  )

  useLayoutEffect(() => {
    // Translation, restoring inheritance, and a new source text start a new editing context.
    if (history.text !== value || history.source !== source) {
      group.current = null
      setHistory({ text: value, source, past: [], future: [] })
      return
    }
    histories?.set(id, history)
    const el = ref.current
    if (el && pending.current) {
      const { start, end, scroll } = pending.current
      pending.current = null
      el.focus({ preventScroll: true })
      el.setSelectionRange(start, end)
      el.scrollTop = scroll
      selection.current = position(el)
    }
  }, [history, value, source, id, histories])

  function snapshot(pos: Position): Revision {
    return { ...pos, text: value, field }
  }

  function edit(text: string, before: Position, after: Position, type: string) {
    if (text === value) return
    const previous = group.current
    const time = Date.now()
    const ime = type === 'insertCompositionText'
    const continuous =
      ime || ['insertText', 'deleteContentBackward', 'deleteContentForward'].includes(type)
    const merge =
      continuous &&
      previous?.type === type &&
      (ime ||
        (before.start === before.end &&
          previous.end === before.start &&
          time - previous.time < 750))
    group.current = continuous ? { type, end: after.end, time } : null
    selection.current = after
    setHistory({
      past: merge ? history.past : append(history.past, snapshot(before)),
      future: [],
      text,
      source,
    })
    onChange(text)
  }

  function travel(redo: boolean) {
    const el = ref.current
    const stack = redo ? history.future : history.past
    const next = stack.at(-1)
    if (!el || !next || composing.current) return
    group.current = null
    const current = snapshot(position(el))
    pending.current = next
    setHistory({
      text: next.text,
      source,
      past: redo ? append(history.past, current) : stack.slice(0, -1),
      future: redo ? stack.slice(0, -1) : append(history.future, current),
    })
    onChange(next.text, next.field)
  }

  function apply(kind: Format) {
    const before = position(ref.current!)
    const next = formatSelection(value, before.start, before.end, kind)
    const after = { start: next.start, end: next.end, scroll: before.scroll }
    pending.current = after
    edit(next.text, before, after, 'format')
  }

  // The native event also covers undo from a phone keyboard or the context menu.
  useLayoutEffect(() => {
    const el = ref.current!
    function beforeInput(event: InputEvent) {
      if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
        if (event.cancelable) {
          event.preventDefault()
          travel(event.inputType === 'historyRedo')
        }
      } else selection.current = position(el)
    }
    el.addEventListener('beforeinput', beforeInput)
    return () => el.removeEventListener('beforeinput', beforeInput)
  })

  return (
    <>
      <div className={'richeditor' + (rich ? ' rich' : '')}>
        <div className="formatbar" role="toolbar" aria-label={label + (rich ? '排版' : '编辑')}>
          <div className="history-buttons">
            <button
              type="button"
              title="撤销 (Ctrl / ⌘ + Z)"
              aria-label="撤销"
              disabled={!history.past.length}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => travel(false)}
            >
              <Undo2 />
              <span>撤销</span>
            </button>
            <button
              type="button"
              title="重做 (Ctrl / ⌘ + Shift + Z)"
              aria-label="重做"
              disabled={!history.future.length}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => travel(true)}
            >
              <Redo2 />
              <span>重做</span>
            </button>
          </div>
          {rich && (
            <div className="format-buttons">
              {formats.map(([kind, Icon, name]) => (
                <button
                  type="button"
                  key={kind}
                  title={name}
                  aria-label={name}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => apply(kind)}
                >
                  <Icon />
                </button>
              ))}
            </div>
          )}
        </div>
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          aria-label={label}
          value={value}
          placeholder={placeholder}
          onSelect={(e) => {
            selection.current = position(e.currentTarget)
          }}
          onCompositionStart={() => {
            composing.current = true
            group.current = null
          }}
          onCompositionEnd={() => {
            composing.current = false
            group.current = null
          }}
          onBlur={() => {
            group.current = null
          }}
          onKeyDown={(e) => {
            if (
              !(e.ctrlKey || e.metaKey) ||
              e.altKey ||
              e.nativeEvent.isComposing ||
              composing.current
            )
              return
            const key = e.key.toLowerCase()
            if (key === 'z' || key === 'y') {
              e.preventDefault()
              travel(key === 'y' || e.shiftKey)
            }
          }}
          onChange={(e) => {
            const el = e.currentTarget
            const type = composing.current
              ? 'insertCompositionText'
              : (e.nativeEvent as InputEvent).inputType
            edit(el.value, selection.current, position(el), type)
          }}
        />
      </div>
      {rich && (
        <details className="richpreview" open>
          <summary>
            <Eye />
            排版效果
            <ChevronDown />
          </summary>
          {value ? <RichText text={value} /> : <div className="preview-empty">输入后预览排版</div>}
        </details>
      )}
    </>
  )
}
