import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  RunProperties,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild
} from 'docx'
import type { DocxBlock, DocxCell, DocxModel, DocxParagraph, DocxRun } from '../shared/docxModel'

/** Modèle (src/shared/docxModel.ts) → fichier Word. */

// A4, marges de 2 cm : 17 cm de texte, en pixels d'image (96 par pouce)
const PAGE_WIDTH = 642
const MARGIN = 1134

const HEADINGS = {
  h1: HeadingLevel.HEADING_1,
  h2: HeadingLevel.HEADING_2,
  h3: HeadingLevel.HEADING_3,
  h4: HeadingLevel.HEADING_4
} as const
const ALIGN = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  both: AlignmentType.JUSTIFIED
} as const

const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const line = (
  color: string,
  size: number,
  style: (typeof BorderStyle)[keyof typeof BorderStyle] = BorderStyle.SINGLE
): { style: typeof style; size: number; color: string } => ({ style, size, color })

function imageOf(
  model: DocxModel,
  index: number,
  maxWidth: number,
  inText: boolean
): ImageRun | null {
  const p = model.pictures[index]
  const m = p && /^data:image\/(png|jpeg|gif);base64,(.+)$/.exec(p.data)
  if (!m) return null
  const scale = Math.min(1, maxWidth / p.w, 900 / p.h)
  const image = new ImageRun({
    type: m[1] === 'jpeg' ? 'jpg' : (m[1] as 'png' | 'gif'),
    data: Buffer.from(m[2], 'base64'),
    transformation: {
      width: Math.max(1, Math.round(p.w * scale)),
      height: Math.max(1, Math.round(p.h * scale))
    },
    altText: { name: p.alt || 'Image', title: p.alt || 'Image', description: p.alt || 'Image' }
  })
  // Formule ou icône dans une phrase : descendue sous la ligne. ImageRun ne prend pas de mise en forme de
  // texte, elle est ajoutée à son élément <w:r>.
  const drop = inText && p.drop ? Math.round(p.drop * scale * 0.75 * 2) / 2 : 0
  if (drop) {
    const root = (image as unknown as { root: unknown[] }).root
    root.unshift(new RunProperties({ position: `-${drop}pt` }))
  }
  return image
}

function textRun(r: DocxRun, extra: { font?: string; size?: number } = {}): TextRun {
  return new TextRun({
    text: r.text,
    bold: r.bold,
    italics: r.italics,
    underline: r.underline || r.link ? {} : undefined,
    strike: r.strike,
    subScript: r.sub,
    superScript: r.sup,
    color: r.color || (r.link ? '0B64AD' : undefined),
    shading: r.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: r.fill } : undefined,
    font: r.code ? 'Consolas' : extra.font,
    // Consolas paraît plus grand que le texte autour
    size: r.size || extra.size || (r.code ? 20 : undefined)
  })
}

function inline(model: DocxModel, runs: DocxRun[], maxWidth: number): ParagraphChild[] {
  const out: ParagraphChild[] = []
  const inText = runs.some((r) => r.text)
  for (const r of runs) {
    if (r.break) out.push(new TextRun({ break: 1 }))
    else if (r.picture !== undefined) {
      const image = imageOf(model, r.picture, maxWidth, inText)
      if (image) out.push(image)
    } else if (r.link) out.push(new ExternalHyperlink({ link: r.link, children: [textRun(r)] }))
    else out.push(textRun(r))
  }
  return out
}

function paragraph(model: DocxModel, p: DocxParagraph, maxWidth: number): Paragraph {
  const options: { -readonly [K in keyof IParagraphOptions]: IParagraphOptions[K] } = {
    children: inline(model, p.runs, maxWidth),
    alignment: p.align ? ALIGN[p.align] : undefined,
    spacing: { before: 60, after: 100 }
  }
  if (p.style && p.style in HEADINGS) {
    options.heading = HEADINGS[p.style as keyof typeof HEADINGS]
    options.spacing = undefined
    options.keepNext = true
  } else if (p.style === 'quote') {
    options.style = 'NoteQuote'
  } else if (p.style === 'caption') {
    options.style = 'NoteCaption'
  } else if (p.style === 'label') {
    options.style = 'NoteLabel'
    options.keepNext = true
  }
  if (p.list) {
    options.numbering = {
      reference: p.list.ordered ? 'num' + p.list.id : 'bullets',
      level: p.list.level
    }
    options.spacing = { before: 20, after: 40 }
  }
  return new Paragraph(options)
}

const small = (): Paragraph => new Paragraph({ spacing: { before: 0, after: 80 }, children: [] })

function cellChildren(
  model: DocxModel,
  blocks: DocxBlock[],
  maxWidth: number
): Array<Paragraph | Table> {
  const out = blocks.flatMap((b) => write(model, b, maxWidth))
  // Word exige un paragraphe à la fin d'une case
  if (!out.length || out[out.length - 1] instanceof Table) out.push(small())
  return out
}

function tableOf(
  model: DocxModel,
  rows: DocxCell[][],
  grid: boolean,
  maxWidth: number
): Array<Paragraph | Table> {
  const count = Math.max(...rows.map((r) => r.reduce((n, c) => n + (c.colspan || 1), 0)))
  const each = Math.max(40, Math.floor(maxWidth / Math.max(1, count)) - 22)
  const border = grid ? line('CFD2D8', 4) : NONE
  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.AUTOFIT,
    borders: {
      top: border,
      bottom: border,
      left: border,
      right: border,
      insideHorizontal: border,
      insideVertical: border
    },
    rows: rows.map(
      (cells) =>
        new TableRow({
          cantSplit: true,
          tableHeader: grid && cells.every((c) => c.header),
          children: cells.map((c) => {
            const own = c.border ? line(c.border, 8) : undefined
            return new TableCell({
              children: cellChildren(model, c.blocks, each * (c.colspan || 1)),
              columnSpan: c.colspan,
              rowSpan: c.rowspan,
              width: {
                size: Math.floor(100 / count) * (c.colspan || 1),
                type: WidthType.PERCENTAGE
              },
              shading: c.fill
                ? { type: ShadingType.CLEAR, color: 'auto', fill: c.fill }
                : undefined,
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              borders: own ? { top: own, bottom: own, left: own, right: own } : undefined
            })
          })
        })
    )
  })
  return [table, small()]
}

