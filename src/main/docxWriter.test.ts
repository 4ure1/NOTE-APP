import { describe, expect, it } from 'vitest'
import zlib from 'zlib'
import { buildDocx } from './docxWriter'
import type { DocxModel } from '../shared/docxModel'

/** Fichiers d'un .docx (zip), par le répertoire central. */
function unzip(zip: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>()
  let at = zip.readUInt32LE(zip.lastIndexOf(Buffer.from('PK\u0005\u0006')) + 16)
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const method = zip.readUInt16LE(at + 10)
    const size = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const local = zip.readUInt32LE(at + 42)
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const data = zip.subarray(start, start + size)
    out.set(name, method ? zlib.inflateRawSync(data) : Buffer.from(data))
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
  }
  return out
}

const write = async (model: DocxModel, title = 'Titre'): Promise<Map<string, Buffer>> =>
  unzip(await buildDocx(title, model))
const xml = (files: Map<string, Buffer>): string => files.get('word/document.xml')!.toString('utf8')

describe('fichier Word', () => {
  it('texte échappé, styles, lien, titre', async () => {
    const files = await write({
      pictures: [],
      blocks: [
        { t: 'p', style: 'h2', runs: [{ text: 'A < B & C' }] },
        { t: 'p', runs: [{ text: 'gras', bold: true, color: 'B3392B' }, { break: true }] },
        { t: 'p', runs: [{ text: 'site', link: 'https://a.fr/?x=1&y=2' }] }
      ]
    })
    const doc = xml(files)
    expect(doc).toContain('A &lt; B &amp; C')
    expect(doc).toMatch(/w:pStyle w:val="Heading2"/)
    expect(doc).toContain('<w:b/>')
    expect(doc).toContain('w:val="B3392B"')
    expect(doc).toMatch(/w:pStyle w:val="Title"/)
    expect(files.get('word/_rels/document.xml.rels')!.toString()).toContain(
      'https://a.fr/?x=1&amp;y=2'
    )
  })

  it('titre de la note identique : pas écrit deux fois', async () => {
    const doc = xml(
      await write({ pictures: [], blocks: [{ t: 'p', style: 'h1', runs: [{ text: 'Titre' }] }] })
    )
    expect(doc.match(/Titre/g)).toHaveLength(1)
  })

  it('chaque liste numérotée a sa numérotation', async () => {
    const files = await write({
      pictures: [],
      blocks: [1, 2].map((id) => ({
        t: 'p' as const,
        runs: [{ text: 'x' }],
        list: { id, ordered: true, level: 0 }
      }))
    })
    const ids = Array.from(xml(files).matchAll(/w:numId w:val="(\d+)"/g), (m) => m[1])
    expect(new Set(ids).size).toBe(2)
  })

  it('tableau, encadré, code : le dernier élément d’une case est un paragraphe', async () => {
    const doc = xml(
      await write({
        pictures: [],
        blocks: [
          {
            t: 'table',
            grid: true,
            rows: [
              [{ blocks: [], header: true, colspan: 2 }],
              [
                {
                  blocks: [{ t: 'box', border: 'EF4444', fill: 'FFFFFF', kind: 'left', blocks: [] }]
                },
                { blocks: [], fill: 'FAD1D1' }
              ]
            ]
          },
          { t: 'code', lines: [[{ text: '  a' }], [], [{ text: 'b' }]] }
        ]
      })
    )
    for (const cell of doc.split('</w:tc>').slice(0, -1)) expect(cell).toMatch(/<\/w:p>$|<w:p\/>$/)
    expect(doc).toContain('w:gridSpan w:val="2"')
    expect(doc).toContain('xml:space="preserve">  a<')
    expect(doc.match(/<w:br\/>/g)).toHaveLength(2)
  })

  it('images : réduites à la page, une image vide est ignorée', async () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const files = await write({
      pictures: [
        { data: 'data:image/png;base64,' + png, w: 2000, h: 500, alt: 'Plan' },
        { data: '', w: 1, h: 1, alt: '' }
      ],
      blocks: [{ t: 'p', runs: [{ picture: 0 }, { picture: 1 }, { picture: 9 }] }]
    })
    const media = Array.from(files.keys()).filter((n) => n.startsWith('word/media/'))
    expect(media).toHaveLength(1)
    expect(files.get(media[0])!.toString('base64')).toBe(png)
    const [, cx] = /wp:extent cx="(\d+)"/.exec(xml(files))!
    expect(Number(cx) / 9525).toBe(642)
  })

  it('formule dans une phrase : descendue ; seule sur sa ligne : non', async () => {
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const pictures = [{ data: 'data:image/png;base64,' + png, w: 40, h: 20, alt: 'f', drop: 8 }]
    const inside = xml(
      await write({ pictures, blocks: [{ t: 'p', runs: [{ text: 'a ' }, { picture: 0 }] }] })
    )
    expect(inside).toMatch(/<w:r><w:rPr><w:position w:val="-6pt"\/><\/w:rPr><w:drawing>/)
    expect(
      xml(await write({ pictures, blocks: [{ t: 'p', runs: [{ picture: 0 }] }] }))
    ).not.toContain('w:position')
  })

  it('note vide : un fichier valide quand même', async () => {
    expect(xml(await write({ pictures: [], blocks: [] }))).toContain('Titre')
  })
})
