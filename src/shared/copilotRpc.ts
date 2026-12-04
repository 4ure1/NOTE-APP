/**
 * Messages JSON-RPC échangés avec le serveur Copilot (`@github/copilot-language-server`).
 *
 * Le serveur ne fait pas que répondre : il envoie aussi ses propres demandes (réglages
 * `workspace/configuration`, `window/workDoneProgress/create`…) et attend une réponse. Sans réponse,
 * il pouvait rester bloqué et ne proposer aucune suggestion. Ses demandes portent leurs propres numéros,
 * qu'il ne faut pas confondre avec ceux des demandes de l'app.
 */

export type RpcIncoming =
  | {
      kind: 'response'
      id: number
      result?: unknown
      error?: { code?: number; message?: string }
    }
  | { kind: 'request'; id: number | string; method: string; params?: unknown }
  | { kind: 'notification'; method: string; params?: unknown }
  | { kind: 'invalid' }

/** Sorte d'un message reçu du serveur. */
export function classifyRpcMessage(msg: unknown): RpcIncoming {
  if (!msg || typeof msg !== 'object') return { kind: 'invalid' }
  const m = msg as Record<string, unknown>
  const hasId = typeof m.id === 'number' || typeof m.id === 'string'
  if (typeof m.method === 'string') {
    if (hasId) {
      return { kind: 'request', id: m.id as number | string, method: m.method, params: m.params }
    }
    return { kind: 'notification', method: m.method, params: m.params }
  }
  // Une réponse à une demande de l'app : numéro, et résultat ou erreur
  if (typeof m.id === 'number' && ('result' in m || 'error' in m)) {
    const error =
      m.error && typeof m.error === 'object'
        ? (m.error as { code?: number; message?: string })
        : undefined
    return { kind: 'response', id: m.id, result: m.result, ...(error ? { error } : {}) }
  }
  return { kind: 'invalid' }
}

/** Valeur d'une section de réglages (`github.copilot`), ou null si elle n'existe pas. */
function settingAt(settings: Record<string, unknown>, section: unknown): unknown {
  if (typeof section !== 'string' || !section) return settings
  let cur: unknown = settings
  for (const part of section.split('.')) {
    if (!cur || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, part)) {
      return null
    }
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

/**
 * Curseur au milieu d'une ligne qui ne finit que par des fermetures (`</p>`, `)`, `"`…) : Copilot ne
 * propose souvent rien en milieu de ligne. On lui envoie la ligne comme si elle s'arrêtait au curseur
 * (`suffix` sans ce reste), puis on retire ce reste s'il le recopie à la fin de sa proposition.
 */
export function prepareMidLineSuffix(suffix: string): { suffix: string; rest: string } {
  const nl = suffix.indexOf('\n')
  const rest = nl === -1 ? suffix : suffix.slice(0, nl)
  const closingOnly = /^\s*(?:<\/[a-zA-Z][\w-]*>\s*|[)\]}"'`;,.:]\s*)+$/.test(rest)
  if (!rest.trim() || !closingOnly) return { suffix, rest: '' }
  return { suffix: suffix.slice(rest.length), rest }
}

/** Proposition sans le reste de ligne qu'elle recopierait (il est déjà après le curseur). */
export function trimEchoedRest(text: string, rest: string): string {
  const tail = rest.trim()
  if (!tail) return text
  const trimmed = text.replace(/\s+$/, '')
  return trimmed.endsWith(tail) ? trimmed.slice(0, trimmed.length - tail.length) : text
}

export type RpcReply = { result: unknown } | { error: { code: number; message: string } }

/** Réponse de l'app à une demande du serveur. */
export function replyToServerRequest(
  method: string,
  params: unknown,
  settings: Record<string, unknown>
): RpcReply {
  if (method === 'workspace/configuration') {
    type Item = { section?: unknown } | null
    const raw = params && typeof params === 'object' ? (params as { items?: unknown }).items : null
    const items: Item[] = Array.isArray(raw) ? (raw as Item[]) : []
    return { result: items.map((item) => settingAt(settings, item && item.section)) }
  }
  // Demandes d'interface sans objet ici : acceptées sans rien afficher
  if (
    method === 'window/workDoneProgress/create' ||
    method === 'window/showMessageRequest' ||
    method === 'window/showDocument' ||
    method === 'client/registerCapability' ||
    method === 'client/unregisterCapability' ||
    method === 'workspace/workspaceFolders'
  ) {
    return { result: null }
  }
  return { error: { code: -32601, message: `Méthode non prise en charge : ${method}` } }
}
