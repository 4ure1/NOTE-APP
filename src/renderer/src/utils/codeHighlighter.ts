import hljs from 'highlight.js'

/**
 * Échappe les caractères HTML spéciaux (&, <, >)
 */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Déséchappe les entités HTML (une seule passe : `&amp;lt;` reste le texte `&lt;`)
 */
export function unescapeHtml(html: string): string {
  const ENTITIES: Record<string, string> = {
    lt: '<',
    gt: '>',
    amp: '&',
    quot: '"',
    apos: "'",
    nbsp: '\u00a0'
  }
  return html.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (full, hex, dec, name) => {
    if (name) return ENTITIES[name] ?? full
    const code = hex ? parseInt(hex, 16) : parseInt(dec, 10)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full
  })
}

// Classe du thème pour chaque famille de highlight.js (la première qui correspond)
const THEME_CLASSES: Array<[RegExp, string]> = [
  [/\bhljs-(comment|doctag)\b/, 'c'],
  [/\bhljs-title\b.*\bclass_/, 't'],
  [/\bhljs-title\b.*\bfunction_/, 'f'],
  [/\bhljs-(keyword|selector-tag|built_in)\b/, 'k'],
  [/\bhljs-type\b/, 't'],
  [/\bhljs-function\b/, 'f'],
  [/\bhljs-(string|regexp)\b/, 's'],
  [/\bhljs-(number|literal)\b/, 'n']
]

/**
 * Transforme le HTML produit par highlight.js vers les classes du theme.css :
 * .k = mots-clés (#569cd6)
 * .t = types/classes (#4ec9b0)
 * .f = fonctions (#dcdcaa)
 * .s = chaînes de caractères (#ce9178)
 * .n = nombres (#b5cea8)
 * .c = commentaires (#6a9955)
 * Les autres <span> sont retirés avec leur balise fermante : HTML propre.
 */
export function convertHljsToThemeClasses(hljsHtml: string): string {
  const kept: boolean[] = []
  return hljsHtml.replace(/<span class="([^"]*)">|<\/span>/g, (tag, cls?: string) => {
    if (cls === undefined) return tag === '</span>' && kept.pop() ? '</span>' : ''
    const found = THEME_CLASSES.find(([re]) => re.test(cls))
    kept.push(!!found)
    return found ? `<span class="${found[1]}">` : ''
  })
}

/**
 * Met en couleur un fragment de code avec détection automatique ou langage spécifié
 */
export function highlightCodeText(rawCode: string, lang?: string): string {
  try {
    let resultHtml = ''
    if (lang && hljs.getLanguage(lang)) {
      resultHtml = hljs.highlight(rawCode, { language: lang, ignoreIllegals: true }).value
    } else {
      resultHtml = hljs.highlightAuto(rawCode).value
    }
    return convertHljsToThemeClasses(resultHtml)
  } catch (err) {
    console.warn('Highlight failed, fallback to escaped text:', err)
    return escapeHtml(rawCode)
  }
}

function languageOf(attributes: string): string | undefined {
  const m = /\bclass\s*=\s*["'][^"']*\blang(?:uage)?-([a-zA-Z0-9_+#-]+)/i.exec(attributes)
  return m ? m[1].toLowerCase() : undefined
}

/**
 * Parcourt tout un document HTML et colore chaque bloc <pre> ou <pre><code> en texte simple avec des
 * spans k/t/f/s/n/c (theme.css). Seul le texte du code est remplacé : attributs, langage et balises du
 * bloc restent tels quels. Un bloc qui contient déjà une balise (coloration, gras, couleur) n'est pas
 * touché.
 */
export function highlightAllCodeBlocksInHtml(html: string): { newHtml: string; count: number } {
  let count = 0
  const blocks = /(<pre(\s[^>]*)?>)([\s\S]*?)(<\/pre>)/gi

  const newHtml = html.replace(blocks, (fullPre, open, preAttributes = '', inner, close) => {
    const code = /^(\s*<code(\s[^>]*)?>)([\s\S]*?)(<\/code>\s*)$/i.exec(inner)
    const source = (code ? code[3] : inner).replace(/<br\s*\/?>/gi, '\n')
    if (/<[a-z/!]/i.test(source)) return fullPre
    const rawCode = unescapeHtml(source)
    if (!rawCode.trim()) return fullPre

    const lang = languageOf((code && code[2]) || '') || languageOf(preAttributes)
    const highlighted = highlightCodeText(rawCode, lang)
    if (!highlighted.includes('<span')) return fullPre
    count++
    return open + (code ? code[1] + highlighted + code[4] : highlighted) + close
  })

  return { newHtml, count }
}
