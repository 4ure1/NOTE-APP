import { describe, expect, it, vi } from 'vitest'

interface Provider {
  provideCompletionItems: (
    model: { getLineContent: () => string },
    position: { lineNumber: number; column: number }
  ) => { suggestions: Array<{ filterText?: string; insertText: string }> }
}
const providers = vi.hoisted(() => [] as unknown[])
vi.mock('monaco-editor', () => ({
  languages: {
    registerCompletionItemProvider: (_lang: string, p: unknown) => {
      providers.push(p)
      return { dispose: () => undefined }
    },
    CompletionItemKind: {},
    CompletionItemInsertTextRule: { InsertAsSnippet: 4 }
  },
  Range: class {}
}))
import { registerEnhancedCompletions } from './monacoCompletions'

describe('menu « / » de l’éditeur de code', () => {
  registerEnhancedCompletions([])
  const ask = (line: string): string[] =>
    (providers[0] as Provider)
      .provideCompletionItems(
        { getLineContent: () => line },
        { lineNumber: 1, column: line.length + 1 }
      )
      .suggestions.map((s) => (s.filterText || '') + ' ' + s.insertText)

  it('/ico propose les icônes, en SVG ; un autre début, jamais', () => {
    const icons = ask('<p> /ico-serv')
    const server = icons.find((s) => s.startsWith('/ico-serveur '))!
    expect(server).toContain(
      '<svg class="ico" viewBox="0 0 24 24" role="img" aria-label="Serveur">'
    )
    expect(server).not.toContain('$')
    expect(ask('<p> /ta').some((s) => s.startsWith('/ico-'))).toBe(false)
  })
})
