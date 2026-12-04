import fs from 'fs'
import os from 'os'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { computeLocalInlineCompletion } from '../main/aiInlineService'
import {
  createCustomExtension,
  deleteInstalledExtension,
  listInstalledExtensions,
  toggleInstalledExtension
} from '../main/extensionsService'
import {
  convertVscodeThemeToMonaco,
  parseVscodeSnippetsJson,
  stripJsonComments
} from './vscodeExtensions'

describe('vscodeExtensions & inline AI', () => {
  it('parse les snippets VS Code avec commentaires JSONC et préfixes multiples', () => {
    const raw = `{
      // Commentaire VS Code
      "Encadré": {
        "prefix": ["box", "callout"],
        "body": ["<div class=\\"callout\\">", "  $1", "</div>"],
        "description": "Boîte d'info"
      }
    }`
    expect(stripJsonComments(raw)).not.toContain('// Commentaire')
    const parsed = parseVscodeSnippetsJson(raw, 'html')
    expect(parsed.length).toBe(2)
    expect(parsed[0].prefix).toBe('box')
    expect(parsed[1].prefix).toBe('callout')
    expect(parsed[0].body).toContain('<div class="callout">')
  })

  it('convertit un thème VS Code JSONC en thème Monaco valide', () => {
    const raw = `{
      "type": "dark",
      "colors": { "editor.background": "#101218" },
      "tokenColors": [
        { "scope": "comment, punctuation.definition.comment", "settings": { "foreground": "#6b7280", "fontStyle": "italic" } }
      ]
    }`
    const theme = convertVscodeThemeToMonaco('my.theme', 'Mon Thème', raw)
    expect(theme).not.toBeNull()
    expect(theme!.base).toBe('vs-dark')
    expect(theme!.colors['editor.background']).toBe('#101218')
    expect(theme!.rules.length).toBe(2)
    expect(theme!.rules[0].foreground).toBe('6b7280')
  })

  it('génère des suggestions inline locales hors-ligne (HTML & LaTeX)', () => {
    expect(
      computeLocalInlineCompletion({ prefix: '<div class="card">', suffix: '', language: 'html' })
    ).toBe('</div>')
    expect(
      computeLocalInlineCompletion({ prefix: '\\frac{', suffix: '', language: 'markdown' })
    ).toBe('a}{b}')
  })

  it('crée, active/désactive, liste et supprime une extension personnalisée', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'note-app-ext-test-'))
    try {
      const created = createCustomExtension(
        {
          name: 'Test Snip',
          description: 'Test',
          kind: 'snippets',
          payload: '{"Hello":{"prefix":"hi","body":"Bonjour"}}'
        },
        tmpRoot
      )
      expect(created.enabled).toBe(true)
      expect(created.snippets.length).toBe(1)

      expect(toggleInstalledExtension(created.id, false, tmpRoot)).toBe(true)
      const list1 = listInstalledExtensions(tmpRoot)
      expect(list1.length).toBe(1)
      expect(list1[0].enabled).toBe(false)

      expect(deleteInstalledExtension(created.id, tmpRoot)).toBe(true)
      expect(listInstalledExtensions(tmpRoot).length).toBe(0)
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })
})
