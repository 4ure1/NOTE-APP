import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import MDEditor from '@uiw/react-md-editor'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import wikiLinkPlugin from 'remark-wiki-link'

/**
 * Note Markdown → HTML à exporter, par le même moteur que l'aperçu (et le même filtre : ni script ni
 * gestionnaire), puis remise dans les balises du thème des notes.
 */
const SCHEMA = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    span: [...(defaultSchema.attributes?.span || []), 'style', 'className'],
    div: [...(defaultSchema.attributes?.div || []), 'style', 'className'],
    p: [...(defaultSchema.attributes?.p || []), 'style', 'className']
  }
}

/** Balises du moteur d'aperçu retirées : ancres des titres, bouton copier, couleurs de Prism. */
export function cleanMarkdownHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.querySelector('.wmde-markdown') ?? doc.body
  root.querySelectorAll('a.anchor, .copied, button').forEach((el) => el.remove())
  root.querySelectorAll('pre').forEach((pre) => {
    const code = pre.querySelector('code')
    const language = Array.from((code ?? pre).classList).find((c) => c.startsWith('language-'))
    const plain = doc.createElement('pre')
    const inner = doc.createElement('code')
    // Recoloré ensuite comme le code des notes HTML
    if (language && /^language-[a-z0-9+#-]{1,20}$/i.test(language)) inner.className = language
    inner.textContent = (code ?? pre).textContent?.replace(/\n$/, '') ?? ''
    plain.append(inner)
    pre.replaceWith(plain)
  })
  // Alertes GitHub (> [!NOTE])
  root.querySelectorAll('.markdown-alert').forEach((el) => {
    el.className = 'note'
    const title = el.querySelector('.markdown-alert-title')
    if (title) {
      title.querySelectorAll('svg').forEach((s) => s.remove())
      title.className = 'label'
    }
  })
  // Lien vers une autre note : du texte, sa cible n'est pas dans le fichier
  root.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || ''
    if (!/^(https?:|mailto:)/i.test(href)) {
      // Ancre d'un titre (sans texte) : rien à garder
      if (!(a.textContent || '').trim() && !a.querySelector('img')) {
        a.remove()
        return
      }
      const span = doc.createElement('span')
      while (a.firstChild) span.append(a.firstChild)
      a.replaceWith(span)
    }
  })
  root.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name
      const kept =
        /^(href|src|alt|title|class|style|colspan|rowspan|start|checked|type|width|height)$/
      // align (tableaux Markdown) : classe du thème
      if (name === 'align' && /^(left|center|right)$/.test(attr.value)) {
        el.classList.add('ta-' + attr.value)
      }
      if (!kept.test(name)) el.removeAttribute(name)
    }
    if (el.getAttribute('class') === '') el.removeAttribute('class')
  })
  return '<div class="container">\n' + root.innerHTML.trim() + '\n</div>'
}

export function markdownToHtml(source: string): string {
  const html = renderToStaticMarkup(
    createElement(MDEditor.Markdown, {
      source,
      remarkPlugins: [wikiLinkPlugin],
      rehypePlugins: [[rehypeSanitize, SCHEMA]]
    })
  )
  return cleanMarkdownHtml(html)
}
