import { describe, expect, it } from 'vitest'
import { decidePreviewSync, hasMathMarkers, splitNoteDocument } from './previewSync'

const doc = (body: string, head = '<title>T</title>'): string =>
  `<!DOCTYPE html>\n<html>\n<head>${head}</head>\n<body class="x">\n${body}\n</body>\n</html>`

describe('mise à jour de l’aperçu sans rechargement', () => {
  it('découpe une note complète ou un fragment', () => {
    expect(splitNoteDocument(doc('<p>a</p>'))).toEqual({
      beforeBody: '<!DOCTYPE html>\n<html>\n<head><title>T</title></head>\n',
      bodyOpen: '<body class="x">',
      body: '\n<p>a</p>\n'
    })
    expect(splitNoteDocument('<p>a</p>')).toEqual({
      beforeBody: '',
      bodyOpen: '',
      body: '<p>a</p>'
    })
    // <head> sans <body> : forme inhabituelle
    expect(splitNoteDocument('<head></head><p>a</p>')).toBeNull()
  })

  it('texte modifié dans le body : mise à jour sur place', () => {
    expect(decidePreviewSync(doc('<p>a</p>'), doc('<p>ab</p>'))).toEqual({
      kind: 'patch',
      body: '\n<p>ab</p>\n'
    })
    expect(decidePreviewSync('<p>a</p>', '<p>a</p><p>b</p>')).toEqual({
      kind: 'patch',
      body: '<p>a</p><p>b</p>'
    })
  })

  it('applique le marquage des lignes au texte entier', () => {
    const tag = (c: string): string => c.replace(/<p>/g, '<p data-l="1">')
    expect(decidePreviewSync('<p>a</p>', '<p>b</p>', tag)).toEqual({
      kind: 'patch',
      body: '<p data-l="1">b</p>'
    })
  })

  it('recharge si le head, la balise body ou un script change', () => {
    expect(decidePreviewSync(doc('<p>a</p>'), doc('<p>a</p>', '<title>U</title>'))).toEqual({
      kind: 'reload'
    })
    expect(
      decidePreviewSync(doc('<p>a</p>'), doc('<p>a</p>').replace('class="x"', 'class="y"'))
    ).toEqual({ kind: 'reload' })
    expect(decidePreviewSync('<p>a</p>', '<p>a</p><script>x()</script>')).toEqual({
      kind: 'reload'
    })
  })

  it('recharge pour une première formule (MathJax pas encore chargé), pas pour les suivantes', () => {
    expect(decidePreviewSync('<p>a</p>', '<p>$x$</p>')).toEqual({ kind: 'reload' })
    expect(decidePreviewSync('<p>$x$</p>', '<p>$x$ et $y$</p>').kind).toBe('patch')
    expect(hasMathMarkers('\\(x\\)')).toBe(true)
  })

  it('note vidée ou vide : rechargement', () => {
    expect(decidePreviewSync('<p>a</p>', '   ')).toEqual({ kind: 'reload' })
    expect(decidePreviewSync('', '<p>a</p>')).toEqual({ kind: 'reload' })
  })
})