function write(model: DocxModel, b: DocxBlock, maxWidth: number): Array<Paragraph | Table> {
  switch (b.t) {
    case 'p':
      return [paragraph(model, b, maxWidth)]
    case 'rule':
      return [
        new Paragraph({
          children: [],
          border: { bottom: { ...line('CFD2D8', 6), space: 1 } },
          spacing: { before: 120, after: 160 }
        })
      ]
    case 'code': {
      const children: TextRun[] = []
      b.lines.forEach((runs, i) => {
        if (i) children.push(new TextRun({ break: 1, font: 'Consolas', size: 19 }))
        runs.forEach((r) => {
          if (r.text) children.push(textRun({ ...r, code: true, fill: undefined }, { size: 19 }))
        })
      })
      return [
        new Paragraph({
          children,
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F4F5' },
          border: {
            left: { ...line('38BDF8', 18), space: 8 },
            top: { ...line('F4F4F5', 4), space: 4 },
            bottom: { ...line('F4F4F5', 4), space: 4 }
          },
          indent: { left: 200, right: 60 },
          spacing: { before: 140, after: 180 }
        })
      ]
    }
    case 'table':
      return tableOf(model, b.rows, b.grid, maxWidth)
    case 'box': {
      const edge = b.kind === 'dashed' ? line(b.border, 10, BorderStyle.DASHED) : line(b.border, 10)
      const others = b.kind === 'left' ? NONE : edge
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  children: cellChildren(model, b.blocks, maxWidth - 40),
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: b.fill },
                  margins: { top: 100, bottom: 100, left: 200, right: 200 },
                  borders: {
                    left: b.kind === 'left' ? line(b.border, 36) : edge,
                    top: others,
                    bottom: others,
                    right: others
                  }
                })
              ]
            })
          ]
        }),
        small()
      ]
    }
  }
}

/** Listes numérotées du document : chacune reprend à 1. */
function orderedLists(blocks: DocxBlock[], found: Set<number>): Set<number> {
  for (const b of blocks) {
    if (b.t === 'p' && b.list?.ordered) found.add(b.list.id)
    else if (b.t === 'box') orderedLists(b.blocks, found)
    else if (b.t === 'table')
      for (const r of b.rows) for (const c of r) orderedLists(c.blocks, found)
  }
  return found
}

export async function buildDocx(title: string, model: DocxModel): Promise<Buffer> {
  const indent = (level: number): { left: number; hanging: number } => ({
    left: 500 + level * 400,
    hanging: 300
  })
  const levels = Array.from({ length: 9 }, (_, i) => i)
  const bullets = ['•', '◦', '▪']
  const body = model.blocks.flatMap((b) => write(model, b, PAGE_WIDTH))
  // Le titre choisi à l'export, sauf si la note commence déjà par lui
  const first = model.blocks.find((b) => b.t === 'p' && b.runs.length)
  const firstText =
    first && first.t === 'p' && first.style === 'h1'
      ? first.runs.map((r) => r.text || '').join('')
      : ''
  if (firstText.trim().toLowerCase() !== title.trim().toLowerCase()) {
    body.unshift(
      new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: title })] })
    )
  }
  if (!body.length) body.push(small())
  const heading = (
    size: number,
    color: string,
    before: number,
    after: number
  ): {
    run: { font: string; size: number; bold: boolean; color: string }
    paragraph: { spacing: { before: number; after: number } }
  } => ({
    run: { font: 'Trebuchet MS', size, bold: true, color },
    paragraph: { spacing: { before, after } }
  })
  const doc = new Document({
    title,
    creator: 'NOTE-APP',
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 22, color: '1A1A1A' } },
        title: heading(44, '09090B', 0, 200),
        heading1: heading(36, '09090B', 280, 140),
        heading2: heading(28, '0B64AD', 280, 120),
        heading3: heading(24, '8A3D86', 220, 100),
        heading4: heading(22, '333333', 180, 80)
      },
      paragraphStyles: [
        {
          id: 'NoteQuote',
          name: 'Citation de note',
          basedOn: 'Normal',
          run: { italics: true, color: '3F3F46' },
          paragraph: {
            indent: { left: 300 },
            border: { left: { ...line('A1A1AA', 18), space: 10 } }
          }
        },
        {
          id: 'NoteCaption',
          name: 'Légende de note',
          basedOn: 'Normal',
          run: { italics: true, size: 19, color: '555B66' }
        },
        {
          id: 'NoteLabel',
          name: 'Étiquette de note',
          basedOn: 'Normal',
          run: { font: 'Trebuchet MS', bold: true, size: 21, color: '0B64AD' }
        }
      ]
    },
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: levels.map((level) => ({
            level,
            format: LevelFormat.BULLET,
            text: bullets[level % 3],
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: indent(level) } }
          }))
        },
        ...Array.from(orderedLists(model.blocks, new Set<number>()), (id) => ({
          reference: 'num' + id,
          levels: levels.map((level) => ({
            level,
            format: level % 2 ? LevelFormat.LOWER_LETTER : LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: indent(level) } }
          }))
        }))
      ]
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN }
          }
        },
        children: body
      }
    ]
  })
  return Packer.toBuffer(doc)
}
