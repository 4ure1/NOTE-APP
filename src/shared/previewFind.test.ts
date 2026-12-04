import { Window } from 'happy-dom'
import { describe, expect, it, vi } from 'vitest'
import { createPreviewFind } from './previewFind'

function setup(html: string): {
  doc: Document
  win: Window
  find: ReturnType<typeof createPreviewFind>
  onState: ReturnType<typeof vi.fn>
} {
  const win = new Window()
  const doc = win.document as unknown as Document
  doc.body.innerHTML = html
  const onState = vi.fn()
  const find = createPreviewFind(doc, { onState })
  return { doc, win, find, onState }
}

describe('recherche dans l’aperçu', () => {
  it('trouve toutes les correspondances, sans tenir compte des majuscules ni des accents', () => {
    const { find } = setup('<p>L’élève et les élèves.</p><p>ELEVE encore</p>')
    expect(find.search('eleve')).toBe(3)
    expect(find.state()).toEqual({ index: 1, total: 3 })
  })

  it('trouve une phrase coupée par du gras ou une couleur', () => {
    const { find } = setup('<p>le <strong>nord</strong> et le <span class="b">sud</span></p>')
    expect(find.search('le nord et')).toBe(1)
    expect(find.search('le sud')).toBe(1)
  })

  it('ignore l’interface de l’aperçu, les scripts et les formules dessinées', () => {
    const { find } = setup(
      '<p>maths</p><div data-injected-preview-helpers="true">maths</div><script>var maths=1</script>' +
        '<mjx-container data-nf-tex="$maths$">maths</mjx-container>'
    )
    expect(find.search('maths')).toBe(1)
  })

  it('passe d’une correspondance à l’autre en boucle', () => {
    const { find } = setup('<p>a b a b a</p>')
    expect(find.search('a')).toBe(3)
    find.next()
    expect(find.state().index).toBe(2)
    find.next()
    find.next()
    expect(find.state().index).toBe(1)
    find.previous()
    expect(find.state().index).toBe(3)
  })

  it('ne modifie jamais la note', () => {
    const { doc, find } = setup('<p>le nord et le sud</p>')
    const before = doc.body.innerHTML
    find.open()
    find.search('nord')
    find.close()
    expect(doc.body.innerHTML).toBe(before)
  })

  it('Ctrl+F ouvre la barre (hors du body), Échap la ferme', () => {
    const { doc, win, find, onState } = setup('<p>texte</p>')
    win.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'f', ctrlKey: true, cancelable: true }) as never
    )
    expect(find.isOpen()).toBe(true)
    const bar = doc.querySelector('.nf-find') as HTMLElement
    expect(doc.body.contains(bar)).toBe(false)
    expect(onState).toHaveBeenLastCalledWith(true)
    win.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'Escape', cancelable: true }) as never
    )
    expect(find.isOpen()).toBe(false)
    expect(onState).toHaveBeenLastCalledWith(false)
  })

  it('texte vide : aucun résultat', () => {
    const { find } = setup('<p>texte</p>')
    expect(find.search('   ')).toBe(0)
  })
})
