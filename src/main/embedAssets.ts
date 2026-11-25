import fs from 'fs'
import path from 'path'
import { assertSafeNotePath } from './agent/security'

/**
 * Fichier HTML à partager : les images et feuilles de style rangées à côté de la note sont écrites dans la
 * copie exportée (data:). Seulement des fichiers du dossier de notes ; la note elle-même n'est pas modifiée.
 */

const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
}
const MAX_FILE = 10 * 1024 * 1024
const MAX_TOTAL = 40 * 1024 * 1024

export interface EmbedResult {
  html: string
  embedded: number
  /** Fichiers demandés par la note et absents, trop lourds ou hors du dossier de notes. */
  missing: string[]
  /** Images prises sur internet : elles restent des liens. */
  remote: number
}

function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** Chemin relatif au dossier de notes (POSIX) ; null s'il en sort ou n'est pas un lien local. */
export function localAssetPath(url: string, notePath: string): string | null {
  const clean = decodeEntities(url).trim()
  if (!clean || /^([a-z][a-z0-9+.-]*:|\/\/|#|\/|\\)/i.test(clean)) return null
  let file = clean.replace(/[?#].*$/, '').replace(/\\/g, '/')
  try {
    file = decodeURIComponent(file)
  } catch (err) {
    console.debug('[Export] Adresse non décodable', err)
  }
  const stack = notePath.replace(/\\/g, '/').split('/').filter(Boolean).slice(0, -1)
  for (const part of file.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (!stack.length) return null
      stack.pop()
    } else stack.push(part)
  }
  return stack.join('/') || null
}

export function embedLocalAssets(html: string, notesDir: string, notePath: string): EmbedResult {
  const result: EmbedResult = { html, embedded: 0, missing: [], remote: 0 }
  const cache = new Map<string, string | null>()
  let total = 0

  const read = (relative: string): Buffer | null => {
    try {
      const full = assertSafeNotePath(notesDir, relative)
      const stat = fs.statSync(full)
      if (!stat.isFile() || stat.size > MAX_FILE || total + stat.size > MAX_TOTAL) return null
      total += stat.size
      return fs.readFileSync(full)
    } catch (err) {
      console.warn('[Export] Fichier non intégré :', relative, err)
      return null
    }
  }

  const miss = (url: string): void => {
    if (!result.missing.includes(url)) result.missing.push(url)
  }

  /** Adresse data: d'une image locale ; null : à laisser telle quelle. */
  const imageData = (url: string, from: string): string | null => {
    const raw = decodeEntities(url).trim()
    if (/^(https?:)?\/\//i.test(raw)) result.remote++
    // Adresse complète, data:, file:… : laissée ; file: ou C:\ ne marchera pas ailleurs
    if (/^(file:|[a-z]:[\\/])/i.test(raw)) miss(raw)
    const isLocal = !!raw && !/^([a-z][a-z0-9+.-]*:|\/\/|#|\/|\\)/i.test(raw)
    if (!isLocal) return null
    const relative = localAssetPath(url, from)
    const type = relative ? IMAGE_TYPES[path.posix.extname(relative).toLowerCase()] : undefined
    if (!relative || !type) {
      miss(raw)
      return null
    }
    if (!cache.has(relative)) {
      const bytes = read(relative)
      cache.set(relative, bytes ? `data:${type};base64,${bytes.toString('base64')}` : null)
      if (bytes) result.embedded++
    }
    const data = cache.get(relative) ?? null
    if (!data) miss(raw)
    return data
  }

  const embedCssUrls = (css: string, from: string): string =>
    css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (all, _quote, url: string) => {
      const data = imageData(url, from)
      return data ? `url("${data}")` : all
    })

  // Feuilles de style locales, puis images, puis arrière-plans
  let out = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/\brel\s*=\s*["']?stylesheet/i.test(tag)) return tag
    const href = /\bhref\s*=\s*(["'])(.*?)\1/i.exec(tag)
    const relative = href ? localAssetPath(href[2], notePath) : null
    if (!href || !relative || path.posix.extname(relative).toLowerCase() !== '.css') return tag
    const bytes = read(relative)
    if (!bytes) {
      miss(href[2])
      return tag
    }
    result.embedded++
    const css = embedCssUrls(bytes.toString('utf8'), relative).replace(/<\/style/gi, '<\\/style')
    return `<style>\n${css}\n</style>`
  })
  out = out.replace(
    /(<(?:img|source|image|input|video|audio)\b(?:[^>"']|"[^"]*"|'[^']*')*?\s(?:src|href|xlink:href|poster)\s*=\s*)(?:(["'])(.*?)\2|([^\s"'>]+))/gi,
    (all, start: string, quote: string | undefined, quoted: string, bare: string) => {
      const data = imageData(quoted ?? bare, notePath)
      return data ? start + (quote ?? '"') + data + (quote ?? '"') : all
    }
  )
  // Une liste srcset désignerait encore les fichiers d'origine
  out = out.replace(
    /(<(?:img|source)\b[^>]*?)\ssrcset\s*=\s*(["'])(.*?)\2/gi,
    (all, start, _q, list) => (/^\s*(https?:|data:)/i.test(list) ? all : start)
  )
  out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_all, open, css, close) => {
    return open + (css.includes('url(') ? embedCssUrls(css, notePath) : css) + close
  })
  // Seulement dans une balise : un exemple de code montrant style="…" reste tel quel
  out = out.replace(/<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi, (tag) =>
    tag.replace(/(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/gi, (all, start: string, _q, css: string) => {
      if (!/url\(/i.test(css)) return all
      const plain = decodeEntities(css)
      const done = embedCssUrls(plain, notePath)
      if (done === plain) return all
      return start + '"' + done.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"'
    })
  )
  result.html = out
  return result
}
