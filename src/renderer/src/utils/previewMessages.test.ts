import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  frameShowsFile,
  issuePreviewToken,
  isPreviewToken,
  PREVIEW_FRAME_ATTR,
  receivePreviewMessage
} from './previewMessages'

function frame(file: string | null): HTMLIFrameElement {
  const el = document.createElement('iframe')
  if (file !== null) el.setAttribute(PREVIEW_FRAME_ATTR, file)
  // happy-dom ne donne pas de fenêtre aux iframes : une par iframe, distincte
  Object.defineProperty(el, 'contentWindow', { value: { frame: el } })
  document.body.append(el)
  return el
}

const event = (data: unknown, source: unknown): MessageEvent =>
  ({ data, source }) as unknown as MessageEvent

// Message tel que l'émetteur de l'aperçu l'envoie (src/shared/previewSender.ts)
const TOKEN = issuePreviewToken()
const sent = (data: Record<string, unknown>, gesture = false): Record<string, unknown> => ({
  ...data,
  __nfToken: TOKEN,
  __nfGesture: gesture
})

describe('réception des messages des aperçus', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('accepte une iframe d’aperçu, avec un message relu', () => {
    const f = frame('a.html')
    const got = receivePreviewMessage(
      event(sent({ type: 'NF_BUSY', busy: true, x: 1 }), f.contentWindow)
    )
    expect(got?.frame).toBe(f)
    expect(got?.message).toEqual({ type: 'NF_BUSY', busy: true })
  })

  it('refuse une iframe sans marque, une autre source, une forme invalide', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const other = frame(null)
    const f = frame('a.html')
    expect(
      receivePreviewMessage(event(sent({ type: 'NF_BUSY', busy: true }), other.contentWindow))
    ).toBeNull()
    expect(receivePreviewMessage(event({ type: 'NF_BUSY', busy: true }, {}))).toBeNull()
    expect(
      receivePreviewMessage(event(sent({ type: 'NF_BUSY', busy: 1 }), f.contentWindow))
    ).toBeNull()
    expect(warn).toHaveBeenCalledTimes(3)
  })

  it('un seul avertissement par message, même avec plusieurs écouteurs', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const e = event({ type: 'NF_BUSY', busy: true }, {})
    receivePreviewMessage(e)
    receivePreviewMessage(e)
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('messages étrangers au protocole : ignorés sans bruit', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(receivePreviewMessage(event({ type: 'webview-ready' }, {}))).toBeNull()
    expect(receivePreviewMessage(event('x', {}))).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('message de la fenêtre elle-même : seulement si permis', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const e = event({ type: 'HTML_EXIT_FULLSCREEN' }, window)
    expect(receivePreviewMessage(e)).toBeNull()
    expect(
      receivePreviewMessage(event({ type: 'HTML_EXIT_FULLSCREEN' }, window), { allowSelf: true })
    ).toEqual({
      message: { type: 'HTML_EXIT_FULLSCREEN' },
      frame: null
    })
  })

  it('sans jeton émis par l’app (postMessage écrit par la note) : refusé', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = frame('a.html')
    expect(
      receivePreviewMessage(event({ type: 'NF_BUSY', busy: true }, f.contentWindow))
    ).toBeNull()
    expect(
      receivePreviewMessage(
        event({ type: 'NF_BUSY', busy: true, __nfToken: 'devine' }, f.contentWindow)
      )
    ).toBeNull()
    expect(warn).toHaveBeenCalledWith('[Aperçu] message refusé', 'NF_BUSY', 'sans jeton')
  })

  it('ce qui agit hors de l’aperçu exige un vrai geste', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = frame('a.html')
    const link = { type: 'OPEN_EXTERNAL_URL', href: 'https://a.fr' }
    expect(receivePreviewMessage(event(sent(link), f.contentWindow))).toBeNull()
    expect(receivePreviewMessage(event(sent(link, true), f.contentWindow))?.message).toEqual(link)
    for (const data of [
      { type: 'OPEN_PDF_PAGE', href: 'a.pdf' },
      { type: 'NF_SHORTCUT', actionId: 'toggle-outline' },
      { type: 'HTML_TOGGLE_FULLSCREEN' },
      { type: 'NF_SAVE_SHAPE', shape: {} },
      { type: 'NF_INLINE_REQUEST', id: 'g1', prefix: 'abc', suffix: '' }
    ]) {
      expect(receivePreviewMessage(event(sent(data), f.contentWindow))).toBeNull()
    }
    // Saisie et défilement : sans geste exigé (une saisie refusée serait perdue)
    expect(
      receivePreviewMessage(
        event(sent({ type: 'PREVIEW_DOC_MUTATED', html: 'x' }), f.contentWindow)
      )
    ).not.toBeNull()
  })

  it('jetons : seulement les derniers émis', () => {
    const first = issuePreviewToken()
    for (let i = 0; i < 70; i++) issuePreviewToken()
    expect(isPreviewToken(first)).toBe(false)
    expect(isPreviewToken(issuePreviewToken())).toBe(true)
    expect(isPreviewToken('')).toBe(false)
    expect(isPreviewToken(undefined)).toBe(false)
  })

  it('jetons : les rendus d’un aperçu ne font pas expirer le jeton d’un autre', () => {
    // Plein écran figé pendant que l'aperçu caché dessous se rend à chaque pause de frappe
    const fullscreen = issuePreviewToken('fullscreen')
    for (let i = 0; i < 500; i++) issuePreviewToken('workspace-1')
    expect(isPreviewToken(fullscreen)).toBe(true)
    // Le même aperçu, lui, ne garde que ses derniers rendus
    for (let i = 0; i < 50; i++) issuePreviewToken('fullscreen')
    expect(isPreviewToken(fullscreen)).toBe(false)
  })

  it('jetons : un aperçu non rendu depuis longtemps est oublié en premier', () => {
    const old = issuePreviewToken('ancien')
    let kept = ''
    for (let i = 0; i < 20; i++) {
      issuePreviewToken('autre-' + i)
      kept = issuePreviewToken('garde')
    }
    expect(isPreviewToken(old)).toBe(false)
    expect(isPreviewToken(kept)).toBe(true)
  })

  it('note affichée par une iframe', () => {
    const f = frame('cours/a.html')
    expect(frameShowsFile(f, 'cours/a.html')).toBe(true)
    expect(frameShowsFile(f, 'b.html')).toBe(false)
    expect(frameShowsFile(null, 'cours/a.html')).toBe(false)
    expect(frameShowsFile(frame(''), '')).toBe(false)
  })
})
