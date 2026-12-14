function Inline({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g)
        .map((s, i) =>
          s.startsWith('**') && s.endsWith('**') ? (
            <b key={i}>{s.slice(2, -2)}</b>
          ) : s.startsWith('*') && s.endsWith('*') ? (
            <em key={i}>{s.slice(1, -1)}</em>
          ) : (
            s
          ),
        )}
    </>
  )
}
export function RichText({ text }: { text: string }) {
  const lines = text.split('\n')
  const result = []
  for (let i = 0; i < lines.length; i++) {
    const kind = /^- /.test(lines[i]) ? 'ul' : /^\d+\. /.test(lines[i]) ? 'ol' : ''
    if (kind) {
      const items = []
      const pattern = kind === 'ul' ? /^- / : /^\d+\. /
      const start = kind === 'ol' ? Number(lines[i].match(/^\d+/)![0]) : undefined
      do {
        items.push(
          <li key={i}>
            <Inline text={lines[i].replace(pattern, '')} />
          </li>,
        )
        i++
      } while (i < lines.length && pattern.test(lines[i]))
      result.push(
        kind === 'ul' ? (
          <ul key={i}>{items}</ul>
        ) : (
          <ol key={i} start={start}>
            {items}
          </ol>
        ),
      )
      i--
    } else
      result.push(
        <div className="textline" key={i}>
          {lines[i] ? <Inline text={lines[i]} /> : <br />}
        </div>,
      )
  }
  return <div className="richtext">{result}</div>
}
