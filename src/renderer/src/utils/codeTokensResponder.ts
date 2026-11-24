import { codeTokens, type CodeToken } from './codeHighlighter'
import { codeLanguageOfLabel } from './codeLanguages'

/**
 * Coloration du code dans l'aperçu : l'iframe envoie le texte de ses blocs (NF_CODE_HIGHLIGHT), l'app
 * répond par des positions colorées (NF_CODE_TOKENS). highlight.js ne tourne que côté app ; rien n'est
 * écrit dans la note.
 */
export interface CodeBlockRequest {
  key: number
  text: string
  lang: string
  label?: { classes: string; text: string }
}

export interface CodeBlockReply {
  key: number
  lang: string
  tokens: CodeToken[]
}

const MAX_BLOCKS = 200
const MAX_LENGTH = 40_000
const MAX_TOTAL = 400_000

/** Réponse à une demande venue d'un aperçu ; null si elle n'a pas la forme attendue. */
export function answerCodeRequest(data: unknown): CodeBlockReply[] | null {
  const request = data as { type?: unknown; blocks?: unknown } | null
  if (!request || request.type !== 'NF_CODE_HIGHLIGHT' || !Array.isArray(request.blocks)) {
    return null
  }
  let total = 0
  const replies: CodeBlockReply[] = []
  for (const raw of request.blocks.slice(0, MAX_BLOCKS)) {
    const block = raw as Partial<CodeBlockRequest> | null
    if (!block || typeof block.key !== 'number' || typeof block.text !== 'string') continue
    total += block.text.length
    // Trop long : sans couleur, plutôt qu'un aperçu qui rame à chaque frappe
    if (block.text.length > MAX_LENGTH || total > MAX_TOTAL) {
      replies.push({ key: block.key, lang: '', tokens: [] })
      continue
    }
    const label = block.label
    const lang =
      (typeof block.lang === 'string' && block.lang) ||
      (label && typeof label.classes === 'string' && typeof label.text === 'string'
        ? codeLanguageOfLabel(label.classes, label.text)
        : '')
    replies.push({ key: block.key, ...codeTokens(block.text, lang) })
  }
  return replies
}

/** Répond aux aperçus de la fenêtre (aperçu principal et panneau côte à côte). */
export function installCodeTokensResponder(win: Window): void {
  win.addEventListener('message', (event) => {
    if (event.data?.type !== 'NF_CODE_HIGHLIGHT') return
    // Seulement une iframe de l'app
    const frame = Array.from(win.document.querySelectorAll('iframe')).find(
      (f) => f.contentWindow === event.source
    )
    if (!frame || !frame.contentWindow) return
    const blocks = answerCodeRequest(event.data)
    if (blocks) frame.contentWindow.postMessage({ type: 'NF_CODE_TOKENS', blocks }, '*')
  })
}
