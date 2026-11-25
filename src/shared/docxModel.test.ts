import { describe, expect, it } from 'vitest'
import { noteToDocx, sanitizeDocxModel, tint, type DocxBlock, type DocxRun } from './docxModel'

const blocks = (html: string): DocxBlock[] =>
  noteToDocx(new DOMParser().parseFromString(html, 'text/html'))
const runs = (html: string): DocxRun[] => {
  const b = blocks(html)[0]
  return b.t === 'p' ? b.runs : []
}
const texts = (list: DocxBlock[]): string[] =>
  list.flatMap((b) => (b.t === 'p' ? [b.runs.map((r) => r.text ?? '|').join('')] : []))

describe('note lue en blocs Word', () => {
  it('mise en forme, imbriquée ; espaces comme à l’écran', () => {
    expect(
      runs('<p>\n  Du <strong>gras <em>penché</em></strong>,   <span class="r">rouge</span>\n</p>')
    ).toEqual([
      { text: 'Du ' },
      { text: 'gras ', bold: true },
      { text: 'penché', bold: true, italics: true },
      { text: ', ' },
      { text: 'rouge', color: 'B3392B' }
    ])
    expect(runs('<p><mark>a</mark><span class="hl-blue">b</span>H<sub>2</sub></p>')).toEqual([
      { text: 'a', fill: 'FFF3B0' },
      { text: 'b', fill: 'D6EEFF' },
      { text: 'H' },
      { text: '2', sub: true }
    ])
  })

  it('couleur écrite à la main : gardée si elle se lit sur du blanc', () => {
    expect(runs('<p><span style="color: #aa0000">x</span></p>')[0].color).toBe('AA0000')
    expect(runs('<p><span style="color: rgb(240, 240, 240)">x</span></p>')[0].color).toBeUndefined()
  })

  it('liens web seulement', () => {
    expect(runs('<p><a href="https://a.fr">x</a></p>')[0].link).toBe('https://a.fr')
    for (const href of ['autre.html', 'javascript:alert(1)', 'file:///C:/x']) {
      expect(runs(`<p><a href="${href}">x</a></p>`)).toEqual([{ text: 'x' }])
    }
  })

  it('titres, citation, légende, étiquette', () => {
    const list = blocks(
      '<h1>A</h1><h3>B</h3><h6>C</h6><blockquote><p>D</p></blockquote><div class="caption">E</div>' +
        '<div class="step"><span class="label">F</span><p>G</p></div>'
    )
    expect(list.slice(0, 5).map((b) => (b.t === 'p' ? b.style : ''))).toEqual([
      'h1',
      'h3',
      'h4',
      'quote',
      'caption'
    ])
    const step = list[5]
    expect(step).toMatchObject({ t: 'box', kind: 'left', border: '4A8FE7' })
    expect(step.t === 'box' && step.blocks[0]).toMatchObject({ style: 'label' })
  })

  it('listes : niveaux, numéros qui repartent, une seule puce par élément', () => {
    const list = blocks(
      '<ul><li>Un</li><li><p>Deux</p><p>suite</p><ul><li>a</li></ul></li></ul><ol><li>x</li></ol><ol><li>y</li></ol>'
    ).map((b) => (b.t === 'p' ? b : null)!)
    expect(list.map((p) => p.list?.level ?? null)).toEqual([0, 0, null, 1, 0, 0])
    expect(list[4].list!.ordered).toBe(true)
    expect(list[4].list!.id).not.toBe(list[5].list!.id)
  })

  it('code : lignes, couleurs et retraits gardés', () => {
    const b = blocks('<pre><code>\n<span class="k">def</span> f():\n    return 1\n</code></pre>')[0]
    expect(b).toEqual({
      t: 'code',
      lines: [[{ text: 'def', color: '0B5CAD' }, { text: ' f():' }], [{ text: '    return 1' }]]
    })
  })

  it('tableau : fusions, en-têtes, fonds', () => {
    const b = blocks(
      '<table><tr><th>A</th><th>B</th></tr><tr><td class="bg-red" rowspan="2">1</td><td>2</td></tr></table>'
    )[0]
    if (b.t !== 'table') throw new Error('tableau attendu')
    expect(b.grid).toBe(true)
    expect(b.rows[0][0]).toMatchObject({ header: true, fill: 'E3F2FD' })
    expect(b.rows[1][0]).toMatchObject({ rowspan: 2, fill: tint('EF4444', 0.25) })
  })

  it('colonnes et cartes côte à côte ; encadrés', () => {
    const [duo, nodes, result, note] = blocks(
      '<div class="duo"><div><p>a</p></div><div><p>b</p></div></div>' +
        '<div class="nodes"><div class="node red"><p>1</p></div><div class="node"><p>2</p></div>' +
        '<div class="node"><p>3</p></div><div class="node"><p>4</p></div></div>' +
        '<div class="result"><p>r</p></div><div class="note"><p>n</p></div>'
    )
    expect(duo.t === 'table' && duo.rows.map((r) => r.length)).toEqual([2])
    expect(nodes.t === 'table' && nodes.rows.map((r) => r.length)).toEqual([3, 1])
    expect(nodes.t === 'table' && nodes.rows[0][0].border).toBe('EF4444')
    expect(result).toMatchObject({ t: 'box', kind: 'all', blocks: [{ align: 'center' }] })
    expect(note).toMatchObject({ t: 'box', kind: 'dashed' })
  })

  it('dessins à leur place ; rien d’actif ni d’interne', () => {
    const list = blocks(
      '<p>a <svg class="ico" data-nf-pic="0"></svg> b</p><div class="canvas" data-nf-pic="1"><div class="node">x</div></div>' +
        '<mjx-container display="true" data-nf-pic="2"><svg></svg></mjx-container>' +
        '<script>alert(1)</script><style>.a{}</style><iframe src="x"></iframe><p></p>'
    )
    expect(list).toEqual([
      { t: 'p', runs: [{ text: 'a ' }, { picture: 0 }, { text: ' b' }] },
      { t: 'p', runs: [{ picture: 1 }] },
      { t: 'p', runs: [{ picture: 2 }], align: 'center' }
    ])
  })

  it('texte hors paragraphe, bloc replié, image absente', () => {
    expect(texts(blocks('nu<div>div</div><p><img src="x.png" alt="Plan"></p>'))).toEqual([
      'nu',
      'div',
      '[Plan]'
    ])
    expect(blocks('<details><summary>Q</summary><p>R</p></details>')[0]).toMatchObject({ t: 'box' })
  })
})

