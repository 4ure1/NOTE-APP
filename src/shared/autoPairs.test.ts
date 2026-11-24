import { describe, it, expect } from 'vitest'
import { createAutoPairs } from './autoPairs'

const pairs = createAutoPairs()

/** Pose la note ; « | » marque le curseur, « [[ » et « ]] » une sélection dans un même texte. */
function set(html: string): void {
  document.body.innerHTML = html
  const walker = document.createTreeWalker(document.body, 4)
  for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
    const a = t.data.indexOf('[[')
    const c = t.data.indexOf('|')
    const range = document.createRange()
    if (a !== -1) {
      t.data = t.data.replace('[[', '')
      const b = t.data.indexOf(']]')
      t.data = t.data.replace(']]', '')
      range.setStart(t, a)
      range.setEnd(t, b)
    } else if (c !== -1) {
      t.data = t.data.replace('|', '')
      range.setStart(t, c)
      range.collapse(true)
    } else continue
    const sel = document.getSelection()!
    sel.removeAllRanges()
    sel.addRange(range)
    return
  }
}

/** Frappe comme dans l'aperçu : décision avant, caractère écrit par le navigateur, fermante après. */
function type(ch: string): string {
  if (pairs.skip(document, ch) || pairs.surround(document, ch)) return document.body.innerHTML
  const pending = pairs.opens(document, ch)
  const r = document.getSelection()!.getRangeAt(0)
  const t = r.startContainer as Text
  const at = r.startOffset
  t.insertData(at, ch)
  const after = document.createRange()
  after.setStart(t, at + 1)
  after.collapse(true)
  document.getSelection()!.removeAllRanges()
  document.getSelection()!.addRange(after)
  if (pending) pairs.close(document, ch)
  return document.body.innerHTML
}

const caret = (): number => document.getSelection()!.getRangeAt(0).startOffset

describe('createAutoPairs', () => {
  it('ferme ( [ { et laisse le curseur entre les deux', () => {
    set('<p>f|</p>')
    expect(type('(')).toBe('<p>f()</p>')
    expect(caret()).toBe(2)
    expect(type('[')).toBe('<p>f([])</p>')
    set('<pre><code>x = |</code></pre>')
    expect(type('{')).toBe('<pre><code>x = {}</code></pre>')
  })

  it('ne ferme pas devant un mot', () => {
    set('<p>|mot</p>')
    expect(type('(')).toBe('<p>(mot</p>')
  })

  it('guillemets : seulement dans le code ; apostrophe : jamais', () => {
    set('<p>dit |</p>')
    expect(type('"')).toBe('<p>dit "</p>')
    set('<pre><code>a = |</code></pre>')
    expect(type('"')).toBe('<pre><code>a = ""</code></pre>')
    set('<pre><code>l|</code></pre>')
    expect(type("'")).toBe("<pre><code>l'</code></pre>")
  })

  it('guillemet qui ferme une chaîne : un seul', () => {
    set('<pre><code>a = "texte|</code></pre>')
    expect(type('"')).toBe('<pre><code>a = "texte"</code></pre>')
  })

  it('fermante retapée : le curseur passe par-dessus', () => {
    set('<p>f(x|)</p>')
    expect(type(')')).toBe('<p>f(x)</p>')
    expect(caret()).toBe(4)
    set('<pre><code>a = "b|"</code></pre>')
    expect(type('"')).toBe('<pre><code>a = "b"</code></pre>')
  })

  it('il manque une fermante : elle est écrite', () => {
    set('<p>f(g(x|)</p>')
    expect(type(')')).toBe('<p>f(g(x))</p>')
  })

  it('fermante dans un texte coloré voisin', () => {
    set('<p><span class="o">f(x|</span>)</p>')
    expect(type(')')).toBe('<p><span class="o">f(x</span>)</p>')
    expect(document.getSelection()!.anchorNode!.textContent).toBe(')')
    expect(caret()).toBe(1)
  })

  it('compte par ligne dans un bloc de code', () => {
    set('<pre><code>if (a {\nf(x|)\n</code></pre>')
    expect(type(')')).toBe('<pre><code>if (a {\nf(x)\n</code></pre>')
  })

  it('entoure la sélection', () => {
    set('<p>un [[mot]] ici</p>')
    expect(type('(')).toBe('<p>un (mot) ici</p>')
    expect(document.getSelection()!.toString()).toBe('mot')
    set('<p>un [[mot]] ici</p>')
    expect(pairs.surround(document, '"')).toBe(false)
  })

  it('Retour arrière dans une paire vide : la fermante part', () => {
    set('<p>f(|)</p>')
    expect(pairs.dropClosing(document)).toBe(true)
    expect(document.body.innerHTML).toBe('<p>f(</p>')
    expect(caret()).toBe(2)
    set('<p>f(x|)</p>')
    expect(pairs.dropClosing(document)).toBe(false)
    set('<p>f((|)</p>')
    expect(pairs.dropClosing(document)).toBe(false)
  })

  it('rien dans une zone non éditable', () => {
    set('<div contenteditable="false">x |</div>')
    expect(pairs.opens(document, '(')).toBe(false)
  })

  it('reste autonome une fois sérialisé (injection dans l’iframe)', () => {
    const rebuilt = new Function(`return (${createAutoPairs.toString()})`)()()
    set('<p>f|</p>')
    expect(rebuilt.opens(document, '(')).toBe(true)
  })
})
