// A small plain-text format. No HTML is ever executed or injected.
export type Format = 'bold' | 'italic' | 'bullet' | 'number'
export function formatSelection(text: string, start: number, end: number, kind: Format) {
  if (kind === 'bold' || kind === 'italic') {
    const mark = kind === 'bold' ? '**' : '*'
    const selected = text.slice(start, end) || '文字'
    if (
      text.slice(start - mark.length, start) === mark &&
      text.slice(end, end + mark.length) === mark
    ) {
      return {
        text: text.slice(0, start - mark.length) + selected + text.slice(end + mark.length),
        start: start - mark.length,
        end: end - mark.length,
      }
    }
    return {
      text: text.slice(0, start) + mark + selected + mark + text.slice(end),
      start: start + mark.length,
      end: start + mark.length + selected.length,
    }
  }
  const a = text.lastIndexOf('\n', start - 1) + 1
  const next = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end)
  const b = next < 0 ? text.length : next
  const lines = text.slice(a, b).split('\n')
  const remove = lines.every((line) =>
    kind === 'bullet' ? /^- /.test(line) : /^\d+\. /.test(line),
  )
  const block = lines
    .map((line, i) => {
      const clean = line.replace(/^(?:- |\d+\. )/, '')
      return remove ? clean : (kind === 'bullet' ? '- ' : i + 1 + '. ') + clean
    })
    .join('\n')
  return { text: text.slice(0, a) + block + text.slice(b), start: a, end: a + block.length }
}
// Translate the text fragments, leaving emphasis and list markers intact.
export async function translateFormatted(text: string, run: (text: string) => Promise<string>) {
  const tokens = text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\n)/g)
  return (
    await Promise.all(
      tokens.map(async (part, i) => {
        if (!part || part === '\n') return part
        const lead =
          i === 0 || tokens[i - 1] === '\n' ? part.match(/^(?:- |\d+\. )/)?.[0] || '' : ''
        const body = part.slice(lead.length)
        const mark =
          body.startsWith('**') && body.endsWith('**')
            ? '**'
            : body.startsWith('*') && body.endsWith('*')
              ? '*'
              : ''
        const content = mark ? body.slice(mark.length, -mark.length) : body
        if (!content.trim()) return part
        const prefix = content.match(/^\s*/)?.[0] || ''
        const suffix = content.match(/\s*$/)?.[0] || ''
        return lead + mark + prefix + (await run(content.trim())) + suffix + mark
      }),
    )
  ).join('')
}
