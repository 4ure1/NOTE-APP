import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createCodeColors, type CodeColorsBlock } from './codeColors'
import { cleanPreviewDocument } from './previewClean'

let sent: CodeColorsBlock[] = []
const onChange = vi.fn()
const beforeChange = vi.fn()
const colors = createCodeColors(document, {
  send: (blocks) => {
    sent = sent.concat(blocks)
  },
  onChange,
  beforeChange,
  isEnabled: () => true,
  languages: [
    { id: 'java', label: 'Java' },
    { id: 'python', label: 'Python' },
    { id: 'plaintext', label: 'Texte' }
  ]
})
const pre = (): Element => document.querySelector('pre')!
const reply = (tokens: unknown[], lang = 'java'): void => {
  colors.receive([{ key: sent[sent.length - 1].key, lang, tokens }])
}

beforeEach(() => {
  document.body.innerHTML = ''
  colors.refresh()
  sent = []
  onChange.mockClear()
  beforeChange.mockClear()
})

describe('createCodeColors', () => {
  it('demande l’analyse une fois par texte, colore sans toucher à la note', () => {
    document.body.innerHTML = '<pre><code>int x;</code></pre>'
    colors.refresh()
    colors.refresh()
    expect(sent).toHaveLength(1)
    expect(sent[0].text).toBe('int x;')
    reply([[0, 3, 't']])
    expect(colors.colored(pre())).toEqual([{ text: 'int', cls: 't' }])
    expect(document.body.innerHTML).toBe('<pre><code>int x;</code></pre>')
    colors.refresh()
    expect(sent).toHaveLength(1)
  })

  it('réponse à un texte modifié depuis : ignorée', () => {
    document.body.innerHTML = '<pre>int x;</pre>'
    colors.refresh()
    pre().textContent = 'return 1'
    reply([[0, 3, 't']])
    expect(colors.colored(pre())).toEqual([])
  })

  it('un <br> compte pour un saut de ligne, un morceau peut couvrir plusieurs nœuds', () => {
    document.body.innerHTML = '<pre>a<br>re<b>tu</b>rn</pre>'
    colors.refresh()
    expect(sent[0].text).toBe('a\nreturn')
    reply([[2, 8, 'k']])
    expect(colors.colored(pre()).map((c) => c.text)).toEqual(['re', 'tu', 'rn'])
  })

  it('texte coloré à la main : jamais recoloré, et recoloré quand on l’enlève, sans nouvelle demande', () => {
    document.body.innerHTML = '<pre><span class="o">int</span> x;</pre>'
    colors.refresh()
    reply([
      [0, 3, 't'],
      [4, 5, 'v']
    ])
    expect(colors.colored(pre())).toEqual([{ text: 'x', cls: 'v' }])
    pre().textContent = 'int x;'
    colors.refresh()
    expect(sent).toHaveLength(1)
    expect(colors.colored(pre()).map((c) => c.text)).toEqual(['int', 'x'])
  })

  it('champ de snippet en cours : coloré comme le reste', () => {
    document.body.innerHTML = '<pre><span data-nf-field="1" class="nf-active">int</span> x;</pre>'
    colors.refresh()
    reply([[0, 3, 't']])
    expect(colors.colored(pre())).toEqual([{ text: 'int', cls: 't' }])
  })

  it('langage : classe du bloc, étiquette transmise', () => {
    document.body.innerHTML =
      '<span class="lang py">PYTHON</span>\n<pre><code class="language-java">x</code></pre>'
    colors.refresh()
    expect(sent[0].lang).toBe('java')
    expect(sent[0].label).toEqual({ classes: 'lang py', text: 'PYTHON' })
  })

  it('choisir le langage : classe écrite, étiquette mise à jour, une étape d’annulation', () => {
    document.body.innerHTML = '<span class="lang py">PYTHON</span>\n<pre class="grand">x</pre>'
    colors.setLanguage(pre(), 'java')
    expect(document.body.innerHTML).toBe(
      '<span class="lang java">JAVA</span>\n<pre class="grand language-java">x</pre>'
    )
    expect(beforeChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    colors.setLanguage(pre(), '')
    expect(pre().className).toBe('grand')
    expect(sent[sent.length - 1].lang).toBe('')
  })

  it('pastille et menu : choix au clic, jamais enregistrés', () => {
    document.body.innerHTML = '<pre><code>x</code></pre>'
    pre().dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
    const chip = document.querySelector('.nf-code-lang')!
    chip.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    const html = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(html).not.toContain('nf-code')
    document
      .querySelector('.nf-code-menu [data-lang="python"]')!
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(document.body.innerHTML).toBe('<pre><code class="language-python">x</code></pre>')
    expect(document.querySelector('.nf-code-menu')).toBeNull()
  })

  it('réponse mal formée : ignorée', () => {
    document.body.innerHTML = '<pre>int</pre>'
    colors.refresh()
    expect(() => colors.receive('x')).not.toThrow()
    colors.receive([
      null,
      { key: 'a' },
      { key: sent[0].key, tokens: [null, [0, 'x', 'k'], [0, 3, 'zz']] }
    ])
    expect(colors.colored(pre())).toEqual([])
  })

  it('reste autonome une fois sérialisé (injection dans l’iframe)', () => {
    const rebuilt = new Function(`return (${createCodeColors.toString()})`)()
    const asked: CodeColorsBlock[] = []
    document.body.innerHTML = '<pre>int</pre>'
    const c = rebuilt(document, {
      send: (b: CodeColorsBlock[]) => asked.push(...b),
      onChange: vi.fn(),
      isEnabled: () => false,
      languages: []
    })
    c.refresh()
    expect(asked).toHaveLength(1)
  })
})
