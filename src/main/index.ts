/*! NOTE-APP — © 2026 4URE1 — https://github.com/4ure1 — Licence MIT. */
import {
  app,
  shell,
  BrowserWindow,
  ipcMain as electronIpcMain,
  session,
  dialog,
  net,
  Menu
} from 'electron'
import path, { join } from 'path'
import { pathToFileURL } from 'url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import fs from 'fs'
import os from 'os'
import { spawn, ChildProcess, execSync } from 'child_process'
import {
  searchWeb,
  searchYouTube,
  getOllamaStatus,
  callOllamaChat,
  callOllamaInlineCompletion
} from './aiTools'
import { generateInlineCompletion } from './aiInlineService'
import { copilotLsp } from './copilotLspService'
import {
  createCustomExtension,
  deleteInstalledExtension,
  importExtensionFolder,
  importVsixFile,
  listInstalledExtensions,
  scanLocalVscodeExtensions,
  toggleInstalledExtension,
  type CreateCustomExtensionInput
} from './extensionsService'
import {
  DEFAULT_INLINE_AI_CONFIG,
  type InlineAiConfig,
  type InlineCompletionRequest
} from '../shared/vscodeExtensions'
import { saveSnapshot, ensureSnapshot, getHistory, getVersionContent } from './versionHistory'
import { prepareRenameOrMove, applyRenameOrMove, undoRenameOrMove } from './linkRefactorService'
import { RenameOperationPlan } from '../shared/linkUpdater'
import { expandTemplate, NoteTemplate, TemplateContext } from '../shared/sessionDetector'
import { PdfAnnotation } from '../shared/pdfAnnotations'
import { APP_NAME, AUTHOR, AUTHOR_GITHUB, COPYRIGHT } from '../shared/credits'
import { buildNewHtmlNote } from '../shared/newNoteTemplate'
import { PHONE_MARKER } from '../shared/standaloneHtml'
import { embedLocalAssets } from './embedAssets'
import { readShapes, writeShapes } from './shapesStore'
import { runVaultSwitch, type VaultSwitchResult } from './vaultSwitch'
import { matchShortcut, sanitizeRemoteCombos, type RemoteCombo } from '../shared/shortcuts'
import { isPdfUrl } from '../shared/pdfLink'
import {
  isAllowedExternalUrl,
  isAppUrl,
  isAllowedSubframeUrl,
  isAllowedWebviewSrc,
  isOAuthPopupUrl,
  isYouTubeUrl,
  isOpenAiFileUrl
} from './navigationGuard'
import { exportToHtml, exportToPdf, exportToDocx, ExportNoteParams } from './exportNote'
import { runAgentLoop, checkOllamaModelAvailable } from './agent/ollamaAgent'
import { undoManagerFor } from './agent/undoManager'
import { AgentRunParams } from './agent/types'
import {
  NOTES_DIR_ENV,
  APP_SETUP_FILE_NAME,
  readAppSetup,
  writeAppSetup,
  validateNotesFolder,
  loadVaultState,
  resolveVaultNotesDir,
  type AppSetup,
  type VaultState
} from './notesDir'
import {
  addVault,
  removeVault,
  renameVault,
  findVaultById,
  sameVaultPath,
  sanitizeVaultFolderName,
  type Vault
} from '../shared/vaults'
import { randomUUID } from 'crypto'
import {
  assertSafeNotePath,
  assertSafeFileName,
  sanitizeDownloadName,
  PathAccessError,
  SafePathOptions
} from './agent/security'
import { BlockedUrlError, safeFetch } from './safeFetch'
import { writeFileAtomic, copyFileAtomic, cleanupTempFiles } from './atomicWrite'
import { readConfig, mergeConfig } from './configStore'
import { noteFingerprints, externalChangeMessage } from './noteFingerprints'
import { NOTES_THEME_FILE, NOTES_THEME_HEADER, stripNotesThemeLink } from '../shared/notesTheme'
import { mergeDefaultSnippets, replaceRetiredDefaults } from '../shared/snippetsMerge'
// Thème des notes, source unique : le même fichier que celui injecté dans l'aperçu
import bundledThemeCss from '../renderer/src/assets/theme.css?raw'

// Réglages de l'app hors du dossier de notes (userData) : dossier choisi au premier lancement, visite vue
const APP_SETUP_FILE = join(app.getPath('userData'), APP_SETUP_FILE_NAME)
// Dossier de notes : NOTE_APP_NOTES_DIR si défini (ex. ./test-vault via `npm run dev:safe`), sinon le dossier
// choisi au premier lancement, sinon ~/Notes. Ne change que par switchNotesDir (changement de coffre).
const NOTES_DIR_FROM_ENV = !!process.env[NOTES_DIR_ENV]?.trim()
// Coffres : liste et coffre actif dans app-setup.json (l'ancien notesDir y est repris au premier passage)
function loadVaults(persist: boolean): VaultState {
  const setup = readAppSetup(APP_SETUP_FILE)
  const state = loadVaultState(setup, os.homedir(), () => randomUUID())
  if (persist && state.changed && !NOTES_DIR_FROM_ENV) {
    try {
      saveVaults(setup, state.vaults, state.active.id)
    } catch (err) {
      console.error('[Vaults] enregistrement de la liste impossible :', err)
    }
  }
  return state
}
function saveVaults(setup: AppSetup, vaults: Vault[], activeVaultId: string | undefined): void {
  const next: AppSetup = { ...setup, vaults }
  delete next.notesDir
  if (activeVaultId) next.activeVaultId = activeVaultId
  else delete next.activeVaultId
  writeAppSetup(APP_SETUP_FILE, next)
}
const STARTUP_VAULT = NOTES_DIR_FROM_ENV ? null : loadVaults(true).active
const STARTUP_RESOLUTION = resolveVaultNotesDir(
  process.env[NOTES_DIR_ENV],
  os.homedir(),
  process.cwd(),
  STARTUP_VAULT ?? undefined,
  (p) => {
    try {
      return fs.statSync(p).isDirectory()
    } catch {
      return false
    }
  }
)
let NOTES_DIR = STARTUP_RESOLUTION.notesDir
let TRASH_DIR: string
let CONFIG_FILE: string
let SNIPPETS_DIR: string
let SNIPPETS_FILE: string
let TEMPLATES_DIR: string
// Seul endroit où le dossier de notes change : tout ce qui en dérive change avec lui. Une opération qui attend
// (await) doit garder le NOTES_DIR de son début dans une constante.
function setNotesDir(dir: string): void {
  NOTES_DIR = dir
  TRASH_DIR = join(dir, '.trash')
  CONFIG_FILE = join(dir, '.config.json')
  SNIPPETS_DIR = join(dir, '.snippets')
  SNIPPETS_FILE = join(SNIPPETS_DIR, 'snippets.json')
  TEMPLATES_DIR = join(dir, '.templates')
}
setNotesDir(NOTES_DIR)
// Coffre actif introuvable : l'app tourne sur ~/Notes et l'interface affiche l'écran de choix
let activeVaultMissing = STARTUP_RESOLUTION.missing
const DEFAULT_NOTES_DIR = join(os.homedir(), 'Notes')
if (activeVaultMissing) console.warn(`[Vaults] coffre actif introuvable : ${STARTUP_VAULT?.path}`)
console.log(`[Notes] dossier actif : ${NOTES_DIR}`)
let currentActiveFolderRel = ''
let globalMainWindow: BrowserWindow | null = null

// Pendant un changement de coffre, toute demande de l'interface est refusée : celles de l'ancienne page
// ne doivent jamais s'appliquer au nouveau coffre
let vaultSwitching = false
const ipcMain: Pick<Electron.IpcMain, 'handle'> = {
  handle: (channel, listener) =>
    electronIpcMain.handle(channel, (event, ...args) => {
      if (vaultSwitching) throw new Error('Changement de coffre en cours.')
      return listener(event, ...args)
    })
}

// Fermeture : le renderer signale une saisie non encore enregistrée et répond à 'before-close'
interface CloseFlushResult {
  success: boolean
  error?: string
}
const CLOSE_FLUSH_TIMEOUT_MS = 3000
let rendererHasUnsavedChanges = false
let resolveCloseFlush: ((result: CloseFlushResult) => void) | null = null

// Demande au renderer d'écrire sa sauvegarde en attente ; échec si pas de réponse à temps
function askRendererToFlush(win: BrowserWindow): Promise<CloseFlushResult> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolveCloseFlush = null
      resolve({ success: false, error: "La fenêtre n'a pas répondu à temps." })
    }, CLOSE_FLUSH_TIMEOUT_MS)
    resolveCloseFlush = (result) => {
      clearTimeout(timer)
      resolveCloseFlush = null
      resolve(result)
    }
    win.webContents.send('before-close')
  })
}

// Saisie en attente écrite avant de fermer ou de changer de coffre
async function flushOpenNote(win: BrowserWindow): Promise<CloseFlushResult> {
  if (win.webContents.isCrashed()) return { success: true }
  const result = await askRendererToFlush(win)
  // Fenêtre bloquée mais rien à écrire : inutile de demander
  return !result.success && !rendererHasUnsavedChanges ? { success: true } : result
}

// Chemin absolu d'un élément du dossier de notes reçu du renderer (refuse toute sortie du dossier)
function notePath(relativePath: string, options?: SafePathOptions): string {
  return assertSafeNotePath(NOTES_DIR, relativePath, options)
}

// Dossier cible d'un import ou d'un téléchargement : dossier demandé, sinon dossier actif, sinon racine
function activeTargetDir(targetFolderRel?: string): string {
  const rel = targetFolderRel || currentActiveFolderRel
  const dir = rel ? notePath(rel, { allowRoot: true }) : NOTES_DIR
  ensureDir(dir)
  return dir
}

// Seules les URL web peuvent être téléchargées ou ouvertes à l'extérieur (pas de file:, javascript:...)
function assertWebUrl(url: string): void {
  let protocol = ''
  try {
    protocol = new URL(url).protocol
  } catch {
    protocol = ''
  }
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new PathAccessError(`seules les adresses http(s) sont autorisées ("${url}").`)
  }
}

// --- Gardes de sécurité posées sur TOUS les webContents (fenêtre de l'app, webviews, popups, fenêtres
// de connexion), y compris ceux créés plus tard ---

// webContents de l'app elle-même : seuls à voir leur navigation et celle de leurs iframes restreintes
const appWebContents = new WeakSet<Electron.WebContents>()
const WEBVIEW_PARTITION = 'persist:claude'

function appEntryUrl(): string {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) return process.env['ELECTRON_RENDERER_URL']
  return pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

function logSecurityRefusal(what: string, url: string): void {
  console.warn(`[Sécurité] ${what} refusé : ${String(url).slice(0, 300)}`)
}

// Confie au système (navigateur, client mail) une URL http(s) ou mailto ; jamais file:, ms-msdt:…
function openExternalSafe(url: string, origin: string): boolean {
  if (!isAllowedExternalUrl(url)) {
    logSecurityRefusal(`${origin} : ouverture externe`, url)
    return false
  }
  shell.openExternal(url).catch((err) => console.error('[Sécurité] openExternal :', err))
  return true
}

app.on('web-contents-created', (_event, contents) => {
  // Nouvelles fenêtres refusées par défaut, http(s) et mailto envoyés au système. Les webviews IA
  // remplacent ce gestionnaire par le leur (connexion OAuth, PDF) dans did-attach-webview.
  contents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url, 'Nouvelle fenêtre')
    return { action: 'deny' }
  })

  // La fenêtre de l'app ne quitte jamais l'app (les webviews et popups naviguent librement)
  contents.on('will-navigate', (event, url) => {
    if (!appWebContents.has(contents) || isAppUrl(url, appEntryUrl())) return
    event.preventDefault()
    logSecurityRefusal("Navigation de la fenêtre de l'app", url)
    openExternalSafe(url, "Navigation de la fenêtre de l'app")
  })

  // Iframes de la fenêtre de l'app (aperçus de notes) : aucune navigation hors de leur srcdoc
  contents.on('will-frame-navigate', (details) => {
    if (!appWebContents.has(contents) || details.isMainFrame) return
    if (isAllowedSubframeUrl(details.url)) return
    details.preventDefault()
    logSecurityRefusal("Navigation d'un aperçu de note", details.url)
  })

  // <webview> : jamais de preload, de Node ni de sécurité web désactivée, quel que soit le créateur
  contents.on('will-attach-webview', (_e, webPreferences, params) => {
    delete webPreferences.preload
    webPreferences.nodeIntegration = false
    webPreferences.nodeIntegrationInSubFrames = false
    webPreferences.contextIsolation = true
    webPreferences.sandbox = true
    webPreferences.webSecurity = true
    webPreferences.allowRunningInsecureContent = false
    for (const attr of [
      'preload',
      'nodeintegration',
      'nodeintegrationinsubframes',
      'disablewebsecurity',
      'webpreferences'
    ]) {
      delete params[attr]
    }
    params.partition = WEBVIEW_PARTITION
    if (!isAllowedWebviewSrc(params.src)) {
      logSecurityRefusal('Adresse de départ de webview', params.src)
      params.src = 'about:blank'
    }
  })
})

// Extensions qu'open-in-browser peut confier au système (shell.openPath exécuterait un .exe ou un .bat)
const OPENABLE_EXTENSIONS = new Set(['.html', '.htm', '.md', '.pdf', '.txt'])

