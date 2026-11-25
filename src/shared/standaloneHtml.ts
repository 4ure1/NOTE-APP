/**
 * Note HTML autonome, prête à être envoyée (téléphone, e-mail) : le thème des notes est écrit dans le
 * fichier, la page s'adapte à la largeur de l'écran. La note elle-même n'est pas modifiée.
 */

/** Début des règles « téléphone » dans theme.css. */
export const PHONE_MARKER = '/* ==== Téléphone ==== */'

function phoneCss(themeCss: string): string {
  const i = themeCss.indexOf(PHONE_MARKER)
  return i === -1 ? '' : themeCss.slice(i)
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Pas de </style> dans le CSS écrit (un thème personnalisé pourrait en contenir)
function styleTag(css: string): string {
  return '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>\n'
}

/** Insère text juste après la balise ouvrante tag, sinon renvoie null. */
function afterOpenTag(html: string, tag: string, text: string): string | null {
  const m = new RegExp('<' + tag + '(\\s[^>]*)?>', 'i').exec(html)
  if (!m) return null
  const at = m.index + m[0].length
  return html.slice(0, at) + text + html.slice(at)
}

/** extraCss : réglages de l'app visibles dans l'aperçu (couleurs du thème choisi, police des notes). */
export function buildStandaloneHtml(
  title: string,
  html: string,
  themeCss: string,
  extraCss = ''
): string {
  const hasViewport = /<meta\b[^>]*name\s*=\s*["']?viewport/i.test(html)
  const hasCharset = /<meta\b[^>]*charset/i.test(html)
  const metas =
    (hasCharset ? '' : '\n<meta charset="UTF-8">') +
    (hasViewport ? '' : '\n<meta name="viewport" content="width=device-width, initial-scale=1">') +
    '\n'
  if (/<head[\s>]/i.test(html) && /<\/head>/i.test(html)) {
    // Thème d'abord (le style de la note garde le dernier mot), règles téléphone après lui
    const opened = afterOpenTag(html, 'head', metas + styleTag(themeCss))!
    const end = opened.search(/<\/head>/i)
    return opened.slice(0, end) + styleTag(extraCss + '\n' + phoneCss(themeCss)) + opened.slice(end)
  }
  const head =
    '<head>' +
    metas +
    '<title>' +
    escapeText(title) +
    '</title>\n' +
    styleTag(themeCss + '\n' + extraCss) +
    '</head>\n'
  const inHtml = afterOpenTag(html, 'html', '\n' + head)
  if (inHtml) return /<!doctype/i.test(inHtml.slice(0, 200)) ? inHtml : '<!DOCTYPE html>\n' + inHtml
  // Fragment : page complète autour
  const body = /class\s*=\s*["'][^"']*\bcontainer\b/.test(html)
    ? html
    : '<div class="container">\n' + html + '\n</div>'
  return '<!DOCTYPE html>\n<html lang="fr">\n' + head + '<body>\n' + body + '\n</body>\n</html>\n'
}
