import { Window } from 'happy-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPreviewSuggest } from './previewSuggest'

function setup(html = '<p>Les quatre points cardinaux sont</p>'): {
  doc: Document
  win: Window
  sent: Array<{ id: string; prefix: string; suffix: string }>
  onChange: ReturnType<typeof vi.fn>
  suggest: ReturnType<typeof createPreviewSuggest>
  type: () => void
  rendered: { count: number }
} {
  const rendered = { count: 0 }
  const win = new Window()
  const doc = win.document as unknown as Document
  doc.body.innerHTML = html
  const text = doc.querySelector('p')!.firstChild as Text
  const r = doc.createRange()
  r.setStart(text, text.data.length)
  r.collapse(true)
  doc.getSelection()!.removeAllRanges()
  doc.getSelection()!.addRange(r)
  const sent: Array<{ id: string; prefix: string; suffix: string }> = []
  const onChange = vi.fn()
  const suggest = createPreviewSuggest(doc, {
    send: (id, prefix, suffix) => sent.push({ id, prefix, suffix }),
    isEnabled: () => true,
    beforeChange: () => {},
    onChange,
    delay: 10,
    renderMath: () => {
      rendered.count++
    }
  })
  const type = (): void => {
    doc.dispatchEvent(new win.InputEvent('input', { inputType: 'insertText', data: 't' }) as never)
  }
  return { doc, win, sent, onChange, suggest, type, rendered }
}

describe('suggestion en ligne dans l’aperçu', () => {
  afterEach(() => vi.useRealTimers())

  it('demande la suite après une pause de frappe, avec le texte autour du curseur', () => {
    vi.useFakeTimers()
    const { sent, type } = setup(
      '<h2>Titre</h2><p>Les quatre points cardinaux sont</p><p>Après</p>'
    )
    type()
    vi.advanceTimersByTime(20)
    expect(sent.length).toBe(1)
    expect(sent[0].prefix).toBe('Titre\nLes quatre points cardinaux sont')
    expect(sent[0].suffix.trim()).toBe('Après')
  })

  it('affiche la suite en texte fantôme, jamais dans la note', () => {
    vi.useFakeTimers()
    const { doc, sent, suggest, type } = setup()
    type()
    vi.advanceTimersByTime(20)
    suggest.receive(sent[0].id, " l'est, l'ouest, le nord et le sud.\nautre ligne")
    const ghost = doc.querySelector('.nf-ghost') as HTMLElement
    expect(ghost.textContent).toBe(" l'est, l'ouest, le nord et le sud.")
    expect(ghost.getAttribute('data-injected-preview-helpers')).toBe('true')
    expect(suggest.current()).toBe(" l'est, l'ouest, le nord et le sud.")
  })

  it('Tab accepte : le texte entre dans la note et elle est enregistrée', () => {
    vi.useFakeTimers()
    const { doc, win, sent, suggest, type, onChange } = setup()
    type()
    vi.advanceTimersByTime(20)
    suggest.receive(sent[0].id, ' le nord')
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', cancelable: true }) as never)
    expect(doc.querySelector('.nf-ghost')).toBeNull()
    expect(doc.querySelector('p')!.textContent).toBe('Les quatre points cardinaux sont le nord')
    expect(onChange).toHaveBeenCalled()
  })

  it('Échap ou une autre touche efface la suggestion sans rien changer', () => {
    vi.useFakeTimers()
    const { doc, win, sent, suggest, type, onChange } = setup()
    type()
    vi.advanceTimersByTime(20)
    suggest.receive(sent[0].id, ' le nord')
    win.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'Escape', cancelable: true }) as never
    )
    expect(doc.querySelector('.nf-ghost')).toBeNull()
    const p = doc.querySelector('p')!
    expect(p.textContent).toBe('Les quatre points cardinaux sont')
    // Le nœud coupé pour le fantôme est recollé
    expect(p.childNodes.length).toBe(1)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('réponse périmée (curseur déplacé, autre demande) : ignorée', () => {
    vi.useFakeTimers()
    const { doc, sent, suggest, type } = setup()
    type()
    vi.advanceTimersByTime(20)
    suggest.receive('autre', ' x')
    expect(doc.querySelector('.nf-ghost')).toBeNull()
    type()
    suggest.receive(sent[0].id, ' x')
    expect(doc.querySelector('.nf-ghost')).toBeNull()
  })

  it('formules d’une suggestion acceptée : posées comme formules et dessinées', () => {
    vi.useFakeTimers()
    const { doc, win, sent, suggest, type, rendered } = setup('<p>On cherche donc</p>')
    type()
    vi.advanceTimersByTime(20)
    suggest.receive(sent[0].id, ' $P(X\\leq 6)$ et $Y$.')
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', cancelable: true }) as never)
    const boxes = doc.querySelectorAll('mjx-container[data-nf-tex]')
    expect(Array.from(boxes).map((b) => b.getAttribute('data-nf-tex'))).toEqual([
      '$P(X\\leq 6)$',
      '$Y$'
    ])
    expect(doc.querySelector('p')!.textContent).toBe('On cherche donc $P(X\\leq 6)$ et $Y$.')
    expect(rendered.count).toBe(1)
  })

  it('pas de demande pour un texte trop court ou un aperçu occupé', () => {
    vi.useFakeTimers()
    const { sent, type } = setup('<p>ab</p>')
    type()
    vi.advanceTimersByTime(20)
    expect(sent.length).toBe(0)
  })
})