const chromeVersion = process.versions.chrome || '134.0.6998.35'
const CHROME_UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`
const FIREFOX_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:135.0) Gecko/20100101 Firefox/135.0'

// Éliminer les détections d'automatisation Chromium et autoriser les cookies cross-site pour Google/YouTube
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled')
app.commandLine.appendSwitch(
  'disable-features',
  'BlockThirdPartyCookies,PartitionedCookies,AutomationControlled'
)

function getExternalBrowserPath(): string | null {
  const candidatePaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    `${os.homedir()}\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe`,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'
  ]
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) return p
  }
  return null
}

let activeExternalBrowserProc: ChildProcess | null = null

interface ParsedCookieItem {
  name: string
  value: string
  domain?: string
  path?: string
  secure?: boolean
  httpOnly?: boolean
  sameSite?: 'unspecified' | 'no_restriction' | 'lax' | 'strict'
  expirationDate?: number
}

async function setCookieSafely(
  sessionObj: Electron.Session,
  cookie: ParsedCookieItem,
  fallbackDomain: string
): Promise<boolean> {
  const isHostOnlyPrefix = cookie.name.startsWith('__Host-')
  const isSecurePrefix = cookie.name.startsWith('__Secure-')
  const isSecure = isHostOnlyPrefix || isSecurePrefix || cookie.secure === true

  const rawDomain = cookie.domain || fallbackDomain
  const cleanDomain = rawDomain.startsWith('.') ? rawDomain.slice(1) : rawDomain
  const protocol = isSecure ? 'https://' : 'http://'
  const cookiePath = isHostOnlyPrefix
    ? '/'
    : cookie.path && cookie.path.startsWith('/')
      ? cookie.path
      : '/'

  // URL canonique basée sur le domaine exact du cookie (ne jamais préfixer arbitrairement par www.)
  const primaryUrl = `${protocol}${cleanDomain}${cookiePath}`

  // RÈGLE CHROMIUM STRICTE : SameSite=None ('no_restriction') requiert Secure=true !
  // Si secure est false (ex: SID, HSID, SSID), sameSite DOIT être 'unspecified' sinon Chromium rejette le cookie !
  let sameSite: 'unspecified' | 'no_restriction' | 'lax' | 'strict' = 'unspecified'
  if (cookie.sameSite === 'strict') sameSite = 'strict'
  else if (cookie.sameSite === 'lax') sameSite = 'lax'
  else if (cookie.sameSite === 'no_restriction') {
    sameSite = isSecure ? 'no_restriction' : 'unspecified'
  }

  const details: Electron.CookiesSetDetails = {
    url: primaryUrl,
    name: cookie.name,
    value: cookie.value,
    path: cookiePath,
    secure: isSecure,
    httpOnly: !!cookie.httpOnly,
    sameSite
  }
  if (cookie.expirationDate && cookie.expirationDate > 0) {
    details.expirationDate = Math.floor(cookie.expirationDate)
  }

  // 1ère tentative : avec le domain exact (STRICTEMENT INTERDIT pour __Host-)
  if (!isHostOnlyPrefix && cookie.domain) {
    const d = cookie.domain.startsWith('.') ? cookie.domain : `.${cookie.domain}`
    try {
      await sessionObj.cookies.set({ ...details, domain: d })
      return true
    } catch (_) {
      console.error('[Main]', _)
    }
  }

  // 2ème tentative : sans paramètre domain (Electron lie le cookie à l'hôte exact de l'URL)
  try {
    await sessionObj.cookies.set(details)
    return true
  } catch (_) {
    console.error('[Main]', _)
  }

  // 3ème tentative : pour les domaines comme youtube.com ou google.com, tester avec www.
  if (cleanDomain === 'youtube.com' || cleanDomain === 'google.com') {
    try {
      await sessionObj.cookies.set({
        ...details,
        url: `${protocol}www.${cleanDomain}${cookiePath}`,
        domain: `.${cleanDomain}`
      })
      return true
    } catch (_) {
      console.error('[Main]', _)
    }
  }

  return false
}

function killProcessOnPort(port: number): void {
  try {
    const out = execSync(`netstat -ano | findstr :${port}`, {
      stdio: ['ignore', 'pipe', 'ignore']
    }).toString()
    const lines = out.split(/\r?\n/)
    for (const line of lines) {
      const parts = line.trim().split(/\s+/)
      const pidStr = parts[parts.length - 1]
      const pid = parseInt(pidStr, 10)
      if (!isNaN(pid) && pid > 0 && pid !== process.pid) {
        try {
          execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' })
        } catch (_) {
          console.error('[Main]', _)
        }
      }
    }
  } catch (_) {
    console.error('[Main]', _)
  }
}

async function syncCookiesToSessions(cookies: any[]): Promise<number> {
  const youtubeSession = session.fromPartition('persist:youtube')
  const claudeSession = session.fromPartition('persist:claude')
  const defaultSession = session.defaultSession

  let syncedCount = 0
  for (const c of cookies) {
    let parsedSameSite: 'unspecified' | 'no_restriction' | 'lax' | 'strict' | undefined = undefined
    if (typeof c.sameSite === 'string') {
      const s = c.sameSite.toLowerCase()
      if (s === 'strict') parsedSameSite = 'strict'
      else if (s === 'lax') parsedSameSite = 'lax'
      else if (s === 'none' || s === 'no_restriction') parsedSameSite = 'no_restriction'
    }

    const item: ParsedCookieItem = {
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path,
      secure: !!c.secure,
      httpOnly: !!c.httpOnly,
      sameSite: parsedSameSite,
      expirationDate: c.expires > 0 ? c.expires : undefined
    }

    const ok1 = await setCookieSafely(youtubeSession, item, 'youtube.com')
    await setCookieSafely(claudeSession, item, 'claude.ai')
    await setCookieSafely(defaultSession, item, 'google.com')
    if (ok1) syncedCount++
  }

  try {
    await youtubeSession.flushStorageData()
    await claudeSession.flushStorageData()
    await defaultSession.flushStorageData()
  } catch (_) {
    console.error('[Main]', _)
  }

  return syncedCount
}

async function syncCookiesFromBrowser(
  service: 'youtube' | 'claude' = 'youtube'
): Promise<{ success: boolean; count: number }> {
  const port = 9338
  try {
    const res = await net.fetch(`http://127.0.0.1:${port}/json/version`)
    if (!res.ok) {
      const ytSession = session.fromPartition('persist:claude')
      const cookies = await ytSession.cookies.get({})
      const hasLogin = cookies.some(
        (c) => (c.domain || '').includes('youtube.com') && c.name === 'LOGIN_INFO'
      )
      return { success: hasLogin, count: cookies.length }
    }
    const info = (await res.json()) as { webSocketDebuggerUrl?: string }
    if (!info.webSocketDebuggerUrl) return { success: false, count: 0 }

    return new Promise((resolve) => {
      const WebSocketCtor = (globalThis as any).WebSocket
      if (!WebSocketCtor) {
        resolve({ success: false, count: 0 })
        return
      }
      const ws = new WebSocketCtor(info.webSocketDebuggerUrl)
      let resolved = false
      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true
          try {
            ws.close()
          } catch (_) {
            console.error('[Main]', _)
          }
          resolve({ success: false, count: 0 })
        }
      }, 5000)

      ws.onopen = () => {
        ws.send(JSON.stringify({ id: 900, method: 'Storage.getCookies' }))
      }
      ws.onmessage = async (evt: any) => {
        if (resolved) return
        try {
          const data = JSON.parse(evt.data.toString())
          if (data.id === 900 && data.result?.cookies) {
            resolved = true
            clearTimeout(timer)
            const count = await syncCookiesToSessions(data.result.cookies)
            try {
              ws.send(JSON.stringify({ id: 9999, method: 'Browser.close' }))
              ws.close()
            } catch (_) {
              console.error('[Main]', _)
            }
            if (globalMainWindow && !globalMainWindow.isDestroyed()) {
              globalMainWindow.webContents.send('google-login-success', service)
            }
            resolve({ success: count > 0, count })
          }
        } catch (_) {
          if (!resolved) {
            resolved = true
            clearTimeout(timer)
            resolve({ success: false, count: 0 })
          }
        }
      }
      ws.onerror = () => {
        if (!resolved) {
          resolved = true
          clearTimeout(timer)
          resolve({ success: false, count: 0 })
        }
      }
    })
  } catch (_) {
    return { success: false, count: 0 }
  }
}

let activeGoogleLoginWindow: BrowserWindow | null = null

async function openGoogleLoginWindow(
  service: 'youtube' | 'claude' | 'default' = 'default',
  customUrl?: string
): Promise<boolean> {
  if (activeGoogleLoginWindow && !activeGoogleLoginWindow.isDestroyed()) {
    activeGoogleLoginWindow.focus()
    return true
  }

  // Utiliser la partition partagée persist:claude pour tous les services Google / IA
  const targetSession = session.fromPartition('persist:claude')

  let initialUrl = customUrl
  if (service === 'youtube' || (customUrl && customUrl.includes('youtube'))) {
    initialUrl =
      'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F&hl=fr'
  } else if (service === 'claude') {
    initialUrl = customUrl || 'https://claude.ai/login'
  } else if (!initialUrl || initialUrl.includes('signin/rejected')) {
    initialUrl = 'https://accounts.google.com'
  }

  console.log(
    `[GoogleLoginWindow] Ouverture de la popup de connexion Google (service=${service}, url=${initialUrl})...`
  )

  const loginWin = new BrowserWindow({
    width: 520,
    height: 700,
    title: 'Connexion Google',
    autoHideMenuBar: true,
    parent: globalMainWindow && !globalMainWindow.isDestroyed() ? globalMainWindow : undefined,
    modal: false,
    show: true,
    webPreferences: {
      session: targetSession,
      preload: join(__dirname, '../preload/googleLogin.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  activeGoogleLoginWindow = loginWin
  // Même UA que les en-têtes réécrits pour accounts.google (onBeforeSendHeaders : Firefox).
  // Avec l'UA Chrome côté page, /v3/signin/identifier se rechargeait en boucle (fenêtre blanche).
  const loginUa = FIREFOX_UA
  loginWin.webContents.setUserAgent(loginUa)
  loginWin.center()
  loginWin.focus()

  // Google demande d'emblée une passkey : la boîte Windows « Choose a passkey » figeait la page.
  // Le preload googleLogin.js les désactive avant les scripts de Google, dans cette fenêtre seulement.

  return new Promise((resolve) => {
    let resolved = false
    let cookieTimer: NodeJS.Timeout | null = null

    const checkSuccessAndClose = async (navUrl: string) => {
      const lower = navUrl.toLowerCase()
      const isYoutubeDone =
        lower.includes('youtube.com') &&
        !lower.includes('accounts.google.com') &&
        !lower.includes('servicelogin')
      const isGoogleDone =
        lower.includes('myaccount.google.com') ||
        (lower.includes('google.com') &&
          !lower.includes('accounts.google.com') &&
          !lower.includes('signin') &&
          !lower.includes('servicelogin'))
      const isClaudeDone =
        service === 'claude' && lower.includes('claude.ai') && !lower.includes('login')
      const isChatGptDone =
        lower.includes('chatgpt.com') && !lower.includes('login') && !lower.includes('auth')

      if (isYoutubeDone || isGoogleDone || isClaudeDone || isChatGptDone) {
        if (!resolved) {
          resolved = true
          if (cookieTimer) {
            clearInterval(cookieTimer)
            cookieTimer = null
          }
          console.log(
            `[GoogleLoginWindow] Connexion Google confirmée pour ${service} (URL: ${navUrl}) !`
          )
          try {
            await targetSession.flushStorageData()
            await session.fromPartition('persist:youtube').flushStorageData()
            await session.defaultSession.flushStorageData()
          } catch (_) {
            console.error('[Main]', _)
          }

          if (globalMainWindow && !globalMainWindow.isDestroyed()) {
            globalMainWindow.webContents.send('google-login-success', service)
          }

          setTimeout(() => {
            if (loginWin && !loginWin.isDestroyed()) {
              loginWin.close()
            }
          }, 600)
          resolve(true)
        }
      }
    }

    // Vérification périodique des cookies (détection ultra rapide dès validation Google)
    cookieTimer = setInterval(async () => {
      if (resolved || loginWin.isDestroyed()) {
        if (cookieTimer) clearInterval(cookieTimer)
        return
      }
      try {
        const cookies = await targetSession.cookies.get({})
        const hasLogin = cookies.some(
          (c) => (c.domain || '').includes('youtube.com') && c.name === 'LOGIN_INFO'
        )
        const hasSid = cookies.some(
          (c) => (c.domain || '').includes('google.com') && c.name === 'SID'
        )
        const currentUrl = loginWin.webContents.getURL() || ''
        const lower = currentUrl.toLowerCase()

        if (
          hasLogin ||
          (hasSid && lower.includes('youtube.com') && !lower.includes('servicelogin'))
        ) {
          if (cookieTimer) clearInterval(cookieTimer)
          checkSuccessAndClose(currentUrl || 'https://www.youtube.com/')
        }
      } catch (_) {
        console.error('[Main]', _)
      }
    }, 1000)

    loginWin.webContents.on('did-navigate', (_e, navUrl) => {
      loginWin.webContents.setUserAgent(loginUa)
      checkSuccessAndClose(navUrl)
    })

    loginWin.webContents.on('did-navigate-in-page', (_e, navUrl) => {
      checkSuccessAndClose(navUrl)
    })

    loginWin.on('closed', () => {
      if (cookieTimer) {
        clearInterval(cookieTimer)
        cookieTimer = null
      }
      activeGoogleLoginWindow = null
      if (!resolved) {
        resolved = true
        targetSession.cookies
          .get({})
          .then((cookies) => {
            const hasSid = cookies.some(
              (c) => (c.domain || '').includes('google.com') && c.name === 'SID'
            )
            const hasLogin = cookies.some(
              (c) => (c.domain || '').includes('youtube.com') && c.name === 'LOGIN_INFO'
            )
            const ok = hasSid || hasLogin
            if (ok && globalMainWindow && !globalMainWindow.isDestroyed()) {
              globalMainWindow.webContents.send('google-login-success', service)
            }
            resolve(ok)
          })
          .catch(() => resolve(false))
      }
    })

    loginWin.loadURL(initialUrl)
  })
}

function setupCookieSynchronization(): void {
  // Tous les services (YouTube, Gemini, Claude, ChatGPT) partagent désormais nativement
  // la partition 'persist:claude'. Ils ont donc le même magasin de cookies sans clonage.
  console.log('[Cookies] Partition partagée persist:claude active pour tous les services.')
}

export async function loginWithExternalBrowser(
  service: 'youtube' | 'claude' | 'default' = 'youtube',
  customUrl?: string,
  targetWebview?: Electron.WebContents
): Promise<boolean> {
  const browserPath = getExternalBrowserPath()
  if (!browserPath) {
    console.error('[ExternalBrowser] Aucun navigateur compatible (Chrome/Edge/Brave) trouvé!')
    return false
  }

  const port = 9338

  // Fermer proprement toute instance précédente résiduelle et libérer le port 9338
  if (activeExternalBrowserProc && !activeExternalBrowserProc.killed) {
    try {
      activeExternalBrowserProc.kill()
    } catch (_) {
      console.error('[Main]', _)
    }
    activeExternalBrowserProc = null
  }
  killProcessOnPort(port)

  const profileDir = join(app.getPath('userData'), 'ExternalAuthProfile')
  if (!fs.existsSync(profileDir)) {
    fs.mkdirSync(profileDir, { recursive: true })
  }

  // Nettoyer les fichiers de verrouillage résiduels (SingletonLock)
  for (const lockName of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
    const lockPath = join(profileDir, lockName)
    if (fs.existsSync(lockPath)) {
      try {
        fs.unlinkSync(lockPath)
      } catch (_) {
        console.error('[Main]', _)
      }
    }
  }

  let loginUrl = customUrl
  if (!loginUrl || loginUrl.includes('signin/rejected')) {
    if (service === 'youtube') {
      loginUrl =
        'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F'
    } else if (service === 'claude') {
      loginUrl = 'https://claude.ai/login'
    } else {
      loginUrl = 'https://accounts.google.com'
    }
  }

  console.log(`[ExternalBrowser] Lancement de ${browserPath} sur le port ${port}...`)
  const proc = spawn(
    browserPath,
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-features=DiceWebSigninIntercept,ChromeWhatsNewUI',
      '--signin-intercept-promo=0',
      '--disable-sync',
      loginUrl
    ],
    {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    }
  )
  proc.unref()
  activeExternalBrowserProc = proc

  return new Promise((resolve) => {
    let checkInterval: NodeJS.Timeout | null = null
    let ws: any = null
    let isFinished = false
    let lastRetrievedCookies: any[] = []

    const cleanup = () => {
      isFinished = true
      if (checkInterval) {
        clearInterval(checkInterval)
        checkInterval = null
      }
      if (ws) {
        try {
          ws.send(JSON.stringify({ id: 9999, method: 'Browser.close' }))
          ws.close()
        } catch (_) {
          console.error('[Main]', _)
        }
        ws = null
      }
      if (activeExternalBrowserProc && !activeExternalBrowserProc.killed) {
        try {
          activeExternalBrowserProc.kill()
        } catch (_) {
          console.error('[Main]', _)
        }
        activeExternalBrowserProc = null
      }
    }

    const finalizeSuccess = async (cookiesToSync: any[]): Promise<void> => {
      if (isFinished) return
      isFinished = true
      console.log(
        `[ExternalBrowser] Connexion confirmée pour ${service} ! Synchronisation de ${cookiesToSync.length} cookies...`
      )

      if (checkInterval) {
        clearInterval(checkInterval)
        checkInterval = null
      }

      const synced = await syncCookiesToSessions(cookiesToSync)
      console.log(
        `[ExternalBrowser] Synchronisation terminée : ${synced}/${cookiesToSync.length} cookies appliqués avec succès.`
      )

      cleanup()

      if (targetWebview && !targetWebview.isDestroyed()) {
        try {
          const cur = (targetWebview.getURL() || '').toLowerCase()
          if (cur.includes('accounts.google.com') || cur === 'about:blank' || !cur) {
            if (service === 'youtube' || cur.includes('youtube')) {
              targetWebview.loadURL('https://www.youtube.com/')
            } else {
              targetWebview.loadURL('https://claude.ai/')
            }
          } else {
            targetWebview.reloadIgnoringCache()
          }
        } catch (_) {
          console.error('[Main]', _)
        }
      }

      if (globalMainWindow && !globalMainWindow.isDestroyed()) {
        globalMainWindow.webContents.send('google-login-success', service)
      }

      resolve(true)
    }

    const connectCDP = async (): Promise<boolean> => {
      try {
        const res = await net.fetch(`http://127.0.0.1:${port}/json/version`)
        if (!res.ok) return false
        const info = (await res.json()) as { webSocketDebuggerUrl?: string }
        if (!info.webSocketDebuggerUrl) return false

        const WebSocketCtor = (globalThis as any).WebSocket
        if (!WebSocketCtor) {
          console.error('[ExternalBrowser] WebSocket non disponible')
          return false
        }

        ws = new WebSocketCtor(info.webSocketDebuggerUrl)

        ws.onopen = () => {
          console.log(
            '[ExternalBrowser] Connecté à Chrome via CDP ! Surveillance des cookies de session...'
          )
          try {
            ws.send(JSON.stringify({ id: 100, method: 'Storage.getCookies' }))
          } catch (_) {
            console.error('[Main]', _)
          }

          checkInterval = setInterval(async () => {
            if (ws && ws.readyState === 1 && !isFinished) {
              try {
                ws.send(JSON.stringify({ id: 100, method: 'Storage.getCookies' }))
              } catch (_) {
                console.error('[Main]', _)
              }
            }
          }, 1000)
        }

        ws.onclose = async () => {
          console.log('[ExternalBrowser] WebSocket déconnecté.')
          if (!isFinished) {
            const hasLoginInfo = lastRetrievedCookies.some(
              (c) => c.domain.includes('youtube.com') && c.name === 'LOGIN_INFO'
            )
            const hasSid = lastRetrievedCookies.some(
              (c) =>
                (c.domain.includes('youtube.com') || c.domain.includes('google.com')) &&
                c.name === 'SID'
            )
            const hasSapisid = lastRetrievedCookies.some(
              (c) =>
                (c.domain.includes('youtube.com') || c.domain.includes('google.com')) &&
                c.name === 'SAPISID'
            )
            const hasGoogleAuth = hasSid && hasSapisid

            let canSucceed = false
            if (service === 'youtube') {
              canSucceed = hasLoginInfo || hasGoogleAuth
            } else if (service === 'claude') {
              canSucceed =
                lastRetrievedCookies.some(
                  (c) =>
                    c.domain.includes('claude.ai') &&
                    (c.name.includes('session') ||
                      c.name.includes('token') ||
                      c.name === 'lastActiveOrg')
                ) || hasGoogleAuth
            } else {
              canSucceed = hasGoogleAuth
            }

            if (canSucceed && lastRetrievedCookies.length > 0) {
              console.log(
                "[ExternalBrowser] Chrome fermé, mais cookies d'authentification valides détectés !"
              )
              await finalizeSuccess(lastRetrievedCookies)
              return
            }

            cleanup()
            resolve(false)
          }
        }

        ws.onerror = (e: any) => {
          console.error('[ExternalBrowser] Erreur WebSocket:', e)
        }

        ws.onmessage = async (evt: any) => {
          if (isFinished) return
          try {
            const data = JSON.parse(evt.data.toString())
            if (data.id === 100 && data.result?.cookies) {
              const cookies: any[] = data.result.cookies
              lastRetrievedCookies = cookies

              const hasLoginInfo = cookies.some(
                (c) => c.domain.includes('youtube.com') && c.name === 'LOGIN_INFO'
              )
              const hasSid = cookies.some(
                (c) =>
                  (c.domain.includes('youtube.com') || c.domain.includes('google.com')) &&
                  c.name === 'SID'
              )
              const hasSapisid = cookies.some(
                (c) =>
                  (c.domain.includes('youtube.com') || c.domain.includes('google.com')) &&
                  c.name === 'SAPISID'
              )
              const hasGoogleAuth = hasSid && hasSapisid

              let hasLoggedIn = false
              if (service === 'youtube') {
                hasLoggedIn = hasLoginInfo
                if (!hasLoginInfo && hasGoogleAuth) {
                  try {
                    const tabsRes = await net.fetch(`http://127.0.0.1:${port}/json`)
                    if (tabsRes.ok) {
                      const tabs = (await tabsRes.json()) as any[]
                      for (const t of tabs) {
                        if (t.type === 'page' && !t.url.includes('youtube.com')) {
                          const pageWs = new WebSocketCtor(t.webSocketDebuggerUrl)
                          pageWs.onopen = () => {
                            pageWs.send(
                              JSON.stringify({
                                id: 1,
                                method: 'Page.navigate',
                                params: { url: 'https://www.youtube.com/' }
                              })
                            )
                            setTimeout(() => {
                              try {
                                pageWs.close()
                              } catch (_) {
                                console.error('[Main]', _)
                              }
                            }, 500)
                          }
                        }
                      }
                    }
                  } catch (_) {
                    console.error('[Main]', _)
                  }
                }
              } else if (service === 'claude') {
                hasLoggedIn =
                  cookies.some(
                    (c) =>
                      c.domain.includes('claude.ai') &&
                      (c.name.includes('session') ||
                        c.name.includes('token') ||
                        c.name === 'lastActiveOrg')
                  ) || hasGoogleAuth
              } else {
                hasLoggedIn = hasGoogleAuth
              }

              if (hasLoggedIn && !isFinished) {
                await finalizeSuccess(cookies)
              }
            }
          } catch (e) {
            console.error('[ExternalBrowser] Erreur parsing cookies:', e)
          }
        }

        return true
      } catch (_) {
        return false
      }
    }

    let attempts = 0
    const retryInterval = setInterval(async () => {
      if (isFinished) {
        clearInterval(retryInterval)
        return
      }

      attempts++
      const ok = await connectCDP()
      if (ok) {
        clearInterval(retryInterval)
        return
      }

      if (attempts >= 300) {
        console.warn("[ExternalBrowser] Délai d'attente dépassé (300s) sans connexion CDP.")
        clearInterval(retryInterval)
        cleanup()
        resolve(false)
      }
    }, 1000)
  })
}

async function applyCookiesToSession(
  targetSession: Electron.Session,
  defaultDomain: string,
  rawInput: string
): Promise<number> {
  const trimmed = rawInput.trim()
  if (!trimmed) return 0

  const parsedItems: ParsedCookieItem[] = []

  // 1. Format JSON (ex: export Cookie-Editor ou EditThisCookie)
  if (
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}'))
  ) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        for (const c of parsed) {
          if (!c.name || c.value === undefined) continue
          let parsedSameSite: 'unspecified' | 'no_restriction' | 'lax' | 'strict' | undefined =
            undefined
          if (typeof c.sameSite === 'string') {
            const s = c.sameSite.toLowerCase()
            if (s === 'strict') parsedSameSite = 'strict'
            else if (s === 'lax') parsedSameSite = 'lax'
            else if (s === 'no_restriction' || s === 'none') parsedSameSite = 'no_restriction'
          }
          parsedItems.push({
            name: String(c.name).trim(),
            value: String(c.value).trim(),
            domain: c.domain || defaultDomain,
            path: c.path || '/',
            secure: !!c.secure,
            httpOnly: !!c.httpOnly,
            sameSite: parsedSameSite,
            expirationDate: c.expirationDate || c.expires
          })
        }
      } else if (typeof parsed === 'object' && parsed !== null) {
        for (const [key, val] of Object.entries(parsed)) {
          if (key && typeof val === 'string') {
            parsedItems.push({
              name: key.trim(),
              value: val.trim(),
              domain: defaultDomain,
              path: '/',
              secure: true
            })
          }
        }
      }
    } catch (e) {
      console.warn('[applyCookiesToSession] Échec du parse JSON:', e)
    }
  }

  // 2. Format Netscape / curl cookie file (tab-separated)
  if (parsedItems.length === 0 && trimmed.includes('\t')) {
    const lines = trimmed.split(/\r?\n/)
    for (const line of lines) {
      const cleanLine = line.trim()
      if (!cleanLine || (cleanLine.startsWith('#') && !cleanLine.startsWith('#HttpOnly_'))) continue
      const parts = cleanLine.split('\t')
      if (parts.length >= 7) {
        const domain = parts[0].replace(/^#HttpOnly_/, '')
        const path = parts[2] || '/'
        const secure = parts[3].toUpperCase() === 'TRUE'
        const exp = parseInt(parts[4], 10)
        const name = parts[5].trim()
        const value = parts[6].trim()
        if (name) {
          parsedItems.push({
            name,
            value,
            domain,
            path,
            secure,
            httpOnly: cleanLine.startsWith('#HttpOnly_'),
            expirationDate: isNaN(exp) ? undefined : exp
          })
        }
      }
    }
  }

  // 3. Format header standard (clé=valeur; clé2=valeur2) ou séparé par sauts de ligne
  if (parsedItems.length === 0) {
    const entries = trimmed.split(/[;\n]/)
    for (const entry of entries) {
      const clean = entry.trim()
      const idx = clean.indexOf('=')
      if (idx > 0) {
        const name = clean.slice(0, idx).trim()
        const value = clean.slice(idx + 1).trim()
        if (
          name &&
          !name.toLowerCase().startsWith('path') &&
          !name.toLowerCase().startsWith('expires')
        ) {
          parsedItems.push({
            name,
            value,
            domain: defaultDomain,
            path: '/',
            secure: true
          })
        }
      }
    }
  }

  console.log(
    `[applyCookiesToSession] ${parsedItems.length} cookies extraits du texte pour ${defaultDomain}`
  )

  let count = 0
  const ytSession = session.fromPartition('persist:youtube')
  const claudeSession = session.fromPartition('persist:claude')

  for (const item of parsedItems) {
    const ok = await setCookieSafely(targetSession, item, defaultDomain)
    await setCookieSafely(ytSession, item, defaultDomain)
    await setCookieSafely(claudeSession, item, defaultDomain)
    await setCookieSafely(session.defaultSession, item, defaultDomain)
    if (ok) count++
  }

  try {
    await targetSession.flushStorageData()
    await ytSession.flushStorageData()
    await claudeSession.flushStorageData()
    await session.defaultSession.flushStorageData()
  } catch (_) {
    console.error('[Main]', _)
  }

  console.log(
    `[applyCookiesToSession] ${count}/${parsedItems.length} cookies appliqués avec succès !`
  )
  return count
}

