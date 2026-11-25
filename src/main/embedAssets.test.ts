import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { embedLocalAssets, localAssetPath } from './embedAssets'

let root: string
let notes: string
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47])
const DATA = 'data:image/png;base64,' + PNG.toString('base64')

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-embed-'))
  notes = path.join(root, 'notes')
  fs.mkdirSync(path.join(notes, 'Cours', 'img'), { recursive: true })
  fs.writeFileSync(path.join(notes, 'Cours', 'img', 'a b.png'), PNG)
  fs.writeFileSync(path.join(notes, 'logo.png'), PNG)
  fs.writeFileSync(
    path.join(notes, 'Cours', 'style.css'),
    '.x{background:url(img/a%20b.png)}</style>'
  )
  fs.writeFileSync(path.join(root, 'secret.png'), PNG)
})
afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

const run = (html: string): ReturnType<typeof embedLocalAssets> =>
  embedLocalAssets(html, notes, 'Cours/note.html')

describe('localAssetPath', () => {
  it('relatif à la note ; null hors du dossier ou en ligne', () => {
    expect(localAssetPath('img/a%20b.png?x=1#y', 'Cours/n.html')).toBe('Cours/img/a b.png')
    expect(localAssetPath('../logo.png', 'Cours/n.html')).toBe('logo.png')
    for (const url of [
      '../../secret.png',
      'https://a.fr/x.png',
      '//a.fr/x',
      '/x.png',
      '#a',
      'data:x',
      'C:/x.png'
    ]) {
      expect(localAssetPath(url, 'Cours/n.html')).toBeNull()
    }
  })
})

describe('embedLocalAssets', () => {
  it('images de la note et d’un dossier parent écrites dans le fichier', () => {
    const r = run('<p>a&nbsp;b</p><img alt="x" src="img/a%20b.png"><img src=\'../logo.png\'>')
    expect(r.html).toBe(`<p>a&nbsp;b</p><img alt="x" src="${DATA}"><img src='${DATA}'>`)
    expect(r.embedded).toBe(2)
    expect(r.missing).toEqual([])
  })

  it('feuille de style locale et ses images ; elle ne peut pas fermer sa balise', () => {
    const r = run('<link rel="stylesheet" href="style.css">')
    expect(r.html).toContain(`url("${DATA}")`)
    expect(r.html.match(/<\/style>/g)).toHaveLength(1)
  })

  it('arrière-plans : balise style et attribut', () => {
    const r = run(
      '<style>.a{background:url("img/a b.png")}</style><div style="background: url(../logo.png)">x</div>'
    )
    expect(r.html).toContain(`.a{background:url("${DATA}")}`)
    expect(r.html).toContain(`style="background: url(&quot;${DATA}&quot;)"`)
  })

  it('jamais un fichier hors du dossier de notes ou interne', () => {
    const html =
      '<img src="../../secret.png"><img src="../.config.json"><img src="file:///C:/x.png">'
    const r = run(html)
    expect(r.html).toBe(html)
    expect(r.embedded).toBe(0)
    expect(r.missing).toHaveLength(3)
  })

  it('image absente signalée, image en ligne comptée, data: intacte', () => {
    const html =
      '<img src="absente.png"><img src="https://a.fr/b.png"><img src="data:image/png;base64,AA">'
    const r = run(html)
    expect(r.html).toBe(html)
    expect(r.missing).toEqual(['absente.png'])
    expect(r.remote).toBe(1)
  })

  it('adresse sans guillemets, « > » dans un attribut, vidéo signalée', () => {
    expect(run('<img src=../logo.png>').html).toBe(`<img src="${DATA}">`)
    expect(run('<img alt="a > b" src="../logo.png">').html).toBe(`<img alt="a > b" src="${DATA}">`)
    expect(run('<video src="film.mp4"></video>').missing).toEqual(['film.mp4'])
  })

  it('un exemple de code, un lien ou un script n’est pas touché', () => {
    const html =
      '<a href="../logo.png">l</a><script src="x.js"></script>' +
      '<pre>&lt;div style="background: url(../logo.png)"&gt;</pre>'
    expect(run(html).html).toBe(html)
  })
})
