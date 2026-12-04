import { describe, expect, it } from 'vitest'
import { claimedPreviewType, readAppMessage, readPreviewMessage } from './previewProtocol'

describe('messages aperçu → app', () => {
  it('formes connues reconstruites, champs en trop retirés', () => {
    expect(readPreviewMessage({ type: 'PREVIEW_DOC_MUTATED', html: '<p>a</p>', extra: 1 })).toEqual(
      {
        type: 'PREVIEW_DOC_MUTATED',
        html: '<p>a</p>'
      }
    )
    expect(readPreviewMessage({ type: 'NF_BUSY', busy: true })).toEqual({
      type: 'NF_BUSY',
      busy: true
    })
    expect(readPreviewMessage({ type: 'OPEN_PDF_PAGE', href: 'cours.pdf#page=3' })).toEqual({
      type: 'OPEN_PDF_PAGE',
      href: 'cours.pdf#page=3'
    })
  })

  it('types inconnus ou anciens : refusés', () => {
    for (const type of [
      'TOGGLE_AI_WORKSPACE',
      'HTML_ENTER_FULLSCREEN',
      'REQUEST_ZOOM_RESET',
      'x'
    ]) {
      expect(readPreviewMessage({ type })).toBeNull()
    }
    expect(readPreviewMessage(null)).toBeNull()
    expect(readPreviewMessage('PREVIEW_DOC_MUTATED')).toBeNull()
    expect(readPreviewMessage([{ type: 'NF_BUSY', busy: true }])).toBeNull()
  })

  it('mauvais types de champ : refusés', () => {
    expect(readPreviewMessage({ type: 'PREVIEW_DOC_MUTATED', html: '' })).toBeNull()
    expect(
      readPreviewMessage({ type: 'PREVIEW_DOC_MUTATED', html: { toString: () => 'x' } })
    ).toBeNull()
    expect(readPreviewMessage({ type: 'NF_BUSY', busy: 'oui' })).toBeNull()
    expect(readPreviewMessage({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: 2.5 })).toBeNull()
    expect(readPreviewMessage({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: NaN })).toBeNull()
    expect(readPreviewMessage({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: 3, isAtTop: 1 })).toBeNull()
    expect(readPreviewMessage({ type: 'HTML_SCROLL_UPDATE', scrollY: '10', ratio: 0 })).toBeNull()
    expect(readPreviewMessage({ type: 'NF_SAVE_SHAPE', shape: [1] })).toBeNull()
    expect(readPreviewMessage({ type: 'NF_CODE_HIGHLIGHT', blocks: 'x' })).toBeNull()
    expect(readPreviewMessage({ type: 'OUTLINE_ACTIVE_HEADING', id: null, line: null })).toBeNull()
  })

  it('liens web : http(s) seulement', () => {
    expect(readPreviewMessage({ type: 'OPEN_EXTERNAL_URL', href: ' https://a.fr/x ' })).toEqual({
      type: 'OPEN_EXTERNAL_URL',
      href: 'https://a.fr/x'
    })
    for (const href of [
      'javascript:alert(1)',
      'file:///C:/Windows/win.ini',
      'note-pdf://notes/a',
      'x'
    ]) {
      expect(readPreviewMessage({ type: 'OPEN_EXTERNAL_URL', href })).toBeNull()
    }
    expect(
      readPreviewMessage({ type: 'OPEN_EXTERNAL_URL', href: 'https://a.fr/' + 'x'.repeat(9000) })
    ).toBeNull()
  })

  it('positions et zoom bornés', () => {
    expect(readPreviewMessage({ type: 'HTML_SCROLL_UPDATE', scrollY: -5, ratio: 1.2 })).toEqual({
      type: 'HTML_SCROLL_UPDATE',
      scrollY: 0,
      ratio: 1
    })
    expect(readPreviewMessage({ type: 'REQUEST_ZOOM_CHANGE', zoomChange: 500 })).toEqual({
      type: 'REQUEST_ZOOM_CHANGE',
      zoomChange: 10
    })
    expect(readPreviewMessage({ type: 'REQUEST_ZOOM_CHANGE', zoomChange: Infinity })).toBeNull()
    expect(readPreviewMessage({ type: 'REQUEST_ZOOM_CHANGE' })).toBeNull()
  })

  it('sortie du plein écran : avec ou sans position', () => {
    expect(readPreviewMessage({ type: 'HTML_EXIT_FULLSCREEN' })).toEqual({
      type: 'HTML_EXIT_FULLSCREEN'
    })
    expect(readPreviewMessage({ type: 'HTML_EXIT_FULLSCREEN', scrollY: 10, ratio: 0.5 })).toEqual({
      type: 'HTML_EXIT_FULLSCREEN',
      scrollY: 10,
      ratio: 0.5
    })
    expect(readPreviewMessage({ type: 'HTML_TOGGLE_FULLSCREEN', ratio: 0.5 })).toBeNull()
  })

  it('raccourcis : identifiant simple', () => {
    expect(readPreviewMessage({ type: 'NF_SHORTCUT', actionId: 'toggle-outline' })).not.toBeNull()
    expect(readPreviewMessage({ type: 'NF_SHORTCUT', actionId: '__proto__' })).toBeNull()
    expect(readPreviewMessage({ type: 'NF_SHORTCUT', actionId: 'a'.repeat(200) })).toBeNull()
  })

  it('pièges de prototype', () => {
    const evil = Object.create({ type: 'NF_BUSY', busy: true })
    expect(readPreviewMessage(evil)).toBeNull()
    const inherited = Object.assign(Object.create(null), { type: 'NF_BUSY' })
    expect(readPreviewMessage(inherited)).toBeNull()
    expect(
      readPreviewMessage(JSON.parse('{"type":"NF_SAVE_SHAPE","shape":{"__proto__":{"x":1}}}'))
    ).not.toBeNull()
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })

  it('type annoncé : seulement ceux du protocole', () => {
    expect(claimedPreviewType({ type: 'NF_BUSY' })).toBe('NF_BUSY')
    expect(claimedPreviewType({ type: 'webview-ready' })).toBeNull()
    expect(claimedPreviewType('NF_BUSY')).toBeNull()
  })
})