function createWindow(): void {
  // allowClipboardWrite : boutons « Copier » des sites IA et de YouTube (navigator.clipboard.writeText
  // demande « clipboard-sanitized-write »). Réservé à la session des webviews, jamais aux notes.
  const applySessionSettings = (
    ses: Electron.Session,
    options: { allowClipboardWrite?: boolean } = {}
  ): void => {
    ses.setUserAgent(CHROME_UA)

    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const lower = details.url.toLowerCase()
      const referrer = (details.referrer || '').toLowerCase()
      const isGoogleAuth =
        lower.includes('accounts.google.') ||
        lower.includes('accounts.youtube.') ||
        lower.includes('oauth') ||
        lower.includes('auth0') ||
        lower.includes('signin') ||
        lower.includes('servicelogin') ||
        (referrer.includes('accounts.google.') &&
          (lower.includes('gstatic.com') ||
            lower.includes('google.com') ||
            lower.includes('googleapis.com') ||
            lower.includes('googleusercontent.com') ||
            lower.includes('recaptcha.net')))

      if (isGoogleAuth) {
        details.requestHeaders['User-Agent'] = FIREFOX_UA
        for (const key in details.requestHeaders) {
          if (key.toLowerCase().startsWith('sec-ch-ua')) {
            delete details.requestHeaders[key]
          }
        }
      } else {
        details.requestHeaders['User-Agent'] = CHROME_UA
      }
      callback({ requestHeaders: details.requestHeaders })
    })

    const allowedPermissions = ['notifications', 'media', 'geolocation', 'clipboard-read']
    if (options.allowClipboardWrite) allowedPermissions.push('clipboard-sanitized-write')
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(allowedPermissions.includes(permission))
    })
  }

  applySessionSettings(session.defaultSession)
  applySessionSettings(session.fromPartition(WEBVIEW_PARTITION), { allowClipboardWrite: true })

  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    // Sans cadre : réduire, agrandir et fermer sont dessinés par l'app (TitleBar.tsx), en haut de la
    // barre latérale (ou en pastille quand elle est masquée)
    frame: false,
    backgroundColor: '#19191a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webviewTag: true,
      plugins: true,
      backgroundThrottling: false
    }
  })
  globalMainWindow = mainWindow
  // Navigation de cette fenêtre et de ses iframes restreinte (app.on('web-contents-created'))
  appWebContents.add(mainWindow.webContents)

  // Rappel visuel quand l'app travaille sur le dossier de test (variable NOTE_APP_NOTES_DIR)
  if (NOTES_DIR_FROM_ENV) {
    mainWindow.on('page-title-updated', (event, title) => {
      event.preventDefault()
      mainWindow.setTitle(`${title} [TEST-VAULT]`)
    })
  }

  // Ouverture agrandie : l'app occupe tout l'écran sauf la barre des tâches. Une seule fois : l'événement
  // revient quand l'interface est rechargée (changement de coffre)
  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize()
    mainWindow.show()
  })
  const sendMaximized = (): void => {
    if (!mainWindow.isDestroyed())
      mainWindow.webContents.send('window-maximized', mainWindow.isMaximized())
  }
  mainWindow.on('maximize', sendMaximized)
  mainWindow.on('unmaximize', sendMaximized)

  // Synchronisation du plein écran et capture inconditionnelle de Escape
  mainWindow.on('enter-full-screen', () => {
    mainWindow.webContents.send('fullscreen-change', true)
  })

  mainWindow.on('leave-full-screen', () => {
    mainWindow.webContents.send('fullscreen-change', false)
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Escape' && input.type === 'keyDown') {
      if (mainWindow.isFullScreen()) {
        event.preventDefault()
        mainWindow.setFullScreen(false)
      }
      mainWindow.webContents.send('escape-pressed')
    }
    // Les autres raccourcis de la fenêtre sont traités par la page (registre src/shared/shortcuts.ts) :
    // rien n'est intercepté ici, pour que Ctrl+F reste la recherche de l'éditeur
  })

  // Surveillance en temps réel du dossier de notes (création, suppression, renommage depuis l'explorateur Windows)
  let fileWatcher: fs.FSWatcher | null = null
  let debounceTimeout: NodeJS.Timeout | null = null

  const startWatcher = () => {
    ensureDir(NOTES_DIR)
    try {
      if (fileWatcher) {
        fileWatcher.close()
        fileWatcher = null
      }
      fileWatcher = fs.watch(NOTES_DIR, { recursive: true }, (_eventType, filename) => {
        if (filename && filename.includes('.snippets')) {
          if (!mainWindow.isDestroyed()) {
            mainWindow.webContents.send('snippets-updated')
          }
          return
        }
        // Ignorer les dossiers internes, la config et les fichiers temporaires (".x.nftmp"), à tout
        // niveau : un segment qui commence par un point suffit
        if (
          filename &&
          (filename.split(/[\\/]/).some((segment) => segment.startsWith('.')) ||
            filename.includes('node_modules'))
        ) {
          return
        }
        if (debounceTimeout) clearTimeout(debounceTimeout)
        debounceTimeout = setTimeout(() => {
          if (!mainWindow.isDestroyed()) {
            mainWindow.webContents.send('notes-updated')
          }
        }, 200)
      })
    } catch (err) {
      console.error('File watcher error:', err)
    }
  }
  const stopWatcher = (): void => {
    if (debounceTimeout) clearTimeout(debounceTimeout)
    debounceTimeout = null
    if (!fileWatcher) return
    try {
      fileWatcher.close()
    } catch (err) {
      console.error('[Main]', err)
    }
    fileWatcher = null
  }

  startWatcher()
  notesWatcher = { start: startWatcher, stop: stopWatcher }

  // Changement de coffre : une page (ou le JS d'une note) ne peut pas retenir l'interface
  mainWindow.webContents.on('will-prevent-unload', (event) => {
    if (vaultSwitching) event.preventDefault()
  })

  // Quand l'application reprend le focus (ex: après une suppression dans l'Explorateur Windows)
  mainWindow.on('focus', () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('notes-updated')
    }
  })

  // Alt+F4, barre des tâches, app.quit et arrêt de Windows passent tous par ici : le renderer écrit
  // d'abord la sauvegarde en attente. Si elle échoue, on demande avant de quitter.
  let closeAllowed = false
  let closeInProgress = false
  const flushThenClose = async (): Promise<void> => {
    if (closeInProgress) return
    closeInProgress = true
    const result = await flushOpenNote(mainWindow)
    closeInProgress = false
    if (mainWindow.isDestroyed()) return
    if (!result.success) {
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'warning',
        title: 'Modifications non enregistrées',
        message: "Des modifications de la note ouverte n'ont pas pu être enregistrées.",
        detail: result.error || '',
        buttons: ['Quitter sans enregistrer', 'Annuler'],
        defaultId: 1,
        cancelId: 1
      })
      if (choice !== 0) return
    }
    closeAllowed = true
    mainWindow.close()
  }

  mainWindow.on('close', (event) => {
    if (closeAllowed) return
    event.preventDefault()
    void flushThenClose()
  })

  // Arrêt ou déconnexion de Windows : on retarde seulement s'il y a une saisie à écrire
  mainWindow.on('query-session-end', (event) => {
    if (!rendererHasUnsavedChanges || closeAllowed) return
    event.preventDefault()
    void flushThenClose()
  })
  // Arrêt impossible à retarder : dernier essai sans attendre la réponse
  mainWindow.on('session-end', () => {
    if (rendererHasUnsavedChanges && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('before-close')
    }
  })

  mainWindow.on('closed', () => {
    if (globalMainWindow === mainWindow) {
      globalMainWindow = null
    }
    stopWatcher()
  })

  // Intercepter les téléchargements (HTML, PDF, images...) pour les placer dans le dossier actif
  const handleDownload = (_event: any, item: Electron.DownloadItem) => {
    ensureDir(NOTES_DIR)
    const notesDir = NOTES_DIR
    let targetDir = notesDir
    try {
      targetDir = activeTargetDir()
    } catch (err) {
      console.error('[Download] Dossier actif refusé, téléchargement annulé :', err)
      item.cancel()
      return
    }

    // Le nom vient du site distant : on le nettoie (pas de "..", de lecteur ni de nom réservé)
    const rawFilename = sanitizeDownloadName(item.getFilename() || 'document.pdf', '')
    let finalPath = join(targetDir, rawFilename)

    if (fs.existsSync(finalPath)) {
      const ext = path.extname(rawFilename)
      const base = path.basename(rawFilename, ext)
      let counter = 1
      while (fs.existsSync(join(targetDir, `${base} (${counter})${ext}`))) {
        counter++
      }
      finalPath = join(targetDir, `${base} (${counter})${ext}`)
    }

    item.setSavePath(finalPath)

    item.once('done', (_e, state) => {
      console.log('[Download] Fichier terminé, state:', state, 'path:', finalPath)
      if (state === 'completed') {
        // Coffre changé entre-temps : le fichier est bien dans l'ancien, rien à afficher
        if (!mainWindow.isDestroyed() && notesDir === NOTES_DIR) {
          const rel = path.relative(notesDir, finalPath).replace(/\\/g, '/')
          mainWindow.webContents.send('notes-updated')
          mainWindow.webContents.send('download-completed', rel, path.basename(finalPath))
        }
      }
    })
  }

  session.defaultSession.on('will-download', handleDownload)

  mainWindow.webContents.on('did-attach-webview', (_, webviewContents) => {
    webviewContents.setUserAgent(CHROME_UA)
    try {
      webviewContents.setBackgroundThrottling(false)
    } catch (_) {
      console.error('[Main]', _)
    }

    // Helper: télécharger un PDF depuis une URL et le sauvegarder dans le dossier actif
    const downloadPdfFromUrl = async (pdfUrl: string) => {
      try {
        ensureDir(NOTES_DIR)
        assertWebUrl(pdfUrl)
        const notesDir = NOTES_DIR
        const targetDir = activeTargetDir()
        const res = await safeFetch(pdfUrl, { headers: { 'User-Agent': CHROME_UA } })
        if (!res.ok) {
          openExternalSafe(pdfUrl, 'Téléchargement PDF')
          return
        }
        const buf = res.body
        const disposition = String(res.headers['content-disposition'] ?? '')
        let fname = ''
        const m = disposition.match(/filename\*?=["']?(?:UTF-8'')?([^;"'\r\n]+)/i)
        if (m) fname = decodeURIComponent(m[1].trim())
        if (!fname)
          fname = decodeURIComponent(pdfUrl.split('/').pop()?.split('?')[0] || 'document.pdf')
        // Nom fourni par le serveur distant (Content-Disposition ou URL) : nettoyé avant usage
        fname = sanitizeDownloadName(fname)
        let destPath = join(targetDir, fname)
        if (fs.existsSync(destPath)) {
          const ext = path.extname(fname)
          const base = path.basename(fname, ext)
          let c = 1
          while (fs.existsSync(join(targetDir, `${base} (${c})${ext}`))) c++
          destPath = join(targetDir, `${base} (${c})${ext}`)
        }
        writeFileAtomic(destPath, buf)
        console.log('[Download-pdf] PDF sauvegardé:', destPath)
        if (!mainWindow.isDestroyed() && notesDir === NOTES_DIR) {
          const rel = path.relative(notesDir, destPath).replace(/\\/g, '/')
          mainWindow.webContents.send('notes-updated')
          mainWindow.webContents.send('download-completed', rel, fname)
        }
      } catch (err) {
        console.error('[Download-pdf] Erreur téléchargement PDF:', err)
        if (!(err instanceof PathAccessError) && !(err instanceof BlockedUrlError)) {
          openExternalSafe(pdfUrl, 'Téléchargement PDF')
        }
      }
    }

    // Intercepte les navigations directes dans le webview (PDF uniquement) et prépare le User-Agent
    webviewContents.on('will-navigate', (event, navUrl) => {
      const lowerUrl = navUrl.toLowerCase()
      if (
        isPdfUrl(navUrl) ||
        isOpenAiFileUrl(navUrl) ||
        lowerUrl.includes('/download')
      ) {
        event.preventDefault()
        downloadPdfFromUrl(navUrl)
        return
      }
      if (
        lowerUrl.includes('accounts.google.') ||
        lowerUrl.includes('accounts.youtube.') ||
        lowerUrl.includes('signin')
      ) {
        webviewContents.setUserAgent(FIREFOX_UA)
      } else if (!lowerUrl.includes('google.') && !lowerUrl.includes('gstatic.')) {
        webviewContents.setUserAgent(CHROME_UA)
      }
    })

    webviewContents.on('did-navigate', (_e, navUrl) => {
      const lowerUrl = navUrl.toLowerCase()
      if (
        lowerUrl.includes('accounts.google.') ||
        lowerUrl.includes('accounts.youtube.') ||
        lowerUrl.includes('signin')
      ) {
        webviewContents.setUserAgent(FIREFOX_UA)
      } else if (!lowerUrl.includes('google.') && !lowerUrl.includes('gstatic.')) {
        webviewContents.setUserAgent(CHROME_UA)
      }
    })

    webviewContents.setWindowOpenHandler((details) => {
      const url = details.url
      const lowerUrl = url.toLowerCase()
      // PDF ou téléchargement ouvert dans nouvel onglet → intercepter
      if (
        isPdfUrl(url) ||
        isOpenAiFileUrl(url) ||
        lowerUrl.includes('/download') ||
        url.startsWith('blob:')
      ) {
        if (url.startsWith('blob:')) {
          try {
            webviewContents.downloadURL(url)
          } catch (_) {
            downloadPdfFromUrl(url)
          }
        } else {
          downloadPdfFromUrl(url)
        }
        return { action: 'deny' }
      }

      // Popups de connexion OAuth (Google, Apple, Claude, OpenAI, ChatGPT…) : hôte vérifié sur l'URL
      // analysée, jamais par recherche de sous-chaîne ("https://evil.com/?google.com" est refusé)
      if (isOAuthPopupUrl(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            // Site tiers : processus isolé, sans Node
            webPreferences: {
              session: session.fromPartition('persist:claude'),
              sandbox: true,
              contextIsolation: true,
              nodeIntegration: false
            }
          }
        }
      }

      // Liens YouTube (vidéos, chaînes, playlists)
      if (isYouTubeUrl(url)) {
        return { action: 'allow' }
      }

      // Autres liens externes → navigateur système (http(s) et mailto seulement)
      openExternalSafe(url, 'Webview')
      return { action: 'deny' }
    })

    webviewContents.on('before-input-event', (event, input) => {
      if (input.key === 'Escape' && input.type === 'keyDown') {
        if (mainWindow.isFullScreen()) {
          event.preventDefault()
          mainWindow.setFullScreen(false)
        }
        mainWindow.webContents.send('escape-pressed')
      }
      // Raccourcis de l'app tapés dans un site (Claude, YouTube…) : renvoyés à la fenêtre
      if (input.type === 'keyDown') {
        const combo = matchShortcut(remoteShortcutKeys, {
          key: input.key,
          code: input.code,
          ctrlKey: input.control,
          metaKey: input.meta,
          shiftKey: input.shift,
          altKey: input.alt
        })
        if (combo) {
          event.preventDefault()
          mainWindow.webContents.send('shortcut-action', combo.actionId)
        }
      }
    })

    webviewContents.on('context-menu', (_e, params) => {
      const menu = Menu.buildFromTemplate([
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { type: 'separator' },
        {
          label: "Inspecter l'élément",
          click: () => {
            webviewContents.inspectElement(params.x, params.y)
            if (!webviewContents.isDevToolsOpened()) {
              webviewContents.openDevTools({ mode: 'detach' })
            }
          }
        },
        {
          label: 'Ouvrir les outils de développement (DevTools)',
          click: () => {
            if (webviewContents.isDevToolsOpened()) {
              webviewContents.closeDevTools()
            } else {
              webviewContents.openDevTools({ mode: 'detach' })
            }
          }
        }
      ])
      menu.popup()
    })
  })


  mainWindow.webContents.on('did-finish-load', () => {
    console.log('MAIN: did-finish-load')
  })

  mainWindow.webContents.on('did-fail-load', (_, errorCode, errorDescription) => {
    console.error('MAIN: did-fail-load', errorCode, errorDescription)
  })

  mainWindow.webContents.on('console-message', (_e, level, message) => {
    const levelStr = level === 3 ? 'ERROR' : level === 2 ? 'WARN' : 'INFO'
    console.log(`[Renderer ${levelStr}]`, message)
  })

  loadInterface(mainWindow).catch((err) => console.error('MAIN: loadInterface', err))
}

