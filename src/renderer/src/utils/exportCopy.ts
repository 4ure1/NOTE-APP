import { highlightAllCodeBlocksInHtml } from './codeHighlighter'
import { markCanvasWidths } from './phoneCanvas'
import { renderMathInHtml } from './exportMath'
import { previewThemeMessage } from './appTheme'

/**
 * Copie d'une note HTML prête à être exportée : couleurs du code écrites, et pour un fichier HTML formules
 * dessinées et largeur des canvas inscrite pour les écrans étroits. La note elle-même n'est pas modifiée.
 */
export async function exportCopyOf(html: string, format: 'html' | 'pdf'): Promise<string> {
  const colored = highlightAllCodeBlocksInHtml(html, { fill: true }).newHtml
  // PDF : chargé par une adresse data: de 2 Mo au plus (exportNote.ts), rien d'ajouté
  if (format === 'pdf') return colored
  const marked = markCanvasWidths(colored, (text) =>
    new DOMParser().parseFromString(text, 'text/html')
  )
  return renderMathInHtml(marked)
}

/** Couleurs et police choisies dans les Paramètres, telles que dans l'aperçu. */
export function exportExtraCss(): string {
  return previewThemeMessage().css
}

/** Ce qui n'a pas pu être mis dans le fichier ; '' si tout y est. */
export function describeExportGaps(res: { missing?: string[]; remoteImages?: number }): string {
  const parts: string[] = []
  const missing = res.missing?.length ?? 0
  if (missing) {
    parts.push(
      missing > 1
        ? `${missing} fichiers introuvables (${res.missing!.slice(0, 2).join(', ')}…)`
        : `fichier introuvable (${res.missing![0]})`
    )
  }
  if (res.remoteImages) {
    parts.push(
      res.remoteImages > 1
        ? `${res.remoteImages} images restent en ligne`
        : 'une image reste en ligne'
    )
  }
  return parts.join(' ; ')
}