describe('messages app → aperçu', () => {
  it('formes connues', () => {
    expect(readAppMessage({ type: 'NF_DRAW' })).toEqual({ type: 'NF_DRAW' })
    expect(readAppMessage({ type: 'SET_SCROLL', scrollY: 40 })).toEqual({
      type: 'SET_SCROLL',
      scrollY: 40,
      ratio: 0,
      preferRatio: false
    })
    expect(readAppMessage({ type: 'NF_INSERT_DRAG', phase: 'drop', x: 1, y: 2, item: {} })).toEqual(
      {
        type: 'NF_INSERT_DRAG',
        phase: 'drop',
        x: 1,
        y: 2,
        item: {}
      }
    )
  })

  it('zoom : un nombre raisonnable seulement (écrit dans une feuille de style)', () => {
    expect(readAppMessage({ type: 'SET_HTML_ZOOM', zoom: 120 })).toEqual({
      type: 'SET_HTML_ZOOM',
      zoom: 120
    })
    expect(
      readAppMessage({ type: 'SET_HTML_ZOOM', zoom: '100%; } body { display: none' })
    ).toBeNull()
    expect(readAppMessage({ type: 'SET_HTML_ZOOM', zoom: 5000 })).toBeNull()
  })

  it('refus', () => {
    expect(
      readAppMessage({ type: 'NF_INSERT_DRAG', phase: 'explode', x: 1, y: 2, item: {} })
    ).toBeNull()
    expect(readAppMessage({ type: 'NF_INSERT' })).toBeNull()
    expect(readAppMessage({ type: 'SET_SHORTCUTS', combos: 'x' })).toBeNull()
    expect(readAppMessage({ type: 'SET_SCROLL', scrollY: 'haut' })).toBeNull()
    expect(readAppMessage({ type: 'NF_SHAPE_SAVED', done: 'yes' })).toEqual({
      type: 'NF_SHAPE_SAVED',
      done: false
    })
    expect(readAppMessage({ type: 'PREVIEW_DOC_MUTATED', html: 'x' })).toBeNull()
    expect(readAppMessage(Object.create({ type: 'NF_DRAW' }))).toBeNull()
  })

  it('messages mathématiques : formes valides et refus hors bornes', () => {
    expect(
      readPreviewMessage({ type: 'NF_RENDER_MATH', id: 'm1', tex: '\\frac{a}{b}', display: false })
    ).toEqual({ type: 'NF_RENDER_MATH', id: 'm1', tex: '\\frac{a}{b}', display: false })
    expect(readPreviewMessage({ type: 'NF_RENDER_MATH', id: '', tex: 'x', display: false })).toBeNull()
    expect(
      readPreviewMessage({ type: 'NF_RENDER_MATH', id: 'm1', tex: 'x'.repeat(9000), display: false })
    ).toBeNull()
    expect(readAppMessage({ type: 'NF_OPEN_MATH' })).toEqual({ type: 'NF_OPEN_MATH' })
    expect(readAppMessage({ type: 'NF_MATH_SVG', id: 'm1', svg: '<svg></svg>' })).toEqual({
      type: 'NF_MATH_SVG',
      id: 'm1',
      svg: '<svg></svg>'
    })
    expect(readAppMessage({ type: 'NF_MATH_SVG', id: '', svg: '<svg/>' })).toBeNull()
    expect(readPreviewMessage({ type: 'NF_OPEN_CHART', rawData: '1,2,3' })).toEqual({
      type: 'NF_OPEN_CHART',
      rawData: '1,2,3'
    })
    expect(readAppMessage({ type: 'NF_INSERT_CHART', html: '<figure/>', editId: 'c1' })).toEqual({
      type: 'NF_INSERT_CHART',
      html: '<figure/>',
      editId: 'c1'
    })
    // Contenu du <body> envoyé après une frappe dans le code (une note vide est permise)
    expect(readAppMessage({ type: 'NF_SYNC_BODY', html: '<p>a</p>', extra: 1 })).toEqual({
      type: 'NF_SYNC_BODY',
      html: '<p>a</p>'
    })
    expect(readAppMessage({ type: 'NF_SYNC_BODY', html: '' })).toEqual({
      type: 'NF_SYNC_BODY',
      html: ''
    })
    expect(readAppMessage({ type: 'NF_SYNC_BODY', html: 3 })).toBeNull()
    // Suggestion en ligne dans l'aperçu
    expect(
      readPreviewMessage({ type: 'NF_INLINE_REQUEST', id: 'g1', prefix: 'Les', suffix: '', x: 1 })
    ).toEqual({ type: 'NF_INLINE_REQUEST', id: 'g1', prefix: 'Les', suffix: '' })
    const request = { type: 'NF_INLINE_REQUEST', id: 'g1', prefix: 'a', suffix: '' }
    expect(readPreviewMessage({ ...request, id: '' })).toBeNull()
    expect(readPreviewMessage({ ...request, prefix: 'a'.repeat(5000) })).toBeNull()
    expect(readAppMessage({ type: 'NF_INLINE_SUGGEST', id: 'g1', text: ' le nord' })).toEqual({
      type: 'NF_INLINE_SUGGEST',
      id: 'g1',
      text: ' le nord'
    })
    expect(readAppMessage({ type: 'NF_INLINE_SUGGEST', id: 'g1', text: 5 })).toBeNull()
    expect(readAppMessage({ type: 'NF_OPEN_FIND', x: 1 })).toEqual({ type: 'NF_OPEN_FIND' })
  })

  it('autonome : sa source s’exécute seule (injectée dans l’iframe)', () => {
    const fn = new Function('return ' + readAppMessage.toString())() as typeof readAppMessage
    expect(fn({ type: 'SET_HTML_ZOOM', zoom: 90 })).toEqual({ type: 'SET_HTML_ZOOM', zoom: 90 })
    expect(fn({ type: 'nope' })).toBeNull()
  })
})
