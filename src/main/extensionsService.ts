import fs from 'fs'
import os from 'os'
import path from 'path'
import zlib from 'zlib'
import {
  convertVscodeThemeToMonaco,
  parseVscodeSnippetsJson,
  sanitizeExtensionId,
  type CustomCommandDef,
  type CustomExtensionKind,
  type InstalledExtension,
  type LocalVscodeExtensionInfo,
  type MonacoThemePayload,
  type VscodeSnippetEntry
} from '../shared/vscodeExtensions'

const META_FILE = '.note-app-ext.json'

interface ExtensionMeta {
  id: string
  enabled: boolean
  source: 'vsix' | 'vscode-local' | 'custom'
  customKind?: CustomExtensionKind
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

function copyDirRecursive(src: string, dest: string): void {
  ensureDir(dest)
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const s = path.join(src, entry.name)
    const d = path.join(dest, entry.name)
    if (entry.isDirectory()) copyDirRecursive(s, d)
    else if (entry.isFile()) fs.copyFileSync(s, d)
  }
}

/**
 * Extracteur ZIP/VSIX autonome (PKZIP central directory + inflateRawSync) avec garde anti-traversée.
 */
export function extractVsixArchive(vsixBuffer: Buffer, targetDir: string): void {
  let eocdOffset = -1
  for (let i = vsixBuffer.length - 22; i >= Math.max(0, vsixBuffer.length - 65557); i -= 1) {
    if (vsixBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Archive .vsix invalide (en-tête ZIP introuvable).')
  }

  const totalEntries = vsixBuffer.readUInt16LE(eocdOffset + 10)
  const cdOffset = vsixBuffer.readUInt32LE(eocdOffset + 16)
  const resolvedRoot = path.resolve(targetDir)
  ensureDir(resolvedRoot)

  let ptr = cdOffset
  for (let i = 0; i < totalEntries; i += 1) {
    if (ptr + 46 > vsixBuffer.length || vsixBuffer.readUInt32LE(ptr) !== 0x02014b50) break
    const method = vsixBuffer.readUInt16LE(ptr + 10)
    const compressedSize = vsixBuffer.readUInt32LE(ptr + 20)
    const nameLen = vsixBuffer.readUInt16LE(ptr + 28)
    const extraLen = vsixBuffer.readUInt16LE(ptr + 30)
    const commentLen = vsixBuffer.readUInt16LE(ptr + 32)
    const localHeaderOffset = vsixBuffer.readUInt32LE(ptr + 42)
    const rawName = vsixBuffer.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf-8')
    ptr += 46 + nameLen + extraLen + commentLen

    // Dans un .vsix, les fichiers de l'extension sont sous "extension/"
    const cleanRel = rawName.replace(/^extension\//i, '').replace(/\\/g, '/')
    if (!cleanRel || cleanRel.endsWith('/')) continue
    const destPath = path.resolve(resolvedRoot, cleanRel)
    if (!destPath.startsWith(resolvedRoot + path.sep)) continue

    if (
      localHeaderOffset + 30 > vsixBuffer.length ||
      vsixBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      continue
    }
    const lhNameLen = vsixBuffer.readUInt16LE(localHeaderOffset + 26)
    const lhExtraLen = vsixBuffer.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen
    const compressed = vsixBuffer.subarray(dataStart, dataStart + compressedSize)

    let content: Buffer
    if (method === 0) content = compressed
    else if (method === 8) content = zlib.inflateRawSync(compressed)
    else continue

    ensureDir(path.dirname(destPath))
    fs.writeFileSync(destPath, content)
  }
}

export function loadExtensionFromDir(extDir: string): InstalledExtension | null {
  const pkgPath = path.join(extDir, 'package.json')
  if (!fs.existsSync(pkgPath)) return null
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>
    const metaPath = path.join(extDir, META_FILE)
    let meta: ExtensionMeta = {
      id: sanitizeExtensionId(
        `${String(pkg.publisher || 'local')}.${String(pkg.name || path.basename(extDir))}`
      ),
      enabled: true,
      source: 'vscode-local'
    }
    if (fs.existsSync(metaPath)) {
      try {
        meta = { ...meta, ...(JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as ExtensionMeta) }
      } catch {
        // ignore corrupt meta
      }
    }

    const contributes = (pkg.contributes || {}) as Record<string, unknown>
    const snippets: VscodeSnippetEntry[] = []
    const themes: MonacoThemePayload[] = []
    const commands: CustomCommandDef[] = []
    const warnings: string[] = []

    // Snippets VS Code
    if (Array.isArray(contributes.snippets)) {
      for (const sDef of contributes.snippets) {
        if (!sDef || typeof sDef !== 'object') continue
        const sObj = sDef as Record<string, unknown>
        const rel = typeof sObj.path === 'string' ? sObj.path : ''
        const lang = typeof sObj.language === 'string' ? sObj.language : undefined
        if (!rel) continue
        const full = path.resolve(extDir, rel)
        if (full.startsWith(path.resolve(extDir)) && fs.existsSync(full)) {
          snippets.push(...parseVscodeSnippetsJson(fs.readFileSync(full, 'utf-8'), lang))
        }
      }
    }

    // Thèmes VS Code -> Monaco
    if (Array.isArray(contributes.themes)) {
      contributes.themes.forEach((tDef, idx) => {
        if (!tDef || typeof tDef !== 'object') return
        const tObj = tDef as Record<string, unknown>
        const rel = typeof tObj.path === 'string' ? tObj.path : ''
        const label = typeof tObj.label === 'string' ? tObj.label : `Theme ${idx + 1}`
        const uiTheme = typeof tObj.uiTheme === 'string' ? tObj.uiTheme : undefined
        if (!rel) return
        const full = path.resolve(extDir, rel)
        if (full.startsWith(path.resolve(extDir)) && fs.existsSync(full)) {
          const converted = convertVscodeThemeToMonaco(
            `${meta.id}-theme-${idx}`,
            label,
            fs.readFileSync(full, 'utf-8'),
            uiTheme
          )
          if (converted) themes.push(converted)
        }
      })
    }

    // Commandes personnalisées créées dans note-app
    const customCmdPath = path.join(extDir, 'note-app-commands.json')
    if (fs.existsSync(customCmdPath)) {
      try {
        const parsedCmds = JSON.parse(fs.readFileSync(customCmdPath, 'utf-8')) as CustomCommandDef[]
        if (Array.isArray(parsedCmds)) {
          for (const c of parsedCmds) {
            if (c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.script === 'string') {
              commands.push(c)
            }
          }
        }
      } catch {
        // ignore invalid custom commands
      }
    }

    if (typeof pkg.main === 'string' && pkg.main.trim() && meta.source !== 'custom') {
      warnings.push(
        'Le code JS hôte VS Code (API vscode.*) n’est pas exécuté ; seules les contributions déclaratives (snippets, thèmes) sont actives.'
      )
    }

    return {
      id: meta.id,
      name: String(pkg.name || path.basename(extDir)),
      displayName: String(pkg.displayName || pkg.name || path.basename(extDir)),
      publisher: String(pkg.publisher || 'local'),
      version: String(pkg.version || '1.0.0'),
      description: String(pkg.description || ''),
      enabled: meta.enabled,
      source: meta.source,
      customKind: meta.customKind,
      snippets,
      themes,
      commands,
      warnings
    }
  } catch {
    return null
  }
}

export function listInstalledExtensions(extensionsRoot: string): InstalledExtension[] {
  if (!fs.existsSync(extensionsRoot)) return []
  const results: InstalledExtension[] = []
  for (const entry of fs.readdirSync(extensionsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const ext = loadExtensionFromDir(path.join(extensionsRoot, entry.name))
    if (ext) results.push(ext)
  }
  return results.sort((a, b) => a.displayName.localeCompare(b.displayName))
}

export function importVsixFile(vsixPath: string, extensionsRoot: string): InstalledExtension {
  const buf = fs.readFileSync(vsixPath)
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'note-app-vsix-'))
  try {
    extractVsixArchive(buf, tempDir)
    return importExtensionFolder(tempDir, extensionsRoot, 'vsix')
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

export function importExtensionFolder(
  sourceFolder: string,
  extensionsRoot: string,
  source: 'vsix' | 'vscode-local' = 'vscode-local'
): InstalledExtension {
  const pkgPath = path.join(sourceFolder, 'package.json')
  if (!fs.existsSync(pkgPath)) {
    throw new Error('Dossier invalide : package.json VS Code introuvable.')
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>
  const id = sanitizeExtensionId(
    `${String(pkg.publisher || 'local')}.${String(pkg.name || path.basename(sourceFolder))}`
  )
  const destDir = path.join(extensionsRoot, id)
  if (fs.existsSync(destDir)) fs.rmSync(destDir, { recursive: true, force: true })
  copyDirRecursive(sourceFolder, destDir)

  const meta: ExtensionMeta = { id, enabled: true, source }
  fs.writeFileSync(path.join(destDir, META_FILE), JSON.stringify(meta, null, 2), 'utf-8')
  const loaded = loadExtensionFromDir(destDir)
  if (!loaded) throw new Error('Impossible de charger l’extension importée.')
  return loaded
}

export function scanLocalVscodeExtensions(): LocalVscodeExtensionInfo[] {
  const vscodeExtDir = path.join(os.homedir(), '.vscode', 'extensions')
  if (!fs.existsSync(vscodeExtDir)) return []
  const items: LocalVscodeExtensionInfo[] = []
  for (const entry of fs.readdirSync(vscodeExtDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const folderPath = path.join(vscodeExtDir, entry.name)
    const pkgPath = path.join(folderPath, 'package.json')
    if (!fs.existsSync(pkgPath)) continue
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>
      const contributes = (pkg.contributes || {}) as Record<string, unknown>
      const id = sanitizeExtensionId(
        `${String(pkg.publisher || 'local')}.${String(pkg.name || entry.name)}`
      )
      const isCopilotOrAuth =
        /copilot|tabnine|codeium|cody/i.test(id) ||
        Boolean(pkg.main && !contributes.snippets && !contributes.themes)
      items.push({
        folderName: entry.name,
        folderPath,
        id,
        displayName: String(pkg.displayName || pkg.name || entry.name),
        publisher: String(pkg.publisher || 'vscode'),
        version: String(pkg.version || ''),
        description: String(pkg.description || ''),
        hasSnippets: Array.isArray(contributes.snippets) && contributes.snippets.length > 0,
        hasThemes: Array.isArray(contributes.themes) && contributes.themes.length > 0,
        hasLanguages: Array.isArray(contributes.languages) && contributes.languages.length > 0,
        isBinaryOrAuthLocked: isCopilotOrAuth
      })
    } catch {
      // ignore unreadable extension package.json
    }
  }
  return items.sort((a, b) => a.displayName.localeCompare(b.displayName))
}

export function toggleInstalledExtension(
  id: string,
  enabled: boolean,
  extensionsRoot: string
): boolean {
  const extDir = path.join(extensionsRoot, sanitizeExtensionId(id))
  const metaPath = path.join(extDir, META_FILE)
  if (!fs.existsSync(extDir)) return false
  let meta: ExtensionMeta = { id: sanitizeExtensionId(id), enabled, source: 'custom' }
  if (fs.existsSync(metaPath)) {
    try {
      meta = { ...(JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as ExtensionMeta), enabled }
    } catch {
      // fallback
    }
  }
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8')
  return true
}

export function deleteInstalledExtension(id: string, extensionsRoot: string): boolean {
  const extDir = path.join(extensionsRoot, sanitizeExtensionId(id))
  if (!fs.existsSync(extDir)) return false
  fs.rmSync(extDir, { recursive: true, force: true })
  return true
}

export interface CreateCustomExtensionInput {
  name: string
  description: string
  kind: CustomExtensionKind
  payload: string
}

export function createCustomExtension(
  input: CreateCustomExtensionInput,
  extensionsRoot: string
): InstalledExtension {
  const id = sanitizeExtensionId(`custom.${input.name}`)
  const extDir = path.join(extensionsRoot, id)
  ensureDir(extDir)

  const contributes: Record<string, unknown> = {}
  if (input.kind === 'snippets') {
    fs.writeFileSync(path.join(extDir, 'snippets.code-snippets'), input.payload, 'utf-8')
    contributes.snippets = [{ language: 'html', path: './snippets.code-snippets' }]
  } else if (input.kind === 'theme') {
    fs.writeFileSync(path.join(extDir, 'theme.json'), input.payload, 'utf-8')
    contributes.themes = [{ label: input.name, uiTheme: 'vs-dark', path: './theme.json' }]
  } else {
    const cmds: CustomCommandDef[] = [
      {
        id: `${id}.run`,
        title: input.name,
        script: input.payload
      }
    ]
    fs.writeFileSync(path.join(extDir, 'note-app-commands.json'), JSON.stringify(cmds, null, 2), 'utf-8')
  }

  const pkg = {
    name: id,
    displayName: input.name,
    publisher: 'custom',
    version: '1.0.0',
    description: input.description || 'Extension personnalisée',
    contributes
  }
  fs.writeFileSync(path.join(extDir, 'package.json'), JSON.stringify(pkg, null, 2), 'utf-8')

  const meta: ExtensionMeta = {
    id,
    enabled: true,
    source: 'custom',
    customKind: input.kind
  }
  fs.writeFileSync(path.join(extDir, META_FILE), JSON.stringify(meta, null, 2), 'utf-8')

  const loaded = loadExtensionFromDir(extDir)
  if (!loaded) throw new Error('Échec de la création de l’extension.')
  return loaded
}
