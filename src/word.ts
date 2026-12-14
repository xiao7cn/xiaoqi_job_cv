import {
  Document as WordDocument,
  ImageRun,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  TextWrappingType,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableCell,
  TableRow,
  WidthType,
  BorderStyle,
  AlignmentType,
  LevelFormat,
  ShadingType,
  VerticalAlign,
} from 'docx'
import { type DB, type Version, type Lang, getCell, read, key } from './model.ts'
import { designFor, type TemplateId } from './design.ts'
import { ornamentUrl } from './ornament.ts'
import { heading, resumeFilename, resumeSections, resumeText, skillText } from './resume.ts'
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const plainBorders = {
  top: none,
  bottom: none,
  left: none,
  right: none,
  insideHorizontal: none,
  insideVertical: none,
}
function runs(text: string, color = '334155', size = 20) {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map(
    (s) =>
      new TextRun({
        text:
          s.startsWith('**') && s.endsWith('**')
            ? s.slice(2, -2)
            : s.startsWith('*') && s.endsWith('*')
              ? s.slice(1, -1)
              : s,
        bold: s.startsWith('**') && s.endsWith('**'),
        italics: s.startsWith('*') && !s.startsWith('**') && s.endsWith('*'),
        color,
        size,
      }),
  )
}
// Rasterize just the ornament for older Word readers. All résumé text stays editable.
async function headerDrawing(id: TemplateId, color: string) {
  if (typeof document === 'undefined') return []
  const canvas = document.createElement('canvas')
  canvas.width = 600
  canvas.height = 240
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const image = new Image()
  image.src = ornamentUrl(id, color)
  await image.decode()
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return [
    new ImageRun({
      type: 'png',
      data: canvas.toDataURL('image/png'),
      transformation: { width: 140, height: 56 },
      floating: {
        horizontalPosition: {
          relative: HorizontalPositionRelativeFrom.COLUMN,
          align: HorizontalPositionAlign.RIGHT,
        },
        verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
        layoutInCell: true,
        wrap: { type: TextWrappingType.NONE },
      },
    }),
  ]
}
export async function createWord(db: DB, v: Version | undefined, l: Lang) {
  const design = designFor(db, v),
    accent = design.color.slice(1),
    width = 10080
  const drawing = await headerDrawing(design.id, design.color)
  const inset = drawing.length ? { right: 2350 } : undefined
  const rule = design.id === 'executive' ? 'C9A975' : accent
  const serif = design.id === 'executive' || design.id === 'editorial'
  const field = (f: string) => read(getCell(db, v, key('info', f)), l, f)
  let listIndex = 0
  const paragraphs = (text: string, rich = false) => {
    const instance = listIndex++
    return text.split('\n').map((line) => {
      const bullet = rich && /^- /.test(line),
        number = rich && /^\d+\. /.test(line)
      const clean = rich ? line.replace(/^(?:- |\d+\. )/, '') : line
      return new Paragraph({
        children: rich ? runs(clean) : [new TextRun({ text: clean })],
        spacing: { after: 60, line: 290 },
        ...(bullet ? { bullet: { level: 0 } } : {}),
        ...(number ? { numbering: { reference: 'numbered', level: 0, instance } } : {}),
      })
    })
  }
  const cell = (children: Paragraph[], head = false) =>
    new TableCell({
      children: children.length ? children : [new Paragraph('')],
      width: { size: width, type: WidthType.DXA },
      verticalAlign: VerticalAlign.TOP,
      margins: {
        top: head ? 150 : 90,
        bottom: head ? 150 : 90,
        left: head ? 200 : 0,
        right: head ? 200 : 0,
      },
      borders: head
        ? {
            ...plainBorders,
            bottom: {
              color: rule,
              style: design.id === 'minimal' ? BorderStyle.DOUBLE : BorderStyle.SINGLE,
              size: 12,
            },
          }
        : plainBorders,
      ...(head
        ? {
            shading: {
              fill:
                design.id === 'executive'
                  ? '174C45'
                  : design.id === 'editorial'
                    ? 'FAF1EB'
                    : design.id === 'minimal'
                      ? 'FFFFFF'
                      : 'F0F5FF',
              type: ShadingType.CLEAR,
            },
          }
        : {}),
    })
  const table = (rows: TableRow[]) =>
    new Table({
      rows,
      width: { size: width, type: WidthType.DXA },
      columnWidths: [width],
      borders: plainBorders,
      layout: 'fixed',
    })
  const dark = design.id === 'executive',
    color = dark ? 'FFFFFF' : accent
  const profile = table([
    new TableRow({
      cantSplit: true,
      children: [
        cell(
          [
            new Paragraph({
              children: [
                ...drawing,
                new TextRun({ text: field('name'), size: 42, bold: true, color }),
              ],
              indent: inset,
              spacing: { after: 80 },
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: field('title'),
                  size: 24,
                  color: dark ? 'FFFFFF' : '334155',
                }),
              ],
              indent: inset,
              spacing: { after: 140 },
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: ['phone', 'email', 'city', 'url']
                    .map(field)
                    .filter(Boolean)
                    .join('    ·    '),
                  size: 18,
                  color: dark ? 'D5E7E3' : '55657C',
                }),
              ],
              spacing: { after: 40 },
            }),
          ],
          true,
        ),
      ],
    }),
  ])
  const children: (Paragraph | Table)[] = [
    profile,
    new Paragraph({ spacing: { after: 40 }, children: [] }),
  ]
  for (const { g, rows } of resumeSections(db, v, l)) {
    const titleRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        cell([
          new Paragraph({
            children: [new TextRun({ text: heading(g, l), color: accent, bold: true, size: 24 })],
            spacing: { before: 100, after: 100 },
            border: { bottom: { color: rule, style: BorderStyle.SINGLE, size: 4, space: 3 } },
            keepNext: true,
          }),
        ]),
      ],
    })
    const entryRows = rows.map((row) => {
      if (g === 'skill') {
        const { name, detail } = skillText(db, v, row.id, l)
        return new TableRow({
          children: [
            cell([
              new Paragraph({
                children: [
                  new TextRun({ text: name, bold: true }),
                  new TextRun({ text: detail ? '     ' + detail : '', color: accent, size: 19 }),
                ],
              }),
            ]),
          ],
        })
      }
      const t = resumeText(db, v, row.id, l),
        content: Paragraph[] = []
      if (t.title)
        content.push(
          new Paragraph({
            children: [new TextRun({ text: t.title, bold: true, size: 22 })],
            spacing: { after: 40 },
            keepNext: true,
          }),
        )
      if (t.dates)
        content.push(
          new Paragraph({
            children: [new TextRun({ text: t.dates, color: '64748B', size: 18 })],
            spacing: { after: 50 },
            keepNext: true,
          }),
        )
      if (t.sub)
        content.push(
          new Paragraph({
            children: [new TextRun({ text: t.sub, color: accent, size: 20 })],
            spacing: { after: 70 },
            keepNext: true,
          }),
        )
      content.push(...paragraphs(t.desc, g === 'summary' || g === 'strength'))
      if (t.tech)
        content.push(
          new Paragraph({
            children: [new TextRun({ text: t.tech, color: '64748B', size: 18 })],
            spacing: { before: 50, after: 80 },
          }),
        )
      return new TableRow({ children: [cell(content)] })
    })
    children.push(
      table([titleRow, ...entryRows]),
      new Paragraph({ children: [], spacing: { after: 30 } }),
    )
  }
  const word = new WordDocument({
    creator: 'Resume Ark',
    title: resumeFilename(db, v, l) + ' · ' + (l === 'en' ? design.id : design.name),
    styles: {
      default: {
        document: {
          run: {
            font: {
              ascii: serif ? 'Georgia' : 'Calibri',
              hAnsi: serif ? 'Georgia' : 'Calibri',
              eastAsia: serif ? 'Noto Serif CJK SC' : 'Noto Sans CJK SC',
            },
            size: 20,
            color: '334155',
          },
          paragraph: { spacing: { line: 290 } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'numbered',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 320, hanging: 260 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 900, bottom: 900, left: 913, right: 913 },
          },
        },
        children,
      },
    ],
  })
  return Packer.toBlob(word)
}
export async function exportWord(db: DB, v: Version | undefined, mode: Lang) {
  const blob = await createWord(db, v, mode)
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.href = url
  a.download = resumeFilename(db, v, mode) + '.docx'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