function loadInterface(win: BrowserWindow): Promise<void> {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    console.log('MAIN: loading URL', process.env['ELECTRON_RENDERER_URL'])
    return win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  }
  return win.loadFile(join(__dirname, '../renderer/index.html'))
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

interface TreeNode {
  id: string
  name: string
  relativePath: string
  type: 'file' | 'folder'
  children?: TreeNode[]
  mtime?: number
  birthtime?: number
  size?: number
}

function scanDir(currentDir: string, rootDir: string): TreeNode[] {
  ensureDir(currentDir)
  const entries = fs.readdirSync(currentDir, { withFileTypes: true })
  const result: TreeNode[] = []

  for (const entry of entries) {
    if (
      entry.name.startsWith('.') ||
      entry.name === '.snippets' ||
      entry.name === '.trash' ||
      entry.name === 'node_modules'
    )
      continue
    const fullPath = join(currentDir, entry.name)
    const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/')

    if (entry.isDirectory()) {
      const children = scanDir(fullPath, rootDir)
      result.push({
        id: rel,
        name: entry.name,
        relativePath: rel,
        type: 'folder',
        children
      })
    } else if (
      entry.isFile() &&
      (entry.name.endsWith('.md') ||
        entry.name.endsWith('.html') ||
        entry.name.endsWith('.htm') ||
        entry.name.toLowerCase().endsWith('.pdf'))
    ) {
      try {
        const stats = fs.statSync(fullPath)
        result.push({
          id: rel,
          name: entry.name,
          relativePath: rel,
          type: 'file',
          size: stats.size,
          mtime: stats.mtimeMs,
          birthtime: stats.birthtimeMs
        })
      } catch {
        result.push({
          id: rel,
          name: entry.name,
          relativePath: rel,
          type: 'file'
        })
      }
    }
  }

  // Sort: folders first, then files alphabetically
  result.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  })

  return result
}

// Tree view
ipcMain.handle('get-notes-tree', () => {
  ensureDir(NOTES_DIR)
  ensureDir(TRASH_DIR)
  return scanDir(NOTES_DIR, NOTES_DIR)
})

// Legacy flat list support
ipcMain.handle('list-markdown-files', () => {
  ensureDir(NOTES_DIR)
  const tree = scanDir(NOTES_DIR, NOTES_DIR)
  const flat: string[] = []
  function flatten(nodes: TreeNode[]) {
    for (const node of nodes) {
      if (node.type === 'file') flat.push(node.relativePath)
      if (node.children) flatten(node.children)
    }
  }
  flatten(tree)
  return flat
})

// --- Premier lancement : dossier de notes et visite guidée (réglages dans userData, hors des notes) ---
// Dossier retenu par la fenêtre de sélection de cette session : le seul (avec le dossier actuel et ~/Notes)
// que finish-app-setup accepte, pour qu'un appel venu d'ailleurs ne puisse pas déplacer le dossier de notes.
let pickedNotesFolder: string | null = null

// Raccourcis utilisables dans les panneaux web : la liste vient de la page (Paramètres), validée ici
let remoteShortcutKeys: RemoteCombo[] = []
ipcMain.handle('set-shortcut-keys', (event, combos: unknown) => {
  const win = globalMainWindow
  if (!win || win.isDestroyed() || event.sender !== win.webContents) {
    return { success: false, error: 'Fenêtre indisponible.' }
  }
  remoteShortcutKeys = sanitizeRemoteCombos(combos)
  return { success: true }
})

// Boutons de la barre du haut (fenêtre sans cadre) : réduire, agrandir ou restaurer, fermer
ipcMain.handle('window-control', (event, action: unknown) => {
  const win = globalMainWindow
  if (!win || win.isDestroyed() || event.sender !== win.webContents) {
    return { success: false, error: 'Fenêtre indisponible.' }
  }
  if (action === 'minimize') win.minimize()
  else if (action === 'toggle-maximize') {
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  } else if (action === 'close') win.close()
  else if (action !== 'state') return { success: false, error: 'Action inconnue.' }
  return { success: true, maximized: win.isMaximized() }
})

ipcMain.handle('get-app-setup', () => {
  const setup = readAppSetup(APP_SETUP_FILE)
  return {
    success: true,
    notesDir: NOTES_DIR,
    defaultNotesDir: DEFAULT_NOTES_DIR,
    fromEnv: NOTES_DIR_FROM_ENV,
    onboardingDone: setup.onboardingDone === true
  }
})

ipcMain.handle('choose-notes-folder', async (event) => {
  if (NOTES_DIR_FROM_ENV) {
    return { success: false, error: 'Mode test : le dossier est imposé par NOTE_APP_NOTES_DIR.' }
  }
  const win = BrowserWindow.fromWebContents(event.sender)
  const options: Electron.OpenDialogOptions = {
    title: 'Où ranger tes notes ?',
    buttonLabel: 'Choisir ce dossier',
    defaultPath: NOTES_DIR,
    properties: ['openDirectory', 'createDirectory', 'promptToCreate']
  }
  const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  if (res.canceled || !res.filePaths[0]) return { success: false, canceled: true }
  const check = validateNotesFolder(res.filePaths[0])
  if (!check.ok) return { success: false, error: check.error }
  pickedNotesFolder = check.path
  return { success: true, path: check.path }
})

