import mathJaxUrl from 'mathjax/es5/tex-svg-full.js?url'
import { hasMath, splitMath } from '../../../shared/mathText'

/**
 * Formules d'une copie à exporter, dessinées une fois pour toutes en SVG : le fichier les montre sans MathJax
 * ni connexion. Le document est inerte (DOMParser) : rien de la note ne s'exécute dans l'app.
 */
interface MathJaxApi {
  startup: { promise: Promise<void> }
  tex2svg: (tex: string, options: { display: boolean }) => Element
}

let loading: Promise<MathJaxApi> | null = null

function loadMathJax(): Promise<MathJaxApi> {
  if (loading) return loading
  loading = new Promise<MathJaxApi>((resolve, reject) => {
    const win = window as unknown as { MathJax?: unknown }
    // Rien n'est composé dans la page de l'app : seulement des appels à tex2svg
    win.MathJax = {
      startup: { typeset: false },
      options: { enableMenu: false },
      svg: { fontCache: 'local' }
    }
    const script = document.createElement('script')
    script.src = mathJaxUrl
    script.onload = () => {
      const api = win.MathJax as MathJaxApi
      api.startup.promise.then(() => resolve(api), reject)
    }
    script.onerror = () => reject(new Error('MathJax introuvable'))
    document.head.appendChild(script)
  }).catch((err) => {
    loading = null
    throw err
  })
  return loading
}

const MATH_CSS =
  'mjx-container[jax="SVG"]{direction:ltr}' +
  'mjx-container[jax="SVG"]>svg{overflow:visible;min-height:1px;min-width:1px}' +
  'mjx-container[jax="SVG"][display="true"]{display:block;text-align:center;margin:1em 0;max-width:100%;overflow-x:auto;overflow-y:hidden}' +
  'mjx-assistive-mml{display:none}'

/** Dessine une seule formule TeX en SVG autonome (vide si erreur TeX). */
export async function renderSingleTexToSvg(tex: string, display: boolean): Promise<string> {
  try {
    const api = await loadMathJax()
    const drawn = api.tex2svg(tex, { display })
    if (drawn.querySelector('[data-mjx-error]')) return ''
    const svg = drawn.querySelector('svg')
    return svg ? svg.outerHTML : ''
  } catch (err) {
    console.warn('[Math] Rendu impossible :', tex, err)
    return ''
  }
}

/** Remplace les formules par leur dessin ; le HTML tel quel s'il n'y en a pas ou si le dessin échoue. */
export async function renderMathInHtml(html: string): Promise<string> {
  if (!hasMath(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const texts: Text[] = []
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n as Text
    if (text.parentElement?.closest('pre, code, script, style, textarea, noscript, kbd, svg'))
      continue
    if (splitMath(text.data).some((p) => p.math)) texts.push(text)
  }
  if (!texts.length) return html
  let api: MathJaxApi
  try {
    api = await loadMathJax()
  } catch (err) {
    console.error('[Export] Formules non dessinées', err)
    return html
  }
  for (const text of texts) {
    const fragment = doc.createDocumentFragment()
    for (const part of splitMath(text.data)) {
      if (!part.math) {
        // « \$ » écrit un simple dollar, comme dans l'aperçu
        fragment.append(part.text.replace(/\\\$/g, '$'))
        continue
      }
      try {
        const drawn = api.tex2svg(part.tex, { display: part.display })
        const error = drawn.querySelector('[data-mjx-error]')?.getAttribute('data-mjx-error')
        if (error) throw new Error(error)
        fragment.append(doc.importNode(drawn, true))
      } catch (err) {
        // Formule incorrecte : son texte reste
        console.warn('[Export] Formule non dessinée :', part.tex, err)
        fragment.append(part.display ? `$$${part.tex}$$` : `$${part.tex}$`)
      }
    }
    text.replaceWith(fragment)
  }
  const style = doc.createElement('style')
  style.textContent = MATH_CSS
  doc.head.append(style)
  const full = /<html[\s>]/i.test(html)
  return full
    ? '<!DOCTYPE html>\n' + doc.documentElement.outerHTML
    : style.outerHTML + '\n' + doc.body.innerHTML
}
