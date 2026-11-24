import hljs from 'highlight.js'
import { CODE_LANGUAGES, codeLanguageOfLabel, normalizeCodeLanguage } from './codeLanguages'

/** Morceau de code coloré : [début, fin, classe du thème], sans recouvrement, dans l'ordre. */
export type CodeToken = [number, number, string]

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
    nbsp: ' '
  }
  return html.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (full, hex, dec, name) => {
    if (name) return ENTITIES[name] ?? full
    const code = hex ? parseInt(hex, 16) : parseInt(dec, 10)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full
  })
}

// Classe du thème pour chaque famille de highlight.js (la première qui correspond) :
// .k mots-clés, .t types, .f fonctions, .s chaînes, .n nombres, .c commentaires, .v variables et
// attributs, .m annotations et directives, .x texte normal (variable dans une chaîne)
const THEME_CLASSES: Array<[RegExp, string]> = [
  [/\bhljs-(comment|doctag)\b/, 'c'],
  [/\bhljs-title\b.*\bclass_/, 't'],
  [/\bhljs-title\b/, 'f'],
  [/\bhljs-(keyword|selector-tag|built_in|name)\b/, 'k'],
  [/\bhljs-type\b/, 't'],
  [/\bhljs-function\b/, 'f'],
  [/\bhljs-(string|regexp)\b/, 's'],
  [/\bhljs-(number|literal|symbol)\b/, 'n'],
  [/\bhljs-(variable|attr|attribute|property|template-variable|selector-class|selector-id)\b/, 'v'],
  [/\bhljs-meta\b/, 'm'],
  [/\bhljs-subst\b/, 'x']
]
// Spans de coloration déjà écrits dans une note (Ctrl+Maj+H)
const COLORED = /<span class="[ktfsncvmx]">/
// Au-delà, la détection du langage ne lit que le début
const DETECT_LENGTH = 3000
// En dessous de ce score, le texte n'est sans doute pas du code : pas de couleur
const MIN_RELEVANCE = 4

