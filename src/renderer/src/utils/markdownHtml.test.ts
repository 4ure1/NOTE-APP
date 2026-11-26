import { describe, expect, it } from 'vitest'
import { markdownToHtml } from './markdownHtml'
import { noteToDocx } from '../../../shared/docxModel'

describe('note Markdown à exporter', () => {
  const html = (md: string): string => markdownToHtml(md)

  it('titres, gras, listes, citation, dans les balises du thème', () => {
    const out = html('# A\n\nDu **gras** et `x`.\n\n- un\n- deux\n\n> cité')
    expect(out.startsWith('<div class="container">')).toBe(true)
    expect(out).toMatch(/<h1>A<\/h1>/)
    expect(out).toContain('<strong>gras</strong>')
    expect(out).toMatch(/<li>un<\/li>/)
    expect(out).toContain('<blockquote>')
    expect(out).not.toMatch(/anchor|wmde|data-/)
  })

  it('code : texte exact et langage, sans les couleurs ni le bouton de l’aperçu', () => {
    const out = html('```python\ndef f():\n    return "<b>"\n```')
    expect(out).toContain(
      '<pre><code class="language-python">def f():\n    return "&lt;b&gt;"</code></pre>'
    )
  })

  it('tableau et alignement', () => {
    const out = html('| A | B |\n|:-:|--:|\n| 1 | 2 |')
    expect(out).toContain('<table>')
    expect(out).toMatch(/class="ta-center"|text-align: ?center/)
  })

  it('rien d’actif : script, gestionnaire, lien piégé', () => {
    const out = html(
      '<script>a()</script>\n\n<img src="x.png" onerror="b()">\n\n[x](javascript:c())\n\n<iframe src="y"></iframe>'
    )
    expect(out).not.toMatch(/script|onerror|iframe/)
    expect(out).toContain('src="x.png"')
  })

  it('lien web gardé, lien vers une note en texte', () => {
    const out = html('[site](https://a.fr) [[Autre note]] [doc](cours.md)')
    expect(out).toContain('href="https://a.fr"')
    expect(out.match(/<a /g)).toHaveLength(1)
    expect(out).toContain('Autre note')
  })

  it('passe ensuite par l’export Word', () => {
    const doc = new DOMParser().parseFromString(html('## T\n\n1. a\n2. b'), 'text/html')
    expect(
      noteToDocx(doc).map((b) => (b.t === 'p' ? b.style || (b.list ? 'li' : 'p') : b.t))
    ).toEqual(['h2', 'li', 'li'])
  })
})
