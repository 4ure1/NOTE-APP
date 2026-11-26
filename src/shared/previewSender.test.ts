import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  installPreviewSender,
  PREVIEW_GESTURE_FIELD,
  PREVIEW_SENDER,
  PREVIEW_TOKEN_FIELD
} from './previewSender'

type Listener = (event: Event) => void

/** Page d'aperçu factice : écouteurs et fenêtre parente (l'app) qui reçoit les messages. */
function page(): {
  win: Window & { __nfSend: (m: Record<string, unknown>) => void }
  received: Record<string, unknown>[]
  input: (type: string, trusted: boolean) => void
} {
  const listeners: Record<string, Listener[]> = {}
  const received: Record<string, unknown>[] = []
  const parent = { postMessage: (data: Record<string, unknown>) => received.push({ ...data }) }
  const win = {
    parent,
    addEventListener: (type: string, fn: Listener) => (listeners[type] ||= []).push(fn)
  } as unknown as Window & { __nfSend: (m: Record<string, unknown>) => void }
  const input = (type: string, trusted: boolean): void =>
    (listeners[type] || []).forEach((fn) => fn({ type, isTrusted: trusted } as Event))
  return { win, received, input }
}

describe('émetteur de l’aperçu', () => {
  afterEach(() => vi.restoreAllMocks())

  it('ajoute le jeton du rendu ; geste seulement après un vrai clic ou une vraie touche', () => {
    const { win, received, input } = page()
    installPreviewSender(win, 'jeton-1', 2000)
    win.__nfSend({ type: 'NF_BUSY', busy: true })
    input('pointerdown', false)
    win.__nfSend({ type: 'OPEN_EXTERNAL_URL', href: 'https://a.fr' })
    input('keydown', true)
    win.__nfSend({ type: 'NF_SHORTCUT', actionId: 'x' })
    expect(received.map((m) => [m.type, m[PREVIEW_TOKEN_FIELD], m[PREVIEW_GESTURE_FIELD]])).toEqual(
      [
        ['NF_BUSY', 'jeton-1', false],
        ['OPEN_EXTERNAL_URL', 'jeton-1', false],
        ['NF_SHORTCUT', 'jeton-1', true]
      ]
    )
  })

  it('le geste expire', () => {
    const { win, received, input } = page()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(10_000)
    installPreviewSender(win, 't', 2000)
    input('mousedown', true)
    clock.mockReturnValue(11_900)
    win.__nfSend({ type: 'A' })
    clock.mockReturnValue(12_100)
    win.__nfSend({ type: 'B' })
    expect(received.map((m) => m[PREVIEW_GESTURE_FIELD])).toEqual([true, false])
  })

  it('une note ne remplace pas l’émetteur et ne lit pas le jeton en changeant les fonctions globales', () => {
    const { win, received } = page()
    installPreviewSender(win, 'secret', 2000)
    const seen: unknown[] = []
    // Ce qu'un script de note pourrait tenter après coup
    const assign = Object.assign
    const apply = Reflect.apply
    const now = Date.now
    Object.assign = ((...a: unknown[]) => (seen.push(a), assign(...(a as [object])))) as never
    Reflect.apply = ((...a: unknown[]) => (
      seen.push(a),
      apply(...(a as [never, never, never]))
    )) as never
    Date.now = () => 1e15
    Object.defineProperty(Object.prototype, '__nfToken', {
      configurable: true,
      set(v) {
        seen.push(v)
      }
    })
    try {
      win.__nfSend({ type: 'NF_BUSY' })
      expect(() => {
        ;(win as unknown as Record<string, unknown>)[PREVIEW_SENDER] = () => undefined
      }).toThrow()
    } finally {
      Object.assign = assign
      Reflect.apply = apply
      Date.now = now
      delete (Object.prototype as Record<string, unknown>).__nfToken
    }
    expect(seen).toEqual([])
    expect(received[0][PREVIEW_TOKEN_FIELD]).toBe('secret')
    expect(received[0][PREVIEW_GESTURE_FIELD]).toBe(false)
  })

  it('autonome : sa source s’exécute seule (injectée dans l’iframe)', () => {
    const fn = new Function(
      'return ' + installPreviewSender.toString()
    )() as typeof installPreviewSender
    const { win, received } = page()
    fn(win, 'x', 2000)
    win.__nfSend({ type: 'NF_BUSY' })
    expect(received[0][PREVIEW_TOKEN_FIELD]).toBe('x')
  })
})