describe('modèle reçu par le main', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo='

  it('valeurs inconnues retirées, images douteuses vidées sans décaler les autres', () => {
    const m = sanitizeDocxModel({
      pictures: [
        { data: 'data:image/svg+xml;base64,AAAA', w: 10, h: 10, alt: 'x' },
        { data: PNG, w: 99999, h: 5, alt: 3 }
      ],
      blocks: [
        {
          t: 'p',
          style: 'evil',
          align: 'center',
          runs: [
            { text: 'a\u0000b', color: 'zz', fill: 'FFFFFF', link: 'javascript:1', bold: 1 },
            { picture: 0 },
            { picture: 1 },
            { picture: 7 },
            { text: 4 }
          ]
        },
        { t: 'inconnu' },
        null,
        { t: 'box', border: 'rouge', kind: 'x', blocks: [{ t: 'rule' }] }
      ]
    })!
    expect(m.pictures.map((p) => [p.data, p.w])).toEqual([
      ['', 10],
      [PNG, 4000]
    ])
    expect(m.blocks).toEqual([
      { t: 'p', align: 'center', runs: [{ text: 'ab', fill: 'FFFFFF' }, { picture: 1 }] },
      { t: 'box', border: '8B949E', fill: 'F4F5F7', kind: 'left', blocks: [{ t: 'rule' }] }
    ])
  })

  it('illisible ou trop profond', () => {
    for (const bad of [null, 'x', {}, { blocks: [] }, { blocks: 'x', pictures: [] }]) {
      expect(sanitizeDocxModel(bad)).toBeNull()
    }
    let deep: unknown = { t: 'rule' }
    for (let i = 0; i < 100; i++) deep = { t: 'box', blocks: [deep] }
    expect(JSON.stringify(sanitizeDocxModel({ blocks: [deep], pictures: [] }))).not.toContain(
      'rule'
    )
  })
})
