/**
 * Frappe dans le code : mettre à jour l'aperçu sur place (contenu du <body> remplacé) au lieu de le
 * recharger. Un rechargement remontait en haut de la note, rechargeait MathJax (~2 Mo) et perdait la
 * lettre tapée et le curseur si l'on cliquait dans l'aperçu à ce moment-là.
 *
 * On ne recharge que si la mise à jour sur place ne suffirait pas : <head> ou balise <body> modifiés,
 * script dans la note (il ne serait pas réexécuté), première formule alors que MathJax n'est pas chargé.
 */

export interface NoteDocParts {
  /** Tout ce qui précède la balise <body> (doctype, <html>, <head>). */
  beforeBody: string
  /** La balise <body …> elle-même ('' pour une note sans <body>). */
  bodyOpen: string
  /** Contenu du <body>. */
  body: string
}

/** Découpe une note ; null si sa forme est inhabituelle (<html> ou <head> sans <body>). */
export function splitNoteDocument(code: string): NoteDocParts | null {
  const open = /<body\b[^>]*>/i.exec(code)
  if (!open) {
    if (/<html\b|<head\b/i.test(code)) return null
    return { beforeBody: '', bodyOpen: '', body: code }
  }
  const start = open.index + open[0].length
  const closeIdx = code.toLowerCase().lastIndexOf('</body>')
  if (closeIdx !== -1 && closeIdx < start) return null
  return {
    beforeBody: code.slice(0, open.index),
    bodyOpen: open[0],
    body: closeIdx === -1 ? code.slice(start) : code.slice(start, closeIdx)
  }
}

/** Formules à dessiner (mêmes signes que ceux qui font charger MathJax dans l'aperçu). */
export function hasMathMarkers(code: string): boolean {
  return code.includes('$') || code.includes('\\(') || code.includes('\\[')
}

export type PreviewSync = { kind: 'patch'; body: string } | { kind: 'reload' }

/**
 * Mise à jour de l'aperçu affiché pour `prevCode` (texte d'où vient son document) vers `nextCode`.
 * `tag` marque les lignes source (scroll synchronisé) comme au chargement : appliqué au texte entier,
 * pour que les numéros de ligne restent justes.
 */
export function decidePreviewSync(
  prevCode: string,
  nextCode: string,
  tag: (code: string) => string = (c) => c
): PreviewSync {
  // Note vidée : l'aperçu montre un contenu par défaut, rechargement
  if (!prevCode.trim() || !nextCode.trim()) return { kind: 'reload' }
  const prev = splitNoteDocument(prevCode)
  const next = splitNoteDocument(nextCode)
  if (!prev || !next) return { kind: 'reload' }
  if (prev.beforeBody !== next.beforeBody || prev.bodyOpen !== next.bodyOpen) {
    return { kind: 'reload' }
  }
  // Scripts de la note : jamais réexécutés par une mise à jour sur place
  if (/<script\b/i.test(prev.body) || /<script\b/i.test(next.body)) return { kind: 'reload' }
  // MathJax n'est chargé que si la note contenait déjà une formule au chargement
  if (hasMathMarkers(nextCode) && !hasMathMarkers(prevCode)) return { kind: 'reload' }
  const tagged = splitNoteDocument(tag(nextCode))
  if (!tagged) return { kind: 'reload' }
  return { kind: 'patch', body: tagged.body }
}
