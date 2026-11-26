import { afterEach, describe, expect, it, vi } from 'vitest'
import { frameShowsFile, PREVIEW_FRAME_ATTR, receivePreviewMessage } from './previewMessages'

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

describe('réception des messages des aperçus', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('accepte une iframe d’aperçu, avec un message relu', () => {
    const f = frame('a.html')
    const got = receivePreviewMessage(event({ type: 'NF_BUSY', busy: true, x: 1 }, f.contentWindow))
    expect(got?.frame).toBe(f)
    expect(got?.message).toEqual({ type: 'NF_BUSY', busy: true })
  })

  it('refuse une iframe sans marque, une autre source, une forme invalide', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const other = frame(null)
    const f = frame('a.html')
    expect(
      receivePreviewMessage(event({ type: 'NF_BUSY', busy: true }, other.contentWindow))
    ).toBeNull()
    expect(receivePreviewMessage(event({ type: 'NF_BUSY', busy: true }, {}))).toBeNull()
    expect(receivePreviewMessage(event({ type: 'NF_BUSY', busy: 1 }, f.contentWindow))).toBeNull()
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

  it('note affichée par une iframe', () => {
    const f = frame('cours/a.html')
    expect(frameShowsFile(f, 'cours/a.html')).toBe(true)
    expect(frameShowsFile(f, 'b.html')).toBe(false)
    expect(frameShowsFile(null, 'cours/a.html')).toBe(false)
    expect(frameShowsFile(frame(''), '')).toBe(false)
  })
})