ipcMain.handle('finish-app-setup', async (_event, requestedDir: unknown) => {
  try {
    const setup = readAppSetup(APP_SETUP_FILE)
    setup.onboardingDone = true
    if (typeof requestedDir === 'string' && requestedDir.trim() && !NOTES_DIR_FROM_ENV) {
      const target = path.resolve(requestedDir.trim())
      const same = (a: string, b: string): boolean => path.relative(a, b) === ''
      const allowed =
        (pickedNotesFolder !== null && same(target, pickedNotesFolder)) ||
        same(target, NOTES_DIR) ||
        same(target, DEFAULT_NOTES_DIR)
      if (!allowed) {
        logSecurityRefusal('finish-app-setup', target)
        return {
          success: false,
          error: 'Ce dossier n’a pas été choisi dans la fenêtre de sélection.'
        }
      }
      const check = validateNotesFolder(target)
      if (!check.ok) return { success: false, error: check.error }
      // Le dossier choisi devient (ou reste) le coffre actif
      const state = loadVaultState(setup, os.homedir(), () => randomUUID())
      const added = addVault(state.vaults, check.path, () => randomUUID())
      if (!same(check.path, NOTES_DIR) || activeVaultMissing) {
        // Visite vue, même si le changement de dossier n'aboutit pas
        writeAppSetup(APP_SETUP_FILE, setup)
        return await switchNotesDir(check.path, () =>
          saveVaults(setup, added.vaults, added.vault.id)
        )
      }
      saveVaults(setup, added.vaults, added.vault.id)
    } else {
      writeAppSetup(APP_SETUP_FILE, setup)
    }
    return { success: true }
  } catch (err) {
    console.error('[AppSetup]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

// --- Coffres-forts : plusieurs dossiers de notes enregistrés (app-setup.json, hors des notes) ---
// Seuls sont acceptés les dossiers rendus par la fenêtre de sélection du main (pickedVaultFolder) ou déjà
// présents dans la liste (désignés par leur id). Retirer un coffre ne touche à aucun fichier. En mode test,
// tout est en lecture seule.
let pickedVaultFolder: { path: string; mode: 'create' | 'open' } | null = null
const TEST_MODE_VAULT_ERROR = 'Mode test : le dossier est imposé par NOTE_APP_NOTES_DIR.'

function vaultFolderExists(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

let notesWatcher: { start: () => void; stop: () => void } | null = null

// Ouvre un autre dossier de notes sans relancer l'app (ordre des étapes : vaultSwitch.ts)
let vaultSwitchRunning = false
async function switchNotesDir(target: string, persist: () => void): Promise<VaultSwitchResult> {
  const win = globalMainWindow
  if (!win || win.isDestroyed()) return { success: false, error: 'Fenêtre indisponible.' }
  if (vaultSwitchRunning) return { success: false, error: 'Changement de coffre en cours.' }
  vaultSwitchRunning = true
  const previous = NOTES_DIR
  try {
    ensureDir(target)
    const result = await runVaultSwitch(previous, target, {
      flush: () => flushOpenNote(win),
      confirmLoss: (error) =>
        dialog.showMessageBoxSync(win, {
          type: 'warning',
          title: 'Modifications non enregistrées',
          message: "Des modifications de la note ouverte n'ont pas pu être enregistrées.",
          detail: error,
          buttons: ['Changer sans enregistrer', 'Annuler'],
          defaultId: 1,
          cancelId: 1
        }) === 0,
      block: () => {
        vaultSwitching = true
      },
      unblock: () => {
        vaultSwitching = false
      },
      blank: () => win.loadURL('about:blank'),
      stop: () => {
        // Un agent en cours ne peut plus écrire que dans son coffre de départ (contexte capturé)
        activeAgentController?.abort()
        activeAgentController = null
        notesWatcher?.stop()
        noteFingerprints.forget(previous)
      },
      apply: (dir) => {
        setNotesDir(dir)
        currentActiveFolderRel = ''
        rendererHasUnsavedChanges = false
        prepareNotesDir()
        notesWatcher?.start()
      },
      persist: () => {
        persist()
        activeVaultMissing = false
      },
      load: () => loadInterface(win)
    })
    console.log(`[Notes] dossier actif : ${NOTES_DIR}`)
    if (!result.success && result.reloaded && !win.isDestroyed()) {
      // La page qui a demandé le changement n'existe plus : l'erreur est montrée ici
      void dialog.showMessageBox(win, {
        type: 'error',
        title: 'Coffres',
        message: 'Le coffre n’a pas pu être ouvert.',
        detail: result.error
      })
    }
    return result
  } catch (err) {
    console.error('[Vaults]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    vaultSwitching = false
    vaultSwitchRunning = false
  }
}

function isMainSender(event: Electron.IpcMainInvokeEvent): boolean {
  const win = globalMainWindow
  return !!win && !win.isDestroyed() && event.sender === win.webContents
}

ipcMain.handle('list-vaults', () => {
  try {
    if (NOTES_DIR_FROM_ENV) {
      // Coffre de test : affiché seul, rien n'est modifiable
      return {
        success: true,
        fromEnv: true,
        activeMissing: false,
        activeVaultId: 'test-vault',
        vaults: [
          {
            id: 'test-vault',
            name: path.basename(NOTES_DIR) || 'test-vault',
            path: NOTES_DIR,
            active: true,
            exists: true
          }
        ]
      }
    }
    const state = loadVaults(true)
    return {
      success: true,
      fromEnv: false,
      activeMissing: activeVaultMissing,
      activeVaultId: state.active.id,
      vaults: state.vaults.map((v) => ({
        ...v,
        active: v.id === state.active.id,
        exists: sameVaultPath(v.path, DEFAULT_NOTES_DIR) || vaultFolderExists(v.path)
      }))
    }
  } catch (err) {
    console.error('[Vaults]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

// Fenêtre de sélection : 'create' = emplacement où créer le dossier du coffre, 'open' = dossier existant
ipcMain.handle('pick-vault-folder', async (event, mode: unknown) => {
  if (NOTES_DIR_FROM_ENV) return { success: false, error: TEST_MODE_VAULT_ERROR }
  if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
  if (mode !== 'create' && mode !== 'open') return { success: false, error: 'Mode inconnu.' }
  const win = globalMainWindow!
  const options: Electron.OpenDialogOptions =
    mode === 'create'
      ? {
          title: 'Où créer le coffre ?',
          buttonLabel: 'Créer ici',
          defaultPath: path.dirname(NOTES_DIR),
          properties: ['openDirectory', 'createDirectory']
        }
      : {
          title: 'Ouvrir un dossier comme coffre',
          buttonLabel: 'Ouvrir ce dossier',
          defaultPath: path.dirname(NOTES_DIR),
          properties: ['openDirectory']
        }
  const res = await dialog.showOpenDialog(win, options)
  if (res.canceled || !res.filePaths[0]) return { success: false, canceled: true }
  const picked = path.resolve(res.filePaths[0])
  // Emplacement de création : la racine d'un disque est permise (le coffre sera un sous-dossier)
  if (mode === 'open') {
    const check = validateNotesFolder(picked)
    if (!check.ok) return { success: false, error: check.error }
  }
  pickedVaultFolder = { path: picked, mode }
  return { success: true, path: picked }
})

// Ajoute le dossier choisi à la liste ; 'create' crée <emplacement>/<nom>. Ne change pas de coffre.
ipcMain.handle('add-vault', (event, request: unknown) => {
  try {
    if (NOTES_DIR_FROM_ENV) return { success: false, error: TEST_MODE_VAULT_ERROR }
    if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
    const req = (request && typeof request === 'object' ? request : {}) as Record<string, unknown>
    const mode = req.mode
    const requested = typeof req.path === 'string' ? path.resolve(req.path) : ''
    if (
      !pickedVaultFolder ||
      pickedVaultFolder.mode !== mode ||
      path.relative(pickedVaultFolder.path, requested) !== ''
    ) {
      logSecurityRefusal('add-vault', requested || String(req.path))
      return {
        success: false,
        error: 'Ce dossier n’a pas été choisi dans la fenêtre de sélection.'
      }
    }
    let target = requested
    let name = typeof req.name === 'string' ? req.name : ''
    if (mode === 'create') {
      const folderName = sanitizeVaultFolderName(name)
      if (!folderName) return { success: false, error: 'Donne un nom valide au coffre.' }
      target = path.join(requested, folderName)
      const check = validateNotesFolder(target)
      if (!check.ok) return { success: false, error: check.error }
      target = check.path
      if (fs.existsSync(target)) {
        if (!vaultFolderExists(target)) {
          return { success: false, error: 'Un fichier porte déjà ce nom à cet emplacement.' }
        }
        if (fs.readdirSync(target).length > 0) {
          return {
            success: false,
            error: 'Un dossier non vide porte déjà ce nom : utilise « Ouvrir un dossier ».'
          }
        }
      } else {
        fs.mkdirSync(target, { recursive: true })
      }
    } else {
      const check = validateNotesFolder(target)
      if (!check.ok) return { success: false, error: check.error }
      target = check.path
      if (!vaultFolderExists(target)) return { success: false, error: 'Dossier introuvable.' }
      if (!name.trim()) name = path.basename(target)
    }
    pickedVaultFolder = null
    const setup = readAppSetup(APP_SETUP_FILE)
    const state = loadVaultState(setup, os.homedir(), () => randomUUID())
    const added = addVault(state.vaults, target, () => randomUUID(), name)
    saveVaults(setup, added.vaults, state.active.id)
    return { success: true, vault: added.vault, alreadyListed: !added.added }
  } catch (err) {
    console.error('[Vaults]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('switch-vault', async (event, id: unknown) => {
  try {
    if (NOTES_DIR_FROM_ENV) return { success: false, error: TEST_MODE_VAULT_ERROR }
    if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
    const setup = readAppSetup(APP_SETUP_FILE)
    const state = loadVaultState(setup, os.homedir(), () => randomUUID())
    const vault = findVaultById(state.vaults, id)
    if (!vault) return { success: false, error: 'Coffre inconnu.' }
    const check = validateNotesFolder(vault.path)
    if (!check.ok) return { success: false, error: check.error }
    const isDefault = sameVaultPath(check.path, DEFAULT_NOTES_DIR)
    if (!isDefault && !vaultFolderExists(check.path)) {
      return { success: false, error: `Dossier introuvable : ${check.path}` }
    }
    if (vault.id === state.active.id && !activeVaultMissing) return { success: true }
    const persist = (): void => saveVaults(setup, state.vaults, vault.id)
    if (!activeVaultMissing && path.relative(check.path, NOTES_DIR) === '') {
      persist()
      return { success: true }
    }
    return await switchNotesDir(check.path, persist)
  } catch (err) {
    console.error('[Vaults]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

// Retire un coffre de la liste, sans supprimer aucun fichier. Le coffre actif ne peut être retiré que
// s'il est introuvable (l'app tourne alors sur ~/Notes) ; le premier restant devient actif.
ipcMain.handle('remove-vault', (event, id: unknown) => {
  try {
    if (NOTES_DIR_FROM_ENV) return { success: false, error: TEST_MODE_VAULT_ERROR }
    if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
    const setup = readAppSetup(APP_SETUP_FILE)
    const state = loadVaultState(setup, os.homedir(), () => randomUUID())
    const vault = findVaultById(state.vaults, id)
    if (!vault) return { success: false, error: 'Coffre inconnu.' }
    if (vault.id === state.active.id && !activeVaultMissing) {
      return { success: false, error: 'Ouvre d’abord un autre coffre pour retirer celui-ci.' }
    }
    const remaining = removeVault(state.vaults, vault.id)
    const activeId = vault.id === state.active.id ? undefined : state.active.id
    saveVaults(setup, remaining, activeId)
    return { success: true }
  } catch (err) {
    console.error('[Vaults]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('rename-vault', (event, id: unknown, name: unknown) => {
  try {
    if (NOTES_DIR_FROM_ENV) return { success: false, error: TEST_MODE_VAULT_ERROR }
    if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
    if (typeof id !== 'string') return { success: false, error: 'Coffre inconnu.' }
    const setup = readAppSetup(APP_SETUP_FILE)
    const state = loadVaultState(setup, os.homedir(), () => randomUUID())
    const res = renameVault(state.vaults, id, name)
    if (!res.ok) return { success: false, error: res.error }
    saveVaults(setup, res.vaults, state.active.id)
    return { success: true }
  } catch (err) {
    console.error('[Vaults]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

// Create folder
ipcMain.handle('create-folder', (_event, parentRelativePath: string, folderName: string) => {
  ensureDir(NOTES_DIR)
  const cleanParent = parentRelativePath ? parentRelativePath.trim() : ''
  const targetDir = join(notePath(cleanParent, { allowRoot: true }), assertSafeFileName(folderName))
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true })
    return path.relative(NOTES_DIR, targetDir).replace(/\\/g, '/')
  }
  return null
})

// Nouvelle note : HTML par défaut (extension ajoutée si le nom n'en a pas) ; Markdown seulement si demandé
// (templateType 'md' ou nom en .md)
ipcMain.handle(
  'create-note',
  (_event, parentRelativePath?: string, title?: string, templateType: 'html' | 'md' = 'html') => {
    ensureDir(NOTES_DIR)
    const cleanParent = parentRelativePath ? parentRelativePath.trim() : ''
    const targetDir = notePath(cleanParent, { allowRoot: true })
    ensureDir(targetDir)

    const rawTitle = title && title.trim() ? title.trim() : ''
    const lowerTitle = rawTitle.toLowerCase()
    const typedHtml = lowerTitle.endsWith('.html') || lowerTitle.endsWith('.htm')
    const typedMd = lowerTitle.endsWith('.md')
    const isHtml = typedHtml || (!typedMd && templateType !== 'md')
    const hasExt = typedHtml || typedMd

    let fileName = ''
    if (hasExt) {
      fileName = rawTitle
    } else if (rawTitle) {
      fileName = `${rawTitle}${isHtml ? '.html' : '.md'}`
    } else {
      fileName = isHtml ? 'page.html' : 'note.md'
    }
    assertSafeFileName(fileName)

    let counter = 1
    while (fs.existsSync(join(targetDir, fileName))) {
      const curExt = path.extname(fileName) || (isHtml ? '.html' : '.md')
      const curBase = fileName.replace(curExt, '')
      fileName = `${curBase} ${counter}${curExt}`
      counter++
    }

    const fullPath = join(targetDir, fileName)
    const noteTitle = fileName.replace(/\.(html|htm|md)$/i, '')

    if (isHtml) {
      // Modèle partagé : thème des notes, repères pour démarrer, carte « Créé avec NOTE-APP »
      const relative = path.relative(NOTES_DIR, fullPath).replace(/\\/g, '/')
      writeFileAtomic(fullPath, buildNewHtmlNote(noteTitle, relative))
    } else {
      writeFileAtomic(fullPath, `# ${noteTitle}\n\n`)
    }

    return path.relative(NOTES_DIR, fullPath).replace(/\\/g, '/')
  }
)

ipcMain.handle('create-specific-note', (_event, title: string) => {
  ensureDir(NOTES_DIR)
  let cleanTitle = title.trim()
  const hasExt =
    cleanTitle.endsWith('.md') || cleanTitle.endsWith('.html') || cleanTitle.endsWith('.htm')
  if (!hasExt) cleanTitle = `${cleanTitle}.html`
  const filePath = notePath(cleanTitle)
  if (!fs.existsSync(filePath)) {
    const rawTitle = cleanTitle.replace(/\.(html|htm|md)$/i, '')
    writeFileAtomic(
      filePath,
      `<!DOCTYPE html>\n<html>\n<head><title>${rawTitle}</title></head>\n<body>\n<h1>${rawTitle}</h1>\n</body>\n</html>`
    )
  }
  return cleanTitle
})

ipcMain.handle('read-note', (_event, relativePath: string) => {
  ensureDir(NOTES_DIR)
  const filePath = notePath(relativePath)
  if (fs.existsSync(filePath)) {
    // Empreinte de la version lue : base de la détection des modifications externes
    const bytes = fs.readFileSync(filePath)
    noteFingerprints.recordBytes(filePath, bytes)
    return bytes.toString('utf-8')
  }
  return ''
})

// Aperçu du contenu d'une autre note (barre d'insertion) : sans empreinte, sinon une modification externe
// de la note ouverte passerait inaperçue
ipcMain.handle('peek-note', (_event, relativePath: string) => {
  try {
    const filePath = notePath(relativePath)
    // Notes HTML (blocs de la barre d'insertion, côte à côte) et Markdown (côte à côte)
    if (!/\.(html?|md|markdown)$/i.test(filePath)) {
      return { success: false, error: 'Seules les notes HTML et Markdown peuvent être lues ici.' }
    }
    return { success: true, content: fs.readFileSync(filePath, 'utf-8') }
  } catch (err) {
    console.error('[Barre d’insertion] Note illisible', err)
    return { success: false, error: 'Note illisible.' }
  }
})

ipcMain.handle(
  'write-note',
  (_event, relativePath: string, content: string, options?: { force?: boolean }) => {
    ensureDir(NOTES_DIR)
    const filePath = notePath(relativePath)
    if (typeof content !== 'string') {
      return { success: false, error: 'Contenu de note invalide.' }
    }
    // Modifiée, supprimée par un autre programme ou jamais lue : pas d'écrasement sans confirmation
    if (options?.force !== true) {
      const reason = noteFingerprints.check(filePath)
      if (reason) {
        return {
          success: false,
          code: 'EXTERNAL_CHANGE',
          reason,
          error: externalChangeMessage(reason, path.basename(filePath))
        }
      }
    }
    try {
      // BOM, fins de ligne et encodage de l'original conservés ; original intact en cas d'échec
      writeFileAtomic(filePath, content, { preserveFormat: true })
    } catch (err) {
      console.error('[write-note]', err)
      return { success: false, error: (err as Error).message }
    }
    noteFingerprints.recordFromDisk(filePath)
    // Sauvegarde automatique d'un instantané dans l'historique local (Time Travel)
    saveSnapshot(NOTES_DIR, relativePath, content).catch((err) =>
      console.error('[write-note] Instantané non enregistré :', err)
    )
    return { success: true }
  }
)

ipcMain.handle('rename-note', (_event, oldRelativePath: string, newName: string) => {
  ensureDir(NOTES_DIR)
  const oldPath = notePath(oldRelativePath)
  if (!fs.existsSync(oldPath)) return null

  const dir = path.dirname(oldPath)
  const isFile = fs.statSync(oldPath).isFile()
  const oldExt = path.extname(oldPath)
  let finalName = newName.trim()
  if (isFile && !path.extname(finalName)) {
    finalName += oldExt || '.html'
  }

  const newPath = join(dir, assertSafeFileName(finalName))
  if (!fs.existsSync(newPath)) {
    fs.renameSync(oldPath, newPath)
    noteFingerprints.move(oldPath, newPath)
    if (oldPath.toLowerCase().endsWith('.pdf')) {
      const oldAnn = `${oldPath}.annotations.json`
      const newAnn = `${newPath}.annotations.json`
      if (fs.existsSync(oldAnn)) {
        try {
          fs.renameSync(oldAnn, newAnn)
        } catch (err) {
          console.error('[Main]', err)
        }
      }
    }
    return path.relative(NOTES_DIR, newPath).replace(/\\/g, '/')
  }
  return null
})

// Ouvrir une note du dossier avec l'application par défaut du système (types de fichiers sûrs uniquement)
ipcMain.handle('open-in-browser', (_event, relativePath: string) => {
  ensureDir(NOTES_DIR)
  const fullPath = notePath(relativePath)
  if (!OPENABLE_EXTENSIONS.has(path.extname(fullPath).toLowerCase())) {
    throw new PathAccessError(`type de fichier non autorisé pour l'ouverture ("${relativePath}").`)
  }
  if (fs.existsSync(fullPath)) {
    shell.openPath(fullPath)
    return true
  }
  return false
})

// Ouvrir une adresse dans le système (navigateur ou client mail : http, https et mailto uniquement)
// Messages des aperçus refusés par l'interface (src/renderer/src/utils/previewMessages.ts) : journal, au plus
// 30 par minute (une note peut en envoyer sans fin)
const PREVIEW_REFUSAL_REASONS = ['provenance inconnue', 'sans jeton', 'sans geste', 'forme invalide']
let previewRefusals = { since: 0, count: 0 }
ipcMain.handle('log-preview-refusal', (_event, type: unknown, reason: unknown) => {
  if (
    typeof type !== 'string' ||
    !/^[A-Z_]{1,40}$/.test(type) ||
    typeof reason !== 'string' ||
    !PREVIEW_REFUSAL_REASONS.includes(reason)
  ) {
    return { success: false, error: 'Refus mal décrit.' }
  }
  const now = Date.now()
  if (now - previewRefusals.since > 60_000) previewRefusals = { since: now, count: 0 }
  previewRefusals.count++
  if (previewRefusals.count > 30) return { success: true, logged: false }
  console.warn(`[Sécurité] Message ${type} d'un aperçu de note refusé (${reason})`)
  return { success: true, logged: true }
})

ipcMain.handle('open-external-url', async (_event, url: string) => {
  if (typeof url !== 'string' || !isAllowedExternalUrl(url)) {
    logSecurityRefusal('open-external-url', String(url))
    throw new PathAccessError(`seules les adresses http(s) et mailto sont autorisées ("${url}").`)
  }
  await shell.openExternal(url)
  return true
})

// Move note or folder to target folder
ipcMain.handle(
  'move-item',
  (_event, sourceRelativePath: string, targetFolderRelativePath: string) => {
    ensureDir(NOTES_DIR)
    const cleanSource = sourceRelativePath.replace(/\\/g, '/').trim()
    const cleanTarget = targetFolderRelativePath
      ? targetFolderRelativePath.replace(/\\/g, '/').trim()
      : ''

    const sourcePath = notePath(cleanSource)
    if (!fs.existsSync(sourcePath)) return null

    const targetDir = notePath(cleanTarget, { allowRoot: true })
    ensureDir(targetDir)

    // Prevent moving into itself or its own subfolder
    const normSource = path.resolve(sourcePath)
    const normTargetDir = path.resolve(targetDir)
    if (normTargetDir === normSource || normTargetDir.startsWith(normSource + path.sep)) {
      return null
    }

    const itemName = path.basename(sourcePath)
    let destPath = join(targetDir, itemName)

    // If already inside target directory
    if (path.resolve(path.dirname(sourcePath)) === normTargetDir) {
      return cleanSource
    }

    // Handle name collision
    if (fs.existsSync(destPath)) {
      const isFile = fs.statSync(sourcePath).isFile()
      const ext = isFile ? path.extname(itemName) : ''
      const base = isFile ? path.basename(itemName, ext) : itemName
      let counter = 1
      while (fs.existsSync(destPath)) {
        destPath = join(targetDir, `${base} ${counter}${ext}`)
        counter++
      }
    }

    fs.renameSync(sourcePath, destPath)
    noteFingerprints.move(sourcePath, destPath)
    if (sourcePath.toLowerCase().endsWith('.pdf')) {
      const oldAnn = `${sourcePath}.annotations.json`
      const newAnn = `${destPath}.annotations.json`
      if (fs.existsSync(oldAnn)) {
        try {
          fs.renameSync(oldAnn, newAnn)
        } catch (err) {
          console.error('[Main]', err)
        }
      }
    }
    return path.relative(NOTES_DIR, destPath).replace(/\\/g, '/')
  }
)

// --- Gestion sécurisée des liens lors du renommage / déplacement ---
ipcMain.handle(
  'prepare-rename-or-move',
  (_event, oldRelativePath: string, newTarget: string, isFolder: boolean, isMove: boolean) => {
    ensureDir(NOTES_DIR)
    return prepareRenameOrMove(NOTES_DIR, oldRelativePath, newTarget, isFolder, isMove)
  }
)

ipcMain.handle('apply-rename-or-move', async (_event, plan: RenameOperationPlan) => {
  ensureDir(NOTES_DIR)
  return await applyRenameOrMove(NOTES_DIR, plan)
})

ipcMain.handle('undo-rename-or-move', async (_event, operationId?: string) => {
  ensureDir(NOTES_DIR)
  return await undoRenameOrMove(NOTES_DIR, operationId)
})

// Soft delete (move to .trash)
ipcMain.handle('delete-note', (_event, relativePath: string) => {
  ensureDir(NOTES_DIR)
  ensureDir(TRASH_DIR)
  const targetPath = notePath(relativePath)
  if (fs.existsSync(targetPath)) {
    const fileName = path.basename(targetPath)
    const timeStamp = Date.now()
    const trashTarget = join(TRASH_DIR, `${timeStamp}___${fileName}`)
    fs.renameSync(targetPath, trashTarget)
    noteFingerprints.forget(targetPath)
    if (targetPath.toLowerCase().endsWith('.pdf')) {
      const oldAnn = `${targetPath}.annotations.json`
      const trashAnn = join(TRASH_DIR, `${timeStamp}___${fileName}.annotations.json`)
      if (fs.existsSync(oldAnn)) {
        try {
          fs.renameSync(oldAnn, trashAnn)
        } catch (err) {
          console.error('[Main]', err)
        }
      }
    }
    return true
  }
  return false
})

// Get deleted notes
ipcMain.handle('get-deleted-notes', () => {
  ensureDir(TRASH_DIR)
  const files = fs.readdirSync(TRASH_DIR)
  return files
    .filter((f) => !f.endsWith('.annotations.json'))
    .map((f) => {
      const parts = f.split('___')
      const originalName = parts.length > 1 ? parts.slice(1).join('___') : f
      const date = parts.length > 1 ? parseInt(parts[0], 10) : 0
      return {
        trashId: f,
        name: originalName,
        deletedAt: date
      }
    })
})

// Restore deleted note
ipcMain.handle('restore-deleted-note', (_event, trashId: string) => {
  ensureDir(TRASH_DIR)
  ensureDir(NOTES_DIR)
  const trashPath = join(TRASH_DIR, assertSafeFileName(trashId))
  if (fs.existsSync(trashPath)) {
    const parts = trashId.split('___')
    const originalName = parts.length > 1 ? parts.slice(1).join('___') : trashId
    let target = notePath(assertSafeFileName(originalName))
    let counter = 1
    while (fs.existsSync(target)) {
      target = join(NOTES_DIR, `Restored ${counter} - ${originalName}`)
      counter++
    }
    fs.renameSync(trashPath, target)
    if (trashPath.toLowerCase().endsWith('.pdf') || originalName.toLowerCase().endsWith('.pdf')) {
      const trashAnn = `${trashPath}.annotations.json`
      const targetAnn = `${target}.annotations.json`
      if (fs.existsSync(trashAnn)) {
        try {
          fs.renameSync(trashAnn, targetAnn)
        } catch (err) {
          console.error('[Main]', err)
        }
      }
    }
    return path.relative(NOTES_DIR, target).replace(/\\/g, '/')
  }
  return null
})

// Empty trash permanently
ipcMain.handle('empty-trash', () => {
  ensureDir(TRASH_DIR)
  try {
    const files = fs.readdirSync(TRASH_DIR)
    for (const f of files) {
      const p = join(TRASH_DIR, f)
      try {
        if (fs.lstatSync(p).isDirectory()) {
          fs.rmSync(p, { recursive: true, force: true })
        } else {
          fs.unlinkSync(p)
        }
      } catch (err) {
        console.error('Erreur suppression fichier corbeille:', err)
      }
    }
    return true
  } catch (err) {
    console.error('Erreur vider corbeille:', err)
    return false
  }
})

// Delete single note permanently from trash
ipcMain.handle('delete-permanently', (_event, trashId: string) => {
  ensureDir(TRASH_DIR)
  // trashId doit désigner un élément direct de .trash (sinon "..", par exemple, viserait tout le vault)
  const trashPath = join(TRASH_DIR, assertSafeFileName(trashId))
  if (fs.existsSync(trashPath)) {
    try {
      if (fs.lstatSync(trashPath).isDirectory()) {
        fs.rmSync(trashPath, { recursive: true, force: true })
      } else {
        fs.unlinkSync(trashPath)
      }
      return true
    } catch (err) {
      console.error('Erreur suppression definitive:', err)
      return false
    }
  }
  return false
})

// Favorites and config
ipcMain.handle('get-config', () => {
  ensureDir(NOTES_DIR)
  return readConfig(CONFIG_FILE)
})

// Le renderer envoie souvent un objet partiel : fusion avec l'existant, jamais de remplacement
ipcMain.handle('save-config', (_event, config: Record<string, any>) => {
  ensureDir(NOTES_DIR)
  mergeConfig(CONFIG_FILE, config)
  return true
})

const EXTENSIONS_DIR = join(app.getPath('userData'), 'extensions')

function readInlineAiConfig(): InlineAiConfig {
  const cfg = readConfig(CONFIG_FILE)
  const raw = (cfg.inlineAi && typeof cfg.inlineAi === 'object' ? cfg.inlineAi : {}) as Partial<InlineAiConfig>
  return { ...DEFAULT_INLINE_AI_CONFIG, ...raw }
}

ipcMain.handle('get-inline-ai-config', (): InlineAiConfig => readInlineAiConfig())

ipcMain.handle('save-inline-ai-config', (_event, patch: Partial<InlineAiConfig>): InlineAiConfig => {
  ensureDir(NOTES_DIR)
  const next = { ...readInlineAiConfig(), ...(patch || {}) }
  mergeConfig(CONFIG_FILE, { inlineAi: next })
  return next
})

ipcMain.handle('ai-inline-complete', async (_event, req: InlineCompletionRequest) => {
  return generateInlineCompletion(req, readInlineAiConfig())
})

ipcMain.handle('copilot-lsp-status', () => copilotLsp.checkStatus())
ipcMain.handle('copilot-lsp-signin', async () => {
  const res = await copilotLsp.signIn()
  if (res.verificationUri && /^https:\/\/github\.com\//i.test(res.verificationUri)) {
    void shell.openExternal(res.verificationUri)
  }
  return res
})
ipcMain.handle('copilot-lsp-confirm', (_event, userCode: string) =>
  copilotLsp.confirmSignIn(String(userCode || ''))
)
ipcMain.handle('copilot-lsp-signout', () => copilotLsp.signOut())

ipcMain.handle('list-extensions', () => listInstalledExtensions(EXTENSIONS_DIR))
ipcMain.handle('scan-vscode-extensions', () => scanLocalVscodeExtensions())

ipcMain.handle('import-vsix-dialog', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const res = win
    ? await dialog.showOpenDialog(win, {
        title: 'Importer une extension VS Code (.vsix)',
        properties: ['openFile'],
        filters: [{ name: 'Extension VS Code', extensions: ['vsix'] }]
      })
    : await dialog.showOpenDialog({
        title: 'Importer une extension VS Code (.vsix)',
        properties: ['openFile'],
        filters: [{ name: 'Extension VS Code', extensions: ['vsix'] }]
      })
  if (res.canceled || !res.filePaths[0]) return { canceled: true }
  try {
    const ext = importVsixFile(res.filePaths[0], EXTENSIONS_DIR)
    return { canceled: false, extension: ext }
  } catch (err) {
    return { canceled: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('import-extension-folder-dialog', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const res = win
    ? await dialog.showOpenDialog(win, {
        title: 'Importer un dossier d’extension VS Code',
        properties: ['openDirectory']
      })
    : await dialog.showOpenDialog({
        title: 'Importer un dossier d’extension VS Code',
        properties: ['openDirectory']
      })
  if (res.canceled || !res.filePaths[0]) return { canceled: true }
  try {
    const ext = importExtensionFolder(res.filePaths[0], EXTENSIONS_DIR, 'vscode-local')
    return { canceled: false, extension: ext }
  } catch (err) {
    return { canceled: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('import-vscode-folder', (_event, folderPath: string) => {
  const vscodeRoot = path.resolve(join(os.homedir(), '.vscode', 'extensions'))
  const resolved = path.resolve(String(folderPath || ''))
  if (!resolved.startsWith(vscodeRoot + path.sep)) {
    return { error: 'Dossier hors de ~/.vscode/extensions refusé.' }
  }
  try {
    const ext = importExtensionFolder(resolved, EXTENSIONS_DIR, 'vscode-local')
    return { extension: ext }
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('toggle-extension', (_event, id: string, enabled: boolean) => {
  return toggleInstalledExtension(id, enabled, EXTENSIONS_DIR)
})

ipcMain.handle('delete-extension', (_event, id: string) => {
  return deleteInstalledExtension(id, EXTENSIONS_DIR)
})

ipcMain.handle('create-custom-extension', (_event, input: CreateCustomExtensionInput) => {
  return createCustomExtension(input, EXTENSIONS_DIR)
})

// Snippets (Obsidian style)
function getDefaultSnippetsData(): any {
  const candidates = [
    join(__dirname, '../defaultSnippets.json'),
    join(__dirname, '../../src/main/defaultSnippets.json'),
    join(process.cwd(), 'src/main/defaultSnippets.json'),
    join(__dirname, '../renderer/assets/snippets.default.json')
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      try {
        return JSON.parse(fs.readFileSync(c, 'utf-8'))
      } catch (err) {
        console.error('[Main]', err)
      }
    }
  }
  return { version: 1, trigger: '/', snippets: [] }
}

function loadSnippets(): { snippets: any[]; trigger: string; error?: string } {
  ensureDir(NOTES_DIR)
  ensureDir(SNIPPETS_DIR)
  const defaults = getDefaultSnippetsData()

  if (!fs.existsSync(SNIPPETS_FILE)) {
    try {
      writeFileAtomic(SNIPPETS_FILE, JSON.stringify(defaults, null, 2))
      return { snippets: defaults.snippets || [], trigger: defaults.trigger || '/' }
    } catch (err: any) {
      return {
        snippets: defaults.snippets || [],
        trigger: defaults.trigger || '/',
        error: err.message
      }
    }
  }

  try {
    const raw = fs.readFileSync(SNIPPETS_FILE, 'utf-8')
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.snippets)) {
      // Migration automatique d'un ancien snippet /page qui embarquait tout le CSS en dur :
      // remplacé par la version moderne reliée au thème partagé (.theme/notes.css).
      let hasLegacyPage = false
      const sanitizedUserSnippets = parsed.snippets.map((s: any) => {
        if (s && (s.prefix === 'page' || s.id === 'page')) {
          const bodyStr = Array.isArray(s.body) ? s.body.join('\n') : String(s.body || '')
          if (bodyStr.includes('<style>')) {
            hasLegacyPage = true
            const defaultPage = (defaults.snippets || []).find(
              (d: any) => d.prefix === 'page' || d.id === 'page'
            )
            if (defaultPage) return defaultPage
          }
        }
        return s
      })

      if (hasLegacyPage) {
        try {
          parsed.snippets = sanitizedUserSnippets
          writeFileAtomic(SNIPPETS_FILE, JSON.stringify(parsed, null, 2))
          console.log('[Snippets] migration de /page effectuée dans .snippets/snippets.json')
        } catch (err) {
          console.warn('[Snippets] mise à jour du fichier de snippets échouée :', err)
        }
      }

      // Snippets par défaut ajoutés depuis la création du fichier : proposés aussi (fusion en mémoire,
      // le fichier n'est pas modifié ; "disabledDefaults" permet d'en masquer)
      return {
        // Ancien snippet par défaut jamais modifié (ex. /divider) : version actuelle, en mémoire
        snippets: mergeDefaultSnippets(
          replaceRetiredDefaults(sanitizedUserSnippets, defaults.snippets || []),
          defaults.snippets || [],
          parsed.disabledDefaults
        ),
        trigger: parsed.trigger || '/'
      }
    } else {
      return {
        snippets: defaults.snippets || [],
        trigger: defaults.trigger || '/',
        error:
          "Format invalide dans .snippets/snippets.json (la propriété 'snippets' doit être un tableau). Les snippets par défaut sont conservés."
      }
    }
  } catch (err: any) {
    return {
      snippets: defaults.snippets || [],
      trigger: defaults.trigger || '/',
      error: `Erreur de syntaxe dans .snippets/snippets.json : ${err.message}. Les snippets par défaut sont conservés.`
    }
  }
}

ipcMain.handle('get-snippets', () => {
  return loadSnippets()
})

// « Mes formes » du coffre (.snippets/shapes.json)
ipcMain.handle('get-note-shapes', () => {
  try {
    return { success: true, shapes: readShapes(SNIPPETS_DIR) }
  } catch (err) {
    console.error('[Formes]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('save-note-shapes', (event, shapes: unknown) => {
  try {
    if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
    return { success: true, shapes: writeShapes(SNIPPETS_DIR, shapes) }
  } catch (err) {
    console.error('[Formes]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('save-snippets', (_event, content: string) => {
  ensureDir(NOTES_DIR)
  ensureDir(SNIPPETS_DIR)
  writeFileAtomic(SNIPPETS_FILE, content)
  if (globalMainWindow && !globalMainWindow.isDestroyed()) {
    globalMainWindow.webContents.send('snippets-updated')
  }
  return true
})

// ---------------------------------------------------------------------------
// Modèles de cours (.templates) & Création de séances
// ---------------------------------------------------------------------------

const DEFAULT_COURSE_TEMPLATE_HTML = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>\${NOTE_TITLE}</title>
</head>
<body>
  <div class="container">
    <div style="display: flex; gap: 8px; margin-bottom: 12px; font-size: 12px;">
      <span class="tag-pill tag-pill-blue">\${FOLDER_NAME}</span>
      <span class="tag-pill tag-pill-green">Séance \${SESSION_NUMBER_PAD}</span>
      <span class="tag-pill tag-pill-neutral">\${CURRENT_DATE}</span>
    </div>

    <h1>\${NOTE_TITLE}</h1>
    <p class="lead">Objectifs pédagogiques et notions clés de la séance \${SESSION_NUMBER}.</p>

    <div class="callout callout-info">
      <div class="callout-title">Objectifs de la séance</div>
      <p>Comprendre les principes fondamentaux et les mettre en pratique à travers des exercices guidés.</p>
    </div>

    <h2>1. Rappels & Mise en contexte</h2>
    <div class="card">
      <p>Introduction et prérequis pour cette séance...</p>
    </div>

    <h2>2. Notions fondamentales</h2>
    <div class="step">
      <div class="step-num">1</div>
      <div class="step-content">
        <h3>Première notion clé</h3>
        <p>Explications détaillées, définitions et concepts...</p>
      </div>
    </div>

    <div class="step">
      <div class="step-num">2</div>
      <div class="step-content">
        <h3>Deuxième notion clé</h3>
        <p>Approfondissement et cas concrets d'application...</p>
      </div>
    </div>

    <h2>3. Travaux Pratiques & Exercices</h2>
    <div class="duo">
      <div class="card">
        <h3>Exercice 1</h3>
        <p>Énoncé de l'exercice guidé...</p>
      </div>
      <div class="card">
        <h3>Points d'attention</h3>
        <p>Erreurs fréquentes et bonnes pratiques...</p>
      </div>
    </div>

    <h2>4. Synthèse & Prochaine étape</h2>
    <div class="card card-accent">
      <p>À retenir pour la prochaine séance :</p>
      <ul>
        <li>Point clé 1</li>
        <li>Point clé 2</li>
      </ul>
    </div>
  </div>
</body>
</html>`

const DEFAULT_COURSE_TEMPLATE_MD = `# \${NOTE_TITLE}

> **Matière :** \${FOLDER_NAME}  
> **Séance :** \${SESSION_NUMBER_PAD}  
> **Date :** \${CURRENT_DATE}  
> **Tags :** \${TAGS}

---

## Objectifs de la séance
- Comprendre les notions fondamentales de la séance \${SESSION_NUMBER}.
- Mettre en pratique à travers des exercices d'application.

---

## 1. Notions du cours

### 1.1 Concepts clés
Définitions et explications détaillées...

### 1.2 Exemples concrets
Exemple d'illustration...

---

## 2. Exercices & Travaux dirigés
1. Question / Exercice 1
2. Question / Exercice 2

---

## Résumé de fin de séance
- Point essentiel 1
- Point essentiel 2
`

function initTemplates(): void {
  ensureDir(NOTES_DIR)
  ensureDir(TEMPLATES_DIR)

  const htmlTmplPath = join(TEMPLATES_DIR, 'modele-cours.html')
  if (!fs.existsSync(htmlTmplPath)) {
    try {
      writeFileAtomic(htmlTmplPath, DEFAULT_COURSE_TEMPLATE_HTML)
    } catch (e) {
      console.warn('Impossible de créer modele-cours.html:', e)
    }
  }

  const mdTmplPath = join(TEMPLATES_DIR, 'modele-cours.md')
  if (!fs.existsSync(mdTmplPath)) {
    try {
      writeFileAtomic(mdTmplPath, DEFAULT_COURSE_TEMPLATE_MD)
    } catch (e) {
      console.warn('Impossible de créer modele-cours.md:', e)
    }
  }
}

ipcMain.handle('get-templates', (): NoteTemplate[] => {
  initTemplates()
  const templates: NoteTemplate[] = []

  try {
    const entries = fs.readdirSync(TEMPLATES_DIR, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.isFile()) {
        const lower = entry.name.toLowerCase()
        if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.md')) {
          const fullPath = join(TEMPLATES_DIR, entry.name)
          const content = fs.readFileSync(fullPath, 'utf-8')
          const isHtml = lower.endsWith('.html') || lower.endsWith('.htm')

          const cleanName = entry.name
            .replace(/\.(html|htm|md)$/i, '')
            .replace(/[-_]/g, ' ')
            .trim()
          const capitalized = cleanName.charAt(0).toUpperCase() + cleanName.slice(1)

          templates.push({
            name: `${capitalized} (${isHtml ? 'HTML' : 'Markdown'})`,
            fileName: entry.name,
            extension: isHtml ? 'html' : 'md',
            content
          })
        }
      }
    }
  } catch (err) {
    console.warn('Erreur lors de la lecture des modèles:', err)
  }

  return templates
})

ipcMain.handle(
  'create-note-from-template',
  async (
    _event,
    params: {
      folderPath: string
      fileName: string
      templateFileName?: string
      context?: TemplateContext
    }
  ) => {
    initTemplates()
    ensureDir(NOTES_DIR)

    const targetDir = notePath(params.folderPath || '', { allowRoot: true })
    ensureDir(targetDir)
    assertSafeFileName(params.fileName)

    // Récupérer le contenu du modèle
    let rawTemplate = ''
    if (params.templateFileName) {
      const templatePath = join(TEMPLATES_DIR, assertSafeFileName(params.templateFileName))
      if (fs.existsSync(templatePath)) {
        rawTemplate = fs.readFileSync(templatePath, 'utf-8')
      }
    }

    if (!rawTemplate) {
      rawTemplate = params.fileName.endsWith('.md')
        ? DEFAULT_COURSE_TEMPLATE_MD
        : DEFAULT_COURSE_TEMPLATE_HTML
    }

    // Expansion des variables
    const expanded = expandTemplate(rawTemplate, params.context || {})

    // Résolution d'éventuels conflits de nom de fichier
    let finalFileName = params.fileName
    let counter = 1
    const ext = path.extname(finalFileName) || (params.fileName.endsWith('.html') ? '.html' : '.md')
    const base = finalFileName.replace(ext, '')

    while (fs.existsSync(join(targetDir, finalFileName))) {
      finalFileName = `${base} ${counter}${ext}`
      counter++
    }

    const targetPath = join(targetDir, finalFileName)
    writeFileAtomic(targetPath, expanded)

    const relPath = path.relative(NOTES_DIR, targetPath).replace(/\\/g, '/')

    // Sauvegarde immédiate dans l'historique Time Travel
    try {
      await saveSnapshot(NOTES_DIR, relPath, expanded)
    } catch (err) {
      console.error('[Main]', err)
    }

    return {
      success: true,
      relativePath: relPath
    }
  }
)

ipcMain.handle('create-note-with-content', (_event, fileName: string, content: string) => {
  ensureDir(NOTES_DIR)
  const filePath = notePath(fileName)
  if (fs.existsSync(filePath)) {
    const existing = fs.readFileSync(filePath, 'utf-8')
    writeFileAtomic(filePath, existing + '\n\n---\n\n' + content, { preserveFormat: true })
  } else {
    writeFileAtomic(filePath, content)
  }
  return fileName
})

// Fichiers rangés dans .recovery au démarrage, pour le toast du renderer (chemins POSIX)
let recoveredTempFiles: string[] = []
ipcMain.handle('get-recovery-report', () => {
  return { success: true, recovered: recoveredTempFiles }
})

// Le renderer signale s'il a une saisie non encore enregistrée (utile à l'arrêt de Windows)
ipcMain.handle('set-unsaved-changes', (event, unsaved: unknown) => {
  if (!globalMainWindow || event.sender !== globalMainWindow.webContents) {
    return { success: false, error: 'Fenêtre inconnue.' }
  }
  rendererHasUnsavedChanges = unsaved === true
  return { success: true }
})

// Réponse du renderer à 'before-close' : sa sauvegarde en attente est écrite (ou a échoué)
ipcMain.handle('close-ready', (event, result: unknown) => {
  if (!globalMainWindow || event.sender !== globalMainWindow.webContents) {
    return { success: false, error: 'Fenêtre inconnue.' }
  }
  const r = (result ?? {}) as Partial<CloseFlushResult>
  resolveCloseFlush?.({
    success: r.success === true,
    error: typeof r.error === 'string' ? r.error : undefined
  })
  return { success: true }
})

ipcMain.handle('toggle-fullscreen', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win) {
    const nextState = !win.isFullScreen()
    win.setFullScreen(nextState)
    return nextState
  }
  return false
})

ipcMain.handle('set-fullscreen', (event, flag: boolean) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win) {
    win.setFullScreen(flag)
    return win.isFullScreen()
  }
  return false
})

ipcMain.handle('is-fullscreen', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  return win ? win.isFullScreen() : false
})

ipcMain.handle('toggle-maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win) {
    if (win.isMaximized()) {
      win.unmaximize()
      return false
    } else {
      win.maximize()
      return true
    }
  }
  return false
})

ipcMain.handle('is-maximized', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  return win ? win.isMaximized() : false
})

ipcMain.handle('set-active-folder', (_event, folderPath: string) => {
  const candidate = typeof folderPath === 'string' ? folderPath.trim() : ''
  try {
    notePath(candidate, { allowRoot: true })
  } catch (err) {
    currentActiveFolderRel = ''
    throw err
  }
  currentActiveFolderRel = candidate
  return true
})

// Importer des fichiers PDF via dialogue système
ipcMain.handle('import-pdf-dialog', async (_event, targetFolderRel?: string) => {
  ensureDir(NOTES_DIR)
  const notesDir = NOTES_DIR
  const targetDir = activeTargetDir(targetFolderRel)

  console.log('[import-pdf-dialog] Opening dialog for targetDir:', targetDir)

  const result = await dialog.showOpenDialog({
    title: 'Importer des fichiers PDF',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Documents PDF (*.pdf)', extensions: ['pdf'] },
      { name: 'Tous les fichiers (*.*)', extensions: ['*'] }
    ]
  })
  console.log('[import-pdf-dialog] result:', result)

  if (result.canceled || result.filePaths.length === 0) {
    return []
  }

  const importedRelPaths: string[] = []
  for (const srcPath of result.filePaths) {
    const filename = path.basename(srcPath)
    let destPath = join(targetDir, filename)
    if (fs.existsSync(destPath)) {
      const ext = path.extname(filename)
      const base = path.basename(filename, ext)
      let counter = 1
      while (fs.existsSync(join(targetDir, `${base} (${counter})${ext}`))) {
        counter++
      }
      destPath = join(targetDir, `${base} (${counter})${ext}`)
    }
    copyFileAtomic(srcPath, destPath)
    const rel = path.relative(notesDir, destPath).replace(/\\/g, '/')
    importedRelPaths.push(rel)
  }

  return importedRelPaths
})

// Importer un fichier externe depuis son chemin absolu (drag & drop)
ipcMain.handle(
  'import-file-from-path',
  async (_event, srcPath: string, targetFolderRel?: string) => {
    ensureDir(NOTES_DIR)
    if (!fs.existsSync(srcPath)) return null

    const targetDir = activeTargetDir(targetFolderRel)

    const filename = path.basename(srcPath)
    let destPath = join(targetDir, filename)
    if (fs.existsSync(destPath)) {
      const ext = path.extname(filename)
      const base = path.basename(filename, ext)
      let counter = 1
      while (fs.existsSync(join(targetDir, `${base} (${counter})${ext}`))) {
        counter++
      }
      destPath = join(targetDir, `${base} (${counter})${ext}`)
    }

    copyFileAtomic(srcPath, destPath)
    return path.relative(NOTES_DIR, destPath).replace(/\\/g, '/')
  }
)

// Lire un fichier binaire (PDF) en Base64
ipcMain.handle('read-binary-file', (_event, relativePath: string) => {
  ensureDir(NOTES_DIR)
  const fullPath = notePath(relativePath)
  if (fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath).toString('base64')
  }
  return null
})

// Récupérer les annotations d'un PDF depuis son sidecar JSON
ipcMain.handle('get-pdf-annotations', (_event, pdfRelativePath: string): PdfAnnotation[] => {
  ensureDir(NOTES_DIR)
  const annotationsPath = `${notePath(pdfRelativePath)}.annotations.json`
  if (fs.existsSync(annotationsPath)) {
    try {
      const data = fs.readFileSync(annotationsPath, 'utf-8')
      const parsed = JSON.parse(data)
      return Array.isArray(parsed.annotations) ? parsed.annotations : []
    } catch (err) {
      console.warn(`[get-pdf-annotations] Erreur lecture ${annotationsPath}:`, err)
      return []
    }
  }
  return []
})

// Sauvegarder les annotations d'un PDF dans son sidecar JSON (écriture atomique)
ipcMain.handle(
  'save-pdf-annotations',
  (_event, pdfRelativePath: string, annotations: PdfAnnotation[]): boolean => {
    ensureDir(NOTES_DIR)
    const normRel = pdfRelativePath.replace(/\\/g, '/')
    const annotationsPath = `${notePath(normRel)}.annotations.json`
    const targetDir = path.dirname(annotationsPath)
    ensureDir(targetDir)

    const payload = {
      pdfFilePath: normRel,
      version: 1,
      updatedAt: new Date().toISOString(),
      annotations
    }

    try {
      writeFileAtomic(annotationsPath, JSON.stringify(payload, null, 2))
      return true
    } catch (err) {
      console.error(`[save-pdf-annotations] Erreur écriture ${annotationsPath}:`, err)
      return false
    }
  }
)

// Révéler le fichier dans l'explorateur Windows
ipcMain.handle('show-item-in-folder', (_event, relativePath: string) => {
  ensureDir(NOTES_DIR)
  // Simple affichage dans l'Explorateur : les dossiers internes (ex. .snippets depuis les réglages) sont permis
  const fullPath = notePath(relativePath, { allowInternal: true })
  if (fs.existsSync(fullPath)) {
    shell.showItemInFolder(fullPath)
    return true
  }
  return false
})

// Sauvegarder un PDF envoyé en Base64 depuis le webview (blob: URLs interceptées)
ipcMain.handle('save-pdf-base64', (_event, filename: string, base64: string) => {
  ensureDir(NOTES_DIR)
  const targetDir = activeTargetDir()
  const safeName = sanitizeDownloadName(filename)
  let destPath = join(targetDir, safeName)
  if (fs.existsSync(destPath)) {
    const ext = path.extname(safeName)
    const base = path.basename(safeName, ext)
    let c = 1
    while (fs.existsSync(join(targetDir, `${base} (${c})${ext}`))) c++
    destPath = join(targetDir, `${base} (${c})${ext}`)
  }
  const buf = Buffer.from(base64, 'base64')
  writeFileAtomic(destPath, buf)
  console.log('[save-pdf-base64] PDF sauvegardé:', destPath)
  return path.relative(NOTES_DIR, destPath).replace(/\\/g, '/')
})

// Sauvegarder un PDF depuis un ArrayBuffer (FileReader / input file)
ipcMain.handle(
  'save-pdf-binary',
  (_event, filename: string, buffer: ArrayBuffer | Uint8Array, targetFolderRel?: string) => {
    ensureDir(NOTES_DIR)
    const targetDir = activeTargetDir(targetFolderRel)
    const safeName = sanitizeDownloadName(filename)
    let destPath = join(targetDir, safeName)
    if (fs.existsSync(destPath)) {
      const ext = path.extname(safeName)
      const base = path.basename(safeName, ext)
      let c = 1
      while (fs.existsSync(join(targetDir, `${base} (${c})${ext}`))) c++
      destPath = join(targetDir, `${base} (${c})${ext}`)
    }
    const buf = Buffer.from(new Uint8Array(buffer))
    writeFileAtomic(destPath, buf)
    console.log('[save-pdf-binary] PDF sauvegardé:', destPath)
    return path.relative(NOTES_DIR, destPath).replace(/\\/g, '/')
  }
)

// Télécharger un PDF depuis une URL HTTP et le sauvegarder dans le dossier actif
ipcMain.handle('download-pdf-from-url', async (_event, url: string, filename: string) => {
  ensureDir(NOTES_DIR)
  // Refus levés hors du try : le renderer reçoit l'erreur au lieu d'un simple null
  assertWebUrl(url)
  const notesDir = NOTES_DIR
  const targetDir = activeTargetDir()
  try {
    const res = await safeFetch(url, { headers: { 'User-Agent': CHROME_UA } })
    if (!res.ok) return null
    const buf = res.body
    const safeName = sanitizeDownloadName(filename)
    let destPath = join(targetDir, safeName)
    if (fs.existsSync(destPath)) {
      const ext = path.extname(safeName)
      const base = path.basename(safeName, ext)
      let c = 1
      while (fs.existsSync(join(targetDir, `${base} (${c})${ext}`))) c++
      destPath = join(targetDir, `${base} (${c})${ext}`)
    }
    writeFileAtomic(destPath, buf)
    console.log('[download-pdf-from-url] PDF sauvegardé:', destPath)
    return path.relative(notesDir, destPath).replace(/\\/g, '/')
  } catch (err) {
    console.error('[download-pdf-from-url] Erreur:', err)
    return null
  }
})

// Ouvrir une session de connexion dans une fenêtre dédiée avec transfert automatique de la session
ipcMain.handle(
  'open-google-login',
  async (_event, service?: 'youtube' | 'claude' | 'default', customUrl?: string) => {
    console.log('[IPC open-google-login] Lancement fenêtre Google dédiée:', service, customUrl)
    return openGoogleLoginWindow(service || 'youtube', customUrl)
  }
)

// Forcer la synchronisation manuelle des cookies depuis Chrome
ipcMain.handle('sync-chrome-session', async (_event, service: 'youtube' | 'claude' = 'youtube') => {
  console.log('[IPC sync-chrome-session] Synchronisation demandée pour:', service)
  return syncCookiesFromBrowser(service)
})

// Importer manuellement des cookies (format JSON d'extensions comme Cookie-Editor ou chaîne d'en-tête)
ipcMain.handle(
  'import-cookies',
  async (_event, service: 'youtube' | 'claude', rawCookies: string) => {
    const targetSession = session.fromPartition('persist:claude')
    const defaultDomain = service === 'youtube' ? 'youtube.com' : 'claude.ai'
    const count = await applyCookiesToSession(targetSession, defaultDomain, rawCookies)
    console.log(`[IPC import-cookies] ${count} cookies importés pour ${service}`)
    if (count > 0 && globalMainWindow && !globalMainWindow.isDestroyed()) {
      globalMainWindow.webContents.send('google-login-success', service)
    }
    return count
  }
)

// Handlers IA Autonome
ipcMain.handle('ai-search-web', async (_event, query: string) => {
  return await searchWeb(query)
})

ipcMain.handle('ai-search-youtube', async (_event, query: string) => {
  return await searchYouTube(query)
})

ipcMain.handle('ai-ollama-status', async () => {
  return await getOllamaStatus()
})

ipcMain.handle('ai-ollama-chat', async (_event, messages: any[], tools: any[], model?: string) => {
  return await callOllamaChat(messages, tools, model)
})

// Handlers Agent ReAct Autonome
let activeAgentController: AbortController | null = null

ipcMain.handle('agent-run', async (event, params: AgentRunParams) => {
  if (activeAgentController) {
    activeAgentController.abort()
  }
  const controller = new AbortController()
  activeAgentController = controller

  const webContents = event.sender || globalMainWindow?.webContents

  let savedApiKey = ''
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'))
      if (cfg.ollamaApiKey) savedApiKey = cfg.ollamaApiKey
    }
  } catch (err) {
    console.error('[Main]', err)
  }

  // L'agent garde son coffre de départ, même si on en change pendant qu'il travaille
  const notesDir = NOTES_DIR
  const context = {
    notesDir,
    mainWindow: globalMainWindow,
    undoManager: undoManagerFor(notesDir),
    ollamaApiKey: params.ollamaApiKey || savedApiKey
  }

  try {
    const result = await runAgentLoop(
      params,
      context,
      (step) => {
        if (webContents && !webContents.isDestroyed() && notesDir === NOTES_DIR) {
          webContents.send('agent-step', step)
        }
      },
      controller.signal
    )
    return { success: true, result }
  } catch (err: any) {
    return { success: false, error: err.message }
  } finally {
    if (activeAgentController === controller) activeAgentController = null
  }
})

ipcMain.handle('agent-cancel', async () => {
  if (activeAgentController) {
    activeAgentController.abort()
    activeAgentController = null
    return true
  }
  return false
})

ipcMain.handle('agent-undo', async () => {
  const res = await undoManagerFor(NOTES_DIR).undoLast(NOTES_DIR)
  if (globalMainWindow && !globalMainWindow.isDestroyed()) {
    globalMainWindow.webContents.send('notes-updated')
  }
  return res
})

ipcMain.handle('agent-check-model', async (_event, modelName: string) => {
  return await checkOllamaModelAvailable(modelName)
})

// Handlers Copilote Inline IA (Ghostwriter Ollama)
ipcMain.handle('ai-ollama-inline-complete', async (_event, prompt: string, modelName?: string) => {
  return await callOllamaInlineCompletion(prompt, modelName)
})

// Handlers Time Travel / Historique de versions
ipcMain.handle('get-note-history', async (_event, relativePath: string) => {
  notePath(relativePath)
  return await getHistory(NOTES_DIR, relativePath)
})

ipcMain.handle(
  'get-history-version-content',
  async (_event, relativePath: string, versionId: string) => {
    notePath(relativePath)
    return await getVersionContent(NOTES_DIR, relativePath, versionId)
  }
)

ipcMain.handle('restore-note-version', async (_event, relativePath: string, versionId: string) => {
  const notesDir = NOTES_DIR
  const fullPath = notePath(relativePath)
  const content = await getVersionContent(notesDir, relativePath, versionId)
  if (content === null) throw new Error('Version introuvable')

  // État actuel conservé dans l'historique avant d'être remplacé (sans le délai de 90 s) : la
  // restauration reste réversible. Si cet instantané échoue, on ne restaure pas.
  if (fs.existsSync(fullPath)) {
    const current = fs.readFileSync(fullPath, 'utf-8')
    if (!(await ensureSnapshot(notesDir, relativePath, current))) {
      throw new Error(
        "Restauration annulée : l'état actuel de la note n'a pas pu être enregistré dans l'historique."
      )
    }
  }

  writeFileAtomic(fullPath, content, { preserveFormat: true })
  // L'éditeur reçoit ce contenu restauré comme nouvelle base
  noteFingerprints.recordFromDisk(fullPath)
  await ensureSnapshot(notesDir, relativePath, content)
  return content
})

// Thème partagé .theme/notes.css : réécrit (atomiquement) seulement s'il diffère du thème de l'app.
// Les notes créées avec /page s'y relient pour garder leur style hors de l'app.
function syncNotesTheme(): void {
  const target = join(NOTES_DIR, ...NOTES_THEME_FILE.split('/'))
  const expected = NOTES_THEME_HEADER + bundledThemeCss
  try {
    if (fs.existsSync(target) && fs.readFileSync(target, 'utf-8') === expected) return
    writeFileAtomic(target, expected)
  } catch (err) {
    console.error('[Thème] .theme/notes.css non écrit :', err)
  }
}

// Handler Exportateur Pro Multi-formats (PDF, Word docx, HTML autonome)
// Copie d'une note avec ses images et styles locaux intégrés (export Word, dessiné par l'interface)
ipcMain.handle('embed-note-assets', (event, html: unknown, relativePath: unknown) => {
  try {
    if (!isMainSender(event)) return { success: false, error: 'Fenêtre indisponible.' }
    if (typeof html !== 'string' || typeof relativePath !== 'string') {
      return { success: false, error: 'Demande invalide.' }
    }
    notePath(relativePath)
    const done = embedLocalAssets(stripNotesThemeLink(html), NOTES_DIR, relativePath)
    return { success: true, html: done.html, missing: done.missing, remoteImages: done.remote }
  } catch (err) {
    console.error('[Export]', err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
})

ipcMain.handle('export-note', async (_event, params: ExportNoteParams) => {
  // Thème de l'app embarqué dans l'export (un ancien .snippets/theme.css personnalisé reste prioritaire)
  let themeCss = bundledThemeCss
  try {
    const themePath = join(NOTES_DIR, '.snippets', 'theme.css')
    if (fs.existsSync(themePath)) {
      themeCss = fs.readFileSync(themePath, 'utf-8')
    }
  } catch (err) {
    console.error('[Export] Thème personnalisé illisible, thème de l’app utilisé :', err)
  }
  // Thème personnalisé sans règles « téléphone » : celles de l'app, pour que le fichier s'adapte quand même
  if (params.format === 'html' && !themeCss.includes(PHONE_MARKER)) {
    const phone = bundledThemeCss.indexOf(PHONE_MARKER)
    if (phone !== -1) themeCss += '\n' + bundledThemeCss.slice(phone)
  }
  // Le lien vers .theme/notes.css n'a pas de sens dans un fichier exporté (thème déjà embarqué)
  params = {
    ...params,
    content: stripNotesThemeLink(params.content),
    htmlRendered: params.htmlRendered
      ? stripNotesThemeLink(params.htmlRendered)
      : params.htmlRendered
  }

  const baseFileName =
    params.defaultFileName ||
    (params.title ? params.title.replace(/[^a-zA-Z0-9_\u00C0-\u017F\s-]/g, '').trim() : 'note')

  // Images et styles rangés à côté de la note écrits dans la copie (HTML, et page à imprimer en PDF)
  const rendered = params.htmlRendered || params.content
  let html = rendered
  let missing: string[] = []
  let remoteImages = 0
  if (params.format !== 'docx' && params.htmlRendered && typeof params.notePath === 'string') {
    try {
      const embedded = embedLocalAssets(rendered, NOTES_DIR, params.notePath)
      html = embedded.html
      missing = embedded.missing
      remoteImages = embedded.remote
    } catch (err) {
      console.error('[Export] Fichiers liés non intégrés', err)
    }
  }

  if (params.format === 'html') {
    const res = await exportToHtml(
      params.title,
      html,
      themeCss,
      `${baseFileName}.html`,
      typeof params.extraCss === 'string' ? params.extraCss : ''
    )
    return { ...res, missing, remoteImages }
  } else if (params.format === 'pdf') {
    const res = await exportToPdf(params.title, html, themeCss, `${baseFileName}.pdf`)
    // Les images en ligne sont dans le PDF : seules les absentes sont à signaler
    return { ...res, missing, remoteImages: 0 }
  } else if (params.format === 'docx') {
    return await exportToDocx(
      params.title,
      params.content,
      `${baseFileName}.docx`,
      params.docx
    )
  }

  return { success: false, error: 'Format non supporté' }
})

// Dossier de notes prêt à l'emploi (démarrage et changement de coffre). Temporaires d'écriture laissés par un
// arrêt brutal : supprimés s'ils sont identiques à l'original, sinon rangés dans .recovery/ (l'original n'est
// jamais touché)
function prepareNotesDir(): void {
  ensureDir(NOTES_DIR)
  const tempReport = cleanupTempFiles(NOTES_DIR)
  recoveredTempFiles = tempReport.recovered
  syncNotesTheme()
  if (tempReport.removed.length > 0 || tempReport.recovered.length > 0) {
    console.warn(
      `[AtomicWrite] ${tempReport.removed.length} temporaire(s) supprimé(s), ` +
        `${tempReport.recovered.length} rangé(s) dans .recovery :`,
      tempReport.recovered
    )
  }
}

app.whenReady().then(async () => {
  // Fenêtre « À propos » et métadonnées de l'app (auteur : src/shared/credits.ts)
  app.setAboutPanelOptions({
    applicationName: APP_NAME,
    applicationVersion: app.getVersion(),
    copyright: COPYRIGHT,
    authors: [AUTHOR],
    website: AUTHOR_GITHUB
  })
  console.log('MAIN: app.whenReady fired!')
  electronApp.setAppUserModelId('com.electron')
  app.userAgentFallback = CHROME_UA

  // Activer la configuration des cookies
  setupCookieSynchronization()

  prepareNotesDir()

  // Plus de protocole note-pdf : le JS d'une note (même dans un aperçu isolé) y lisait tout le coffre

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
    window.webContents.on('will-navigate', (_e, navUrl) => {
      const lower = navUrl.toLowerCase()
      if (
        lower.includes('accounts.google.') ||
        lower.includes('accounts.youtube.') ||
        lower.includes('signin')
      ) {
        window.webContents.setUserAgent(FIREFOX_UA)
      } else if (!lower.includes('google.') && !lower.includes('gstatic.')) {
        window.webContents.setUserAgent(CHROME_UA)
      }
    })
    window.webContents.on('did-navigate', (_e, navUrl) => {
      const lower = navUrl.toLowerCase()
      if (
        lower.includes('accounts.google.') ||
        lower.includes('accounts.youtube.') ||
        lower.includes('signin')
      ) {
        window.webContents.setUserAgent(FIREFOX_UA)
      } else if (!lower.includes('google.') && !lower.includes('gstatic.')) {
        window.webContents.setUserAgent(CHROME_UA)
      }
    })
  })

  console.log('MAIN: calling createWindow()...')
  createWindow()
  console.log('MAIN: createWindow() finished!')

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
