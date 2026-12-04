/// <reference types="vite/client" />
import type { SavedShape } from '../shared/noteShapes'
import { RenameOperationPlan } from '../shared/linkUpdater'
import { NoteTemplate, TemplateContext } from '../shared/sessionDetector'
import { PdfAnnotation } from '../shared/pdfAnnotations'
import type {
  CustomExtensionKind,
  InlineAiConfig,
  InlineCompletionRequest,
  InstalledExtension,
  LocalVscodeExtensionInfo
} from '../shared/vscodeExtensions'
import type { VaultInfo } from '../shared/vaults'

export type ExternalChangeReason = 'changed' | 'deleted' | 'unknown'

export type WriteNoteResult =
  | { success: true }
  | { success: false; error: string; code?: 'EXTERNAL_CHANGE'; reason?: ExternalChangeReason }

export interface TreeNode {
  id: string
  name: string
  relativePath: string
  type: 'file' | 'folder'
  children?: TreeNode[]
  mtime?: number
  birthtime?: number
  size?: number
}

export interface DeletedNote {
  trashId: string
  name: string
  deletedAt: number
}

interface CustomAPI {
  listMarkdownFiles: () => Promise<string[]>
  getNotesTree: () => Promise<TreeNode[]>
  createFolder: (parentRelativePath: string, folderName: string) => Promise<string | null>
  createNote: (
    parentRelativePath?: string,
    title?: string,
    templateType?: 'html' | 'md'
  ) => Promise<string>
  createSpecificNote: (title: string) => Promise<string>
  renameNote: (oldPath: string, newName: string) => Promise<string | null>
  moveItem: (sourceRelativePath: string, targetFolderRelativePath: string) => Promise<string | null>
  readNote: (relativePath: string) => Promise<string>
  /** Contenu d'une autre note HTML, sans changer la version suivie par l'éditeur. */
  peekNote: (
    relativePath: string
  ) => Promise<{ success: true; content: string } | { success: false; error: string }>
  // Sans force, refuse d'écraser une note modifiée, supprimée ou jamais lue (code EXTERNAL_CHANGE)
  writeNote: (
    relativePath: string,
    content: string,
    options?: { force?: boolean }
  ) => Promise<WriteNoteResult>
  deleteNote: (relativePath: string) => Promise<boolean>
  getDeletedNotes: () => Promise<DeletedNote[]>
  restoreDeletedNote: (trashId: string) => Promise<string | null>
  emptyTrash: () => Promise<boolean>
  deletePermanently: (trashId: string) => Promise<boolean>
  getConfig: () => Promise<Record<string, any>>
  saveConfig: (config: Record<string, any>) => Promise<boolean>
  createNoteWithContent: (fileName: string, content: string) => Promise<string>
  openInBrowser: (relativePath: string) => Promise<boolean>
  openExternalUrl: (url: string) => Promise<boolean>
  logPreviewRefusal: (
    type: string,
    reason: string
  ) => Promise<{ success: true; logged: boolean } | { success: false; error: string }>
  // Premier lancement : dossier de notes (relance l'app s'il change) et visite guidée
  windowControl: (
    action: 'minimize' | 'toggle-maximize' | 'close' | 'state'
  ) => Promise<{ success: true; maximized: boolean } | { success: false; error: string }>
  onWindowMaximized: (callback: (maximized: boolean) => void) => () => void
  getAppSetup: () => Promise<{
    success: true
    notesDir: string
    defaultNotesDir: string
    fromEnv: boolean
    onboardingDone: boolean
  }>
  chooseNotesFolder: () => Promise<
    { success: true; path: string } | { success: false; canceled?: boolean; error?: string }
  >
  finishAppSetup: (
    notesDir?: string
  ) => Promise<{ success: true } | { success: false; error: string; canceled?: boolean }>
  // Coffres-forts (changer de coffre recharge l'interface ; retirer ne supprime aucun fichier)
  listVaults: () => Promise<
    | {
        success: true
        fromEnv: boolean
        activeMissing: boolean
        activeVaultId: string
        vaults: VaultInfo[]
      }
    | { success: false; error: string }
  >
  pickVaultFolder: (
    mode: 'create' | 'open'
  ) => Promise<
    { success: true; path: string } | { success: false; canceled?: boolean; error?: string }
  >
  addVault: (request: {
    mode: 'create' | 'open'
    path: string
    name?: string
  }) => Promise<
    | { success: true; vault: { id: string; name: string; path: string }; alreadyListed: boolean }
    | { success: false; error: string }
  >
  switchVault: (
    id: string
  ) => Promise<{ success: true } | { success: false; error: string; canceled?: boolean }>
  removeVault: (id: string) => Promise<{ success: true } | { success: false; error: string }>
  renameVault: (
    id: string,
    name: string
  ) => Promise<{ success: true } | { success: false; error: string }>
  importPdfDialog: (targetFolder?: string) => Promise<string[]>
  importDroppedFile: (file: File, targetFolder?: string) => Promise<string | null>
  readBinaryFile: (relativePath: string) => Promise<string | null>
  showItemInFolder: (relativePath: string) => Promise<boolean>
  savePdfBase64: (filename: string, base64: string) => Promise<string | null>
  savePdfBinary: (
    filename: string,
    buffer: ArrayBuffer,
    targetFolder?: string
  ) => Promise<string | null>
  downloadPdfFromUrl: (url: string, filename: string) => Promise<string | null>
  onDownloadCompleted: (callback: (relPath: string, fileName: string) => void) => () => void
  getRecoveryReport: () => Promise<{ success: true; recovered: string[] }>
  setUnsavedChanges: (
    unsaved: boolean
  ) => Promise<{ success: true } | { success: false; error: string }>
  closeReady: (result: {
    success: boolean
    error?: string
  }) => Promise<{ success: true } | { success: false; error: string }>
  onBeforeClose: (callback: () => void) => () => void
  toggleFullscreen: () => Promise<boolean>
  setFullscreen: (flag: boolean) => Promise<boolean>
  isFullscreen: () => Promise<boolean>
  toggleMaximize: () => Promise<boolean>
  isMaximized: () => Promise<boolean>
  setActiveFolder: (folderPath: string) => Promise<boolean>
  onFullscreenChange: (callback: (isFullscreen: boolean) => void) => () => void
  onEscapePressed: (callback: () => void) => () => void
  onShortcutAction: (callback: (actionId: string) => void) => () => void
  setShortcutKeys: (
    combos: {
      actionId: string
      key: string
      ctrlKey: boolean
      shiftKey: boolean
      altKey: boolean
    }[]
  ) => Promise<{ success: true } | { success: false; error: string }>
  onNotesUpdated: (callback: () => void) => () => void
  openGoogleLogin: (
    service?: 'youtube' | 'claude' | 'default',
    customUrl?: string
  ) => Promise<boolean>
  syncChromeSession: (
    service?: 'youtube' | 'claude'
  ) => Promise<{ success: boolean; count: number }>
  importCookies: (service: 'youtube' | 'claude', rawCookies: string) => Promise<number>
  onGoogleLoginSuccess: (callback: (service?: string) => void) => () => void
  aiSearchWeb: (query: string) => Promise<Array<{ title: string; link: string; snippet: string }>>
  aiSearchYouTube: (
    query: string
  ) => Promise<
    Array<{
      videoId: string
      title: string
      channel: string
      duration: string
      thumbnail: string
      url: string
    }>
  >
  aiOllamaStatus: () => Promise<{ online: boolean; models: string[]; defaultModel: string | null }>
  aiOllamaChat: (messages: any[], tools: any[], model?: string) => Promise<any>
  agentRun: (params: {
    prompt: string
    model?: string
    numCtx?: number
    contextNotePath?: string
    contextNoteContent?: string
    attachments?: Array<{ name: string; text: string }>
    toolsEnabled?: boolean
    ollamaApiKey?: string
  }) => Promise<{ success: boolean; result?: string; error?: string }>
  agentCancel: () => Promise<boolean>
  agentUndo: () => Promise<{ success: boolean; message: string }>
  agentCheckModel: (modelName: string) => Promise<boolean>
  onAgentStep: (callback: (step: any) => void) => () => void
  getSnippets: () => Promise<{ snippets: any[]; trigger: string; error?: string }>
  saveSnippets: (content: string) => Promise<boolean>
  // « Mes formes » du coffre (.snippets/shapes.json)
  getNoteShapes: () => Promise<
    { success: true; shapes: SavedShape[] } | { success: false; error: string }
  >
  saveNoteShapes: (
    shapes: SavedShape[]
  ) => Promise<{ success: true; shapes: SavedShape[] } | { success: false; error: string }>
  onSnippetsUpdated: (callback: () => void) => () => void
  aiOllamaInlineComplete: (prompt: string, modelName?: string) => Promise<{ text: string }>
  getNoteHistory: (
    relativePath: string
  ) => Promise<
    Array<{ id: string; timestamp: number; dateFormatted: string; lineCount: number; size: number }>
  >
  getHistoryVersionContent: (relativePath: string, versionId: string) => Promise<string | null>
  restoreNoteVersion: (relativePath: string, versionId: string) => Promise<string>
  exportNote: (params: {
    format: 'html' | 'pdf' | 'docx'
    title: string
    content: string
    htmlRendered?: string
    defaultFileName?: string
    notePath?: string
    extraCss?: string
    docx?: unknown
  }) => Promise<{
    success: boolean
    filePath?: string
    error?: string
    /** Fichiers demandés par la note et non trouvés (export HTML et PDF). */
    missing?: string[]
    /** Images prises sur internet, restées des liens (export HTML). */
    remoteImages?: number
  }>
  // Copie d'une note avec ses images et styles locaux intégrés (export Word)
  embedNoteAssets: (
    html: string,
    relativePath: string
  ) => Promise<
    | { success: true; html: string; missing: string[]; remoteImages: number }
    | { success: false; error: string }
  >
  prepareRenameOrMove: (
    oldRelativePath: string,
    newTarget: string,
    isFolder: boolean,
    isMove: boolean
  ) => Promise<RenameOperationPlan>
  applyRenameOrMove: (
    plan: RenameOperationPlan
  ) => Promise<{ success: boolean; operationId?: string; newPath: string; error?: string }>
  undoRenameOrMove: (
    operationId?: string
  ) => Promise<{ success: boolean; restoredPath?: string; fromPath?: string; error?: string }>
  getTemplates: () => Promise<NoteTemplate[]>
  createNoteFromTemplate: (params: {
    folderPath: string
    fileName: string
    templateFileName?: string
    context?: TemplateContext
  }) => Promise<{ success: boolean; relativePath: string; error?: string }>
  getPdfAnnotations: (pdfRelativePath: string) => Promise<PdfAnnotation[]>
  savePdfAnnotations: (pdfRelativePath: string, annotations: PdfAnnotation[]) => Promise<boolean>
  getInlineAiConfig: () => Promise<InlineAiConfig>
  saveInlineAiConfig: (patch: Partial<InlineAiConfig>) => Promise<InlineAiConfig>
  aiInlineComplete: (req: InlineCompletionRequest) => Promise<{ text: string; error?: string }>
  copilotLspStatus: () => Promise<{
    status: string
    user?: string
    userCode?: string
    verificationUri?: string
    error?: string
  }>
  copilotLspSignIn: () => Promise<{
    status: string
    user?: string
    userCode?: string
    verificationUri?: string
    error?: string
  }>
  copilotLspConfirm: (userCode: string) => Promise<{ status: string; user?: string; error?: string }>
  copilotLspSignOut: () => Promise<{ status: string; error?: string }>
  listExtensions: () => Promise<InstalledExtension[]>
  scanVscodeExtensions: () => Promise<LocalVscodeExtensionInfo[]>
  importVsixDialog: () => Promise<{ canceled: boolean; extension?: InstalledExtension; error?: string }>
  importExtensionFolderDialog: () => Promise<{
    canceled: boolean
    extension?: InstalledExtension
    error?: string
  }>
  importVscodeFolder: (
    folderPath: string
  ) => Promise<{ extension?: InstalledExtension; error?: string }>
  toggleExtension: (id: string, enabled: boolean) => Promise<boolean>
  deleteExtension: (id: string) => Promise<boolean>
  createCustomExtension: (input: {
    name: string
    description: string
    kind: CustomExtensionKind
    payload: string
  }) => Promise<InstalledExtension>
}

declare global {
  interface Window {
    api: CustomAPI
  }
}
