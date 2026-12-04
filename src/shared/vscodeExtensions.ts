export type InlineAiProvider =
  | 'local'
  | 'copilot-lsp'
  | 'github'
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'custom'

export interface InlineAiConfig {
  enabled: boolean
  provider: InlineAiProvider
  endpoint: string
  model: string
  apiKey: string
  debounceMs: number
  maxTokens: number
}

export const DEFAULT_INLINE_AI_CONFIG: InlineAiConfig = {
  enabled: true,
  provider: 'local',
  endpoint: 'http://127.0.0.1:11434/api/generate',
  model: 'qwen2.5-coder:7b',
  apiKey: '',
  debounceMs: 280,
  maxTokens: 120
}

export interface VscodeSnippetEntry {
  name: string
  prefix: string
  body: string
  description: string
  scope?: string
}

export interface MonacoThemeRule {
  token: string
  foreground?: string
  background?: string
  fontStyle?: string
}

export interface MonacoThemePayload {
  id: string
  label: string
  base: 'vs-dark' | 'vs' | 'hc-black'
  inherit: boolean
  rules: MonacoThemeRule[]
  colors: Record<string, string>
}

export type CustomExtensionKind = 'snippets' | 'theme' | 'command'

export interface CustomCommandDef {
  id: string
  title: string
  script: string
}

export interface InstalledExtension {
  id: string
  name: string
  displayName: string
  publisher: string
  version: string
  description: string
  enabled: boolean
  source: 'vsix' | 'vscode-local' | 'custom'
  customKind?: CustomExtensionKind
  snippets: VscodeSnippetEntry[]
  themes: MonacoThemePayload[]
  commands: CustomCommandDef[]
  warnings: string[]
  rawFiles?: Record<string, string>
}

export interface LocalVscodeExtensionInfo {
  folderName: string
  folderPath: string
  id: string
  displayName: string
  publisher: string
  version: string
  description: string
  hasSnippets: boolean
  hasThemes: boolean
  hasLanguages: boolean
  isBinaryOrAuthLocked: boolean
}

export interface InlineCompletionRequest {
  prefix: string
  suffix: string
  language: string
  filePath?: string
}

/** Supprime les commentaires // et /* *\/ des JSONC VS Code sans casser les URL dans les chaînes. */
export function stripJsonComments(input: string): string {
  let out = ''
  let inStr = false
  let esc = false
  let i = 0
  while (i < input.length) {
    const ch = input[i]
    const next = input[i + 1]
    if (inStr) {
      out += ch
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      i += 1
      continue
    }
    if (ch === '"') {
      inStr = true
      out += ch
      i += 1
      continue
    }
    if (ch === '/' && next === '/') {
      while (i < input.length && input[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i += 1
      i += 2
      continue
    }
    out += ch
    i += 1
  }
  return out.replace(/,\s*([}\]])/g, '$1')
}

export function parseVscodeSnippetsJson(
  rawJson: string,
  defaultScope?: string
): VscodeSnippetEntry[] {
  try {
    const parsed = JSON.parse(stripJsonComments(rawJson)) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return []
    const out: VscodeSnippetEntry[] = []
    for (const [name, rawEntry] of Object.entries(parsed)) {
      if (!rawEntry || typeof rawEntry !== 'object') continue
      const entry = rawEntry as Record<string, unknown>
      const prefixes = Array.isArray(entry.prefix)
        ? entry.prefix.filter((p): p is string => typeof p === 'string' && p.length > 0)
        : typeof entry.prefix === 'string' && entry.prefix.length > 0
          ? [entry.prefix]
          : []
      const bodyRaw = Array.isArray(entry.body)
        ? entry.body.filter((l): l is string => typeof l === 'string').join('\n')
        : typeof entry.body === 'string'
          ? entry.body
          : ''
      if (!prefixes.length || !bodyRaw) continue
      const description = typeof entry.description === 'string' ? entry.description : name
      const scope = typeof entry.scope === 'string' ? entry.scope : defaultScope
      for (const prefix of prefixes) {
        out.push({ name, prefix, body: bodyRaw, description, scope })
      }
    }
    return out
  } catch {
    return []
  }
}

export function convertVscodeThemeToMonaco(
  id: string,
  label: string,
  rawJson: string,
  uiTheme?: string
): MonacoThemePayload | null {
  try {
    const parsed = JSON.parse(stripJsonComments(rawJson)) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return null
    const base: 'vs-dark' | 'vs' | 'hc-black' =
      uiTheme === 'vs' || parsed.type === 'light'
        ? 'vs'
        : uiTheme === 'hc-black'
          ? 'hc-black'
          : 'vs-dark'

    const colors: Record<string, string> = {}
    if (parsed.colors && typeof parsed.colors === 'object') {
      for (const [k, v] of Object.entries(parsed.colors as Record<string, unknown>)) {
        if (typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v)) {
          colors[k] = v
        }
      }
    }

    const rules: MonacoThemeRule[] = []
    const tokenColors = Array.isArray(parsed.tokenColors) ? parsed.tokenColors : []
    for (const tc of tokenColors) {
      if (!tc || typeof tc !== 'object') continue
      const item = tc as Record<string, unknown>
      const settings = item.settings as Record<string, unknown> | undefined
      if (!settings || typeof settings !== 'object') continue
      const scopes = Array.isArray(item.scope)
        ? item.scope.filter((s): s is string => typeof s === 'string')
        : typeof item.scope === 'string'
          ? item.scope.split(',').map((s) => s.trim())
          : []
      const fg =
        typeof settings.foreground === 'string' ? settings.foreground.replace(/^#/, '') : undefined
      const bg =
        typeof settings.background === 'string' ? settings.background.replace(/^#/, '') : undefined
      const fontStyle = typeof settings.fontStyle === 'string' ? settings.fontStyle : undefined
      for (const scope of scopes) {
        if (!scope) continue
        rules.push({
          token: scope,
          ...(fg ? { foreground: fg } : {}),
          ...(bg ? { background: bg } : {}),
          ...(fontStyle ? { fontStyle } : {})
        })
      }
    }

    return {
      id: id.replace(/[^a-zA-Z0-9-_]/g, '-'),
      label,
      base,
      inherit: true,
      rules,
      colors
    }
  } catch {
    return null
  }
}

export function sanitizeExtensionId(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-ext'
  )
}
