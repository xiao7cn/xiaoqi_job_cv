import { zipSync } from 'fflate'
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { build } from 'vite'
const extension = Object.fromEntries(
  readdirSync('extension').map((file) => [file, readFileSync('extension/' + file)]),
)
writeFileSync('public/resume-ark-extension.zip', zipSync(extension))
if (process.argv.includes('--portable')) {
  const { output } = await build({
    logLevel: 'error',
    build: {
      write: false,
      cssCodeSplit: false,
      rolldownOptions: { output: { codeSplitting: false } },
    },
  })
  let html = output.find((a) => a.fileName === 'index.html').source
  const inline = (s, path, value) => s.replaceAll('/' + path, () => value)
  let js = output.find((a) => a.type === 'chunk').code
  let css = output.find((a) => a.fileName.endsWith('.css')).source
  for (const [file, type] of [
    ['sky.svg', 'image/svg+xml'],
    ['logo.svg', 'image/svg+xml'],
    ['resume-ark-extension.zip', 'application/zip'],
  ]) {
    const url = 'data:' + type + ';base64,' + readFileSync('public/' + file, 'base64')
    html = inline(html, file, url)
    js = inline(js, file, url)
    css = inline(css, file, url)
  }
  const worker = output.find((a) => a.fileName.endsWith('.mjs'))
  js = inline(
    js,
    worker.fileName,
    'data:text/javascript;base64,' + Buffer.from(worker.source).toString('base64'),
  )
  html = html
    .replace(/<script [^>]+><\/script>/, '')
    .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
    .replace(
      '</body>',
      () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script></body>',
    )
  mkdirSync('release', { recursive: true })
  writeFileSync('release/ResumeArk.html', html)
}