// Signes sans équivoque, dans l'ordre : highlight.js confond souvent deux langages proches sur un court
// extrait (Java pris pour du TypeScript…)
const SIGNATURES: Array<[RegExp, string]> = [
  [/<\?php/, 'php'],
  [/^\s*<(!doctype|html|\?xml|svg|div|p|ul|table)\b/i, 'xml'],
  [/#include\s*<(iostream|vector|string|map|algorithm)>|\bstd::|\bcout\s*<</, 'cpp'],
  [/#include\s*[<"]|\bprintf\s*\(".*\\n"/, 'c'],
  [/\busing System\b|\bConsole\.(Write|Read)|\bnamespace [A-Z]/, 'csharp'],
  [
    /\bSystem\.(out|in|err)\b|@Override\b|\bpublic static void main\b|\bimport java[x.]|\bpublic (final |abstract )?(class|interface|enum|record) [A-Z]/,
    'java'
  ],
  [/^\s*(def \w+\(.*\).*:|class \w+.*:\s*$|from \w[\w.]* import |elif .*:|print\()/m, 'python'],
  [/^\s*(SELECT\b[\s\S]*\bFROM|INSERT INTO|CREATE TABLE|UPDATE \w+ SET|ALTER TABLE)\b/im, 'sql'],
  [/^#!.*\b(ba)?sh\b/, 'bash'],
  [/\b(Get|Set|New|Remove|Write)-[A-Z]\w+/, 'powershell'],
  [/^\s*(interface|type) \w+ *[={]|:\s*(string|number|boolean)\b/m, 'typescript'],
  [/\bconsole\.log\(|=>|^\s*(const|let|var) \w+ *=/m, 'javascript']
]

function themeClassOf(hljsClasses: string): string {
  const found = THEME_CLASSES.find(([re]) => re.test(hljsClasses))
  return found ? found[1] : ''
}

/** Langage demandé, sinon deviné parmi les langages proposés ; '' : pas de coloration. */
function resolveLanguage(code: string, lang?: string): string {
  const asked = normalizeCodeLanguage(lang || '')
  if (asked === 'plaintext') return ''
  if (asked && hljs.getLanguage(asked)) return asked
  const sample = code.slice(0, DETECT_LENGTH)
  const sign = SIGNATURES.find(([re]) => re.test(sample))
  if (sign) return sign[1]
  try {
    const guess = hljs.highlightAuto(
      sample,
      CODE_LANGUAGES.map((l) => l.id).filter((id) => id !== 'plaintext')
    )
    return guess.relevance >= MIN_RELEVANCE ? guess.language || '' : ''
  } catch (err) {
    console.error('[Coloration du code]', err)
    return ''
  }
}

/** Colore un texte de code : langage utilisé et morceaux colorés (positions dans le texte). */
export function codeTokens(code: string, lang?: string): { lang: string; tokens: CodeToken[] } {
  const used = resolveLanguage(code, lang)
  if (!used) return { lang: '', tokens: [] }
  let html: string
  try {
    html = hljs.highlight(code, { language: used, ignoreIllegals: true }).value
  } catch (err) {
    console.error('[Coloration du code]', err)
    return { lang: '', tokens: [] }
  }
  const tokens: CodeToken[] = []
  const stack: string[] = []
  let pos = 0
  for (const part of html.split(/(<span class="[^"]*">|<\/span>)/)) {
    if (part === '</span>') {
      stack.pop()
    } else if (part.startsWith('<span class="')) {
      // Un morceau sans classe du thème garde la couleur de celui qui le contient
      stack.push(themeClassOf(part.slice(13, -2)) || stack[stack.length - 1] || '')
    } else if (part) {
      const length = unescapeHtml(part).length
      const cls = stack[stack.length - 1] || ''
      const last = tokens[tokens.length - 1]
      if (cls && last && last[2] === cls && last[1] === pos) last[1] = pos + length
      else if (cls) tokens.push([pos, pos + length, cls])
      pos += length
    }
  }
  return { lang: used, tokens }
}

/**
 * Ajoute les spans de coloration au HTML d'un bloc de code sans toucher à ses balises : un texte déjà
 * coloré à la main (span, font ou mark) garde sa couleur, gras et italique restent.
 */
function colorInner(inner: string, tokens: CodeToken[]): string {
  let out = ''
  let pos = 0
  let index = 0
  const open: boolean[] = []
  for (const part of inner.split(/(<[^>]*>)/)) {
    if (!part) continue
    if (/^<\//.test(part)) {
      open.pop()
      out += part
    } else if (/^<br\b/i.test(part)) {
      pos++
      out += part
    } else if (/^<[a-z]/i.test(part)) {
      if (!/\/>$/.test(part) && !/^<(img|wbr|hr|input)\b/i.test(part)) {
        open.push(/^<(span|font|mark)\b/i.test(part) && /\s(class|style|color)\s*=/i.test(part))
      }
      out += part
    } else if (/^<!/.test(part)) {
      out += part
    } else {
      const manual = open.some((m) => m) || open.length > 20
      let current = ''
      for (const unit of part.match(/&(?:#x[0-9a-f]+|#\d+|[a-z]+);|[\s\S]/gi) || []) {
        const length = unescapeHtml(unit).length
        while (index < tokens.length && tokens[index][1] <= pos) index++
        const token = tokens[index]
        const cls = !manual && token && token[0] <= pos ? token[2] : ''
        if (cls !== current) {
          if (current) out += '</span>'
          if (cls) out += `<span class="${cls}">`
          current = cls
        }
        out += unit
        pos += length
      }
      if (current) out += '</span>'
    }
  }
  return out
}

function languageOf(attributes: string): string {
  const m = /\bclass\s*=\s*["'][^"']*\blang(?:uage)?-([a-zA-Z0-9_+#-]+)/i.exec(attributes)
  return m ? m[1].toLowerCase() : ''
}

/** Langage écrit dans l'étiquette posée juste avant le bloc (<span class="lang java">JAVA</span>). */
function labelBefore(html: string): string {
  const m = /<span\s[^>]*class="([^"]*\blang\b[^"]*)"[^>]*>([^<]*)<\/span>\s*$/i.exec(
    html.slice(-300)
  )
  return m ? codeLanguageOfLabel(m[1], m[2]) : ''
}

/**
 * Parcourt tout un document HTML et colore ses blocs <pre> ou <pre><code> avec des spans k/t/f/s/n/c…
 * (theme.css). Attributs, langage et balises du bloc restent tels quels, la mise en forme manuelle aussi.
 * Un bloc déjà coloré par l'app n'est pas touché, sauf avec fill (export : seul le reste est coloré).
 */
export function highlightAllCodeBlocksInHtml(
  html: string,
  options: { fill?: boolean } = {}
): { newHtml: string; count: number } {
  let count = 0
  const blocks = /(<pre(\s[^>]*)?>)([\s\S]*?)(<\/pre>)/gi

  const newHtml = html.replace(
    blocks,
    (fullPre, open, preAttributes = '', inner, close, offset: number) => {
      if (!options.fill && COLORED.test(inner)) return fullPre
      const code = /^(\s*<code(\s[^>]*)?>)([\s\S]*)(<\/code>\s*)$/i.exec(inner)
      const source: string = code ? code[3] : inner
      const text = unescapeHtml(source.replace(/<br\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ''))
      if (!text.trim()) return fullPre

      const lang =
        languageOf((code && code[2]) || '') ||
        languageOf(preAttributes) ||
        labelBefore(html.slice(0, offset))
      const { tokens } = codeTokens(text, lang)
      if (!tokens.length) return fullPre
      const colored = colorInner(source, tokens)
      if (colored === source) return fullPre
      count++
      return open + (code ? code[1] + colored + code[4] : colored) + close
    }
  )

  return { newHtml, count }
}
