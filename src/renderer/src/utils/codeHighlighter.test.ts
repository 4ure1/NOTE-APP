import { describe, it, expect } from 'vitest'
import { codeTokens, highlightAllCodeBlocksInHtml, unescapeHtml } from './codeHighlighter'
import { answerCodeRequest } from './codeTokensResponder'
import { codeLanguageOfLabel, normalizeCodeLanguage } from './codeLanguages'

describe('highlightAllCodeBlocksInHtml', () => {
  it('garde les attributs du bloc et le langage', () => {
    const { newHtml, count } = highlightAllCodeBlocksInHtml(
      '<p>a</p><pre class="grand" style="width:300px">\n<code class="x language-java">int x = 1;</code>\n</pre>'
    )
    expect(count).toBe(1)
    expect(newHtml).toBe(
      '<p>a</p><pre class="grand" style="width:300px">\n<code class="x language-java">' +
        '<span class="t">int</span> <span class="v">x</span> = <span class="n">1</span>;</code>\n</pre>'
    )
  })

  it('mise en forme manuelle gardée, le reste est coloré', () => {
    const { newHtml } = highlightAllCodeBlocksInHtml(
      '<pre><code class="language-java"><b>return</b> <span class="o">1</span>; // fin</code></pre>'
    )
    expect(newHtml).toBe(
      '<pre><code class="language-java"><b><span class="k">return</span></b> ' +
        '<span class="o">1</span>; <span class="c">// fin</span></code></pre>'
    )
  })

  it('bloc déjà coloré : intact, sauf à l’export (le reste est coloré)', () => {
    const html = '<pre class="language-java"><span class="k">return</span> 1;</pre>'
    expect(highlightAllCodeBlocksInHtml(html)).toEqual({ newHtml: html, count: 0 })
    expect(highlightAllCodeBlocksInHtml(html, { fill: true }).newHtml).toBe(
      '<pre class="language-java"><span class="k">return</span> <span class="n">1</span>;</pre>'
    )
  })

  it('langage lu dans l’étiquette posée avant le bloc (/code-py)', () => {
    const html = '<span class="lang py">PYTHON</span>\n<pre>def f(): pass</pre>'
    expect(highlightAllCodeBlocksInHtml(html).newHtml).toContain('<span class="k">def</span>')
  })

  it('texte sans couleur demandé, ou qui n’est pas du code : rien', () => {
    for (const html of [
      '<pre class="language-plaintext">int x = 1;</pre>',
      '<pre>Bonjour, ceci est une simple phrase.</pre>'
    ]) {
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

describe('codeTokens', () => {
  const pieces = (code: string, lang: string): string[] =>
    codeTokens(code, lang).tokens.map(([a, b, c]) => c + ':' + code.slice(a, b))

  it('positions dans le texte, chevrons et entités compris', () => {
    const code = 'if (a < b) { s = "x & y" } // fin'
    const found = pieces(code, 'javascript')
    expect(found).toContain('k:if')
    expect(found).toContain('s:"x & y"')
    expect(found).toContain('c:// fin')
  })

  it('variable dans une chaîne : couleur normale au milieu', () => {
    expect(pieces('`a ${b} c`', 'javascript')).toEqual(['s:`a ', 'x:${b}', 's: c`'])
  })

  it('sans recouvrement et dans l’ordre', () => {
    const code = 'public class A extends B {\n  @Override\n  int f(String s) { return "a" + 1; }\n}'
    const { tokens, lang } = codeTokens(code)
    expect(lang).toBe('java')
    tokens.forEach((t, i) => {
      expect(t[1]).toBeGreaterThan(t[0])
      if (i) expect(t[0]).toBeGreaterThanOrEqual(tokens[i - 1][1])
    })
  })
})

describe('langage deviné', () => {
  it.each([
    [
      'public class Main {\n  public static void main(String[] a) { System.out.println(1); }\n}',
      'java'
    ],
    ['for (int i = 0; i < 3; i++) {\n  System.out.println(i);\n}', 'java'],
    ['def f(x):\n    return x + 1', 'python'],
    ['for i in range(3):\n    print(i)', 'python'],
    ['#include <stdio.h>\nint main(void) { printf("a\\n"); }', 'c'],
    ['#include <iostream>\nint main() { std::cout << 1; }', 'cpp'],
    ['SELECT nom\nFROM eleve\nWHERE id = 1', 'sql'],
    ['<!DOCTYPE html>\n<html></html>', 'xml'],
    ['const a = [1, 2].map((x) => x + 1)\nconsole.log(a)', 'javascript']
  ])('%s', (code, lang) => {
    expect(codeTokens(code).lang).toBe(lang)
  })

  it('schéma ou texte : pas de langage', () => {
    expect(codeTokens('+---+\n| A |\n+---+').lang).toBe('')
    expect(codeTokens('Une phrase toute simple, sans code.').lang).toBe('')
  })
})

describe('demandes de l’aperçu', () => {
  it('répond à chaque bloc, avec le langage de son étiquette', () => {
    const replies = answerCodeRequest({
      type: 'NF_CODE_HIGHLIGHT',
      blocks: [
        { key: 3, text: 'def f(): pass', lang: '', label: { classes: 'lang py', text: 'PYTHON' } },
        { key: 4, text: 'x', lang: 'plaintext' }
      ]
    })!
    expect(replies.map((r) => [r.key, r.lang])).toEqual([
      [3, 'python'],
      [4, '']
    ])
  })

  it('demande mal formée ou trop longue : pas de coloration', () => {
    expect(answerCodeRequest(null)).toBeNull()
    expect(answerCodeRequest({ type: 'AUTRE', blocks: [] })).toBeNull()
    expect(answerCodeRequest({ type: 'NF_CODE_HIGHLIGHT', blocks: [null, { key: 'a' }] })).toEqual(
      []
    )
    const long = { key: 1, text: 'int x; '.repeat(10_000), lang: 'java' }
    expect(answerCodeRequest({ type: 'NF_CODE_HIGHLIGHT', blocks: [long] })).toEqual([
      { key: 1, lang: '', tokens: [] }
    ])
  })

  it('noms de langage', () => {
    expect(normalizeCodeLanguage(' JS ')).toBe('javascript')
    expect(codeLanguageOfLabel('lang', 'C++')).toBe('cpp')
    expect(codeLanguageOfLabel('lang py', 'Mon script')).toBe('python')
    expect(codeLanguageOfLabel('lang', 'Exemple')).toBe('')
  })
})
