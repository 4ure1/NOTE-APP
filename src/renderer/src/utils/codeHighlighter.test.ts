import { describe, it, expect } from 'vitest'
import { highlightAllCodeBlocksInHtml, unescapeHtml } from './codeHighlighter'

describe('highlightAllCodeBlocksInHtml', () => {
  it('garde les attributs du bloc et le langage', () => {
    const { newHtml, count } = highlightAllCodeBlocksInHtml(
      '<p>a</p><pre class="grand" style="width:300px">\n<code class="x language-java">int x = 1;</code>\n</pre>'
    )
    expect(count).toBe(1)
    expect(newHtml).toBe(
      '<p>a</p><pre class="grand" style="width:300px">\n<code class="x language-java">' +
        '<span class="t">int</span> x = <span class="n">1</span>;</code>\n</pre>'
    )
  })

  it('ne touche pas un bloc déjà mis en forme (gras, couleur, coloration)', () => {
    for (const inner of [
      'int <b>x</b> = 1;',
      '<span class="o">int</span> x',
      '<span class="k">return</span> 1;'
    ]) {
      const html = '<pre><code class="language-java">' + inner + '</code></pre>'
      expect(highlightAllCodeBlocksInHtml(html)).toEqual({ newHtml: html, count: 0 })
    }
  })

  it('bloc <pre> sans <code> : toujours sans <code>', () => {
    const { newHtml } = highlightAllCodeBlocksInHtml('<pre class="language-python">return 1</pre>')
    expect(newHtml).toBe(
      '<pre class="language-python"><span class="k">return</span> <span class="n">1</span></pre>'
    )
  })

  it('le texte du code ne change pas (entités, chevrons, retours à la ligne)', () => {
    const text = 'if (a < b && c > "d") { s = \'&amp;\' }\n\treturn 1'
    const el = document.createElement('code')
    el.textContent = text
    const { newHtml } = highlightAllCodeBlocksInHtml(
      '<pre><code class="language-javascript">' + el.innerHTML + '</code></pre>'
    )
    const doc = new DOMParser().parseFromString(newHtml, 'text/html')
    expect(doc.querySelector('code')!.textContent).toBe(text)
    expect(newHtml).not.toContain('hljs')
  })

  it('aucun <span> sans classe', () => {
    const { newHtml } = highlightAllCodeBlocksInHtml(
      '<pre><code class="language-java">class A extends B { @Override void f(int a) {} }</code></pre>'
    )
    expect(newHtml).not.toContain('<span>')
    const opened = newHtml.split('<span').length
    expect(newHtml.split('</span>').length).toBe(opened)
  })

  it('code déjà coloré : rien à refaire au second passage', () => {
    const first = highlightAllCodeBlocksInHtml(
      '<pre><code class="language-c">int x = 1;</code></pre>'
    )
    expect(highlightAllCodeBlocksInHtml(first.newHtml).count).toBe(0)
  })
})

describe('unescapeHtml', () => {
  it('une seule passe : une entité échappée reste du texte', () => {
    expect(unescapeHtml('&amp;quot; &lt;b&gt; &#39;x&#x27;')).toBe("&quot; <b> 'x'")
  })
})
