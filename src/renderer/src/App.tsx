/*! NOTE-APP — © 2026 4URE1 — https://github.com/4ure1 — Licence MIT. */
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import Sidebar from '@renderer/components/Sidebar'
import EditorHeader from '@renderer/components/EditorHeader'
import PdfViewer from '@renderer/components/PdfViewer'
import WorkflowView from '@renderer/components/WorkflowView'
import {
  removeColumn as removeWorkflowColumn,
  sanitizeColumns,
  sanitizeStatuses,
  setNoteStatus,
  type WorkflowColumn,
  type WorkflowStatuses
} from '../../shared/workflow'
import YouTubeWorkspace from '@renderer/components/YouTubeWorkspace'
import MDEditor from '@uiw/react-md-editor'
import { modernCommands } from '@renderer/components/editorCommands'
import CodeWorkspace, {
  prepareHtmlPreview,
  PREVIEW_LOADING_SRCDOC
} from '@renderer/components/CodeWorkspace'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import wikiLinkPlugin from 'remark-wiki-link'
import { TreeNode, DeletedNote } from './types'
import {
  getFileIcon,
  DownloadIcon,
  MessageSquareIcon,
  SendIcon,
  ClaudeIcon,
  ChatGPTIcon,
  GeminiIcon,
  OfflineHtmlIcon,
  RotateCwIcon,
  HomeIcon,
  TrashIcon,
  FolderIcon,
  SparklesIcon,
  ZoomInIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  OutlineIcon,
  AlertIcon,
  XIcon,
  MoonIcon
} from '@renderer/components/Icons'
import AutonomousAgentWorkspace from './components/AutonomousAgentWorkspace'
import { askConfirm, ConfirmHost } from './components/ConfirmDialog'
import { VaultPickerScreen } from './components/VaultSwitcher'
import Modal from './components/Modal'
import defaultSnippetsJson from '@renderer/assets/snippets.default.json'
import { Snippet } from './types/snippets'
import { expandSnippet, filterSnippets, SnippetSession } from './utils/snippetEngine'
import { generateDynamicSnippets } from './utils/dynamicSnippets'
import { SnippetPalette } from './components/SnippetPalette'
import { SettingsModal } from './components/SettingsModal'
import { ExtensionsModal } from './components/ExtensionsModal'
import NoteStatusBar, { type SaveStatus } from './components/NoteStatusBar'
import TitleBar from './components/TitleBar'
import { countWords } from '../../shared/wordCount'
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  formatShortcut as formatShortcutLabel,
  matchShortcut,
  mergeShortcuts,
  needsModifier,
  remoteCombos,
  type ShortcutMapping
} from '../../shared/shortcuts'
import WelcomeTour from './components/WelcomeTour'
import { HistoryModal } from './components/HistoryModal'
import { ExportModal } from './components/ExportModal'
import LinkRenameModal from './components/LinkRenameModal'
import OutlinePanel, { OutlinePosition } from './components/OutlinePanel'
import NewSessionModal from './components/NewSessionModal'
import { extractOutline, OutlineHeading, slugifyHeading } from './utils/outlineExtractor'
import { detectNextSession, SessionSuggestion, NoteTemplate } from './utils/sessionDetector'
import { RenameOperationPlan } from './utils/linkUpdater'
import { highlightAllCodeBlocksInHtml } from './utils/codeHighlighter'
import { describeExportGaps, exportCopyOf, exportExtraCss } from './utils/exportCopy'
import { InsertFrame } from './components/InsertBar'
import {
  closeInsertMenu,
  setInsertBarFullscreen,
  toggleInsertBar,
  useInsertBar
} from './utils/insertBar'
import { parsePdfHref, resolveVaultLinkPath } from './utils/pdfLink'
import { decideNoteSave, shouldConfirmLeavingNote, previewMatchesNote } from './utils/noteSaveGuard'
import {
  remapMovedPath,
  remapMovedPaths,
  remapMovedKeys,
  isInsideRemovedPath,
  withoutRemovedPaths
} from './utils/movedPath'
import UnreadableNotePanel from './components/UnreadableNotePanel'
import ExternalChangeBar, { ExternalChangeReason } from './components/ExternalChangeBar'
import { copyNoteName } from './utils/copyNoteName'
import { previewThemeMessage } from './utils/appTheme'
import { previewKeepsEscape } from './utils/previewBusy'
import { answerPreviewInlineRequest } from './utils/previewInlineAnswer'
import SideBySidePanel from './components/SideBySidePanel'
import { insertQuoteIntoNoteContent } from './utils/pdfAnnotations'
import { parseYouTubeLink, type YouTubeVideo } from './utils/youtubeLink'
import { acceptsDrag, dropZoneAt, type DropZone } from './utils/dropZone'
import {
  addSideTab,
  closeSideTab,
  EMPTY_SIDE_TABS,
  remapSideTabs,
  replaceActiveFile,
  stepSideTab,
  type SideTabs
} from './utils/sideTabs'
import { markdownToHtml } from './utils/markdownHtml'
import { renderSingleTexToSvg } from './utils/exportMath'
import { ChartBuilderModal } from './components/ChartBuilderModal'
import { inferChartSpecFromTableHtml, renderChartFigureHtml, type ChartSpec } from './utils/statsChart'
import { formatRelativeDate } from './utils/relativeDate'
import getCaretCoordinates from 'textarea-caret'
import { describeApiError, isAccessDenied, notifyApiError, ensureSuccess } from './utils/apiError'
import { frameShowsFile, PREVIEW_FRAME_ATTR, receivePreviewMessage } from './utils/previewMessages'

// TypeScript definition to support non-standard webview tag in JSX
declare global {
  namespace JSX {
    interface IntrinsicElements {
      webview: React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLWebViewElement>,
        HTMLWebViewElement
      > & {
        src?: string
        id?: string
        ref?: React.RefObject<any> | ((el: any) => void)
        style?: React.CSSProperties
        allowpopups?: string | boolean
        partition?: string
        useragent?: string
      }
    }
  }
}

// Raccourcis : registre unique (src/shared/shortcuts.ts), partagé avec l'aperçu et le main
const SHORTCUT_ACTION_LABELS: Record<string, string> = Object.fromEntries(
  SHORTCUT_ACTIONS.map((a) => [a.id, a.label])
)

const AI_SPY_SCRIPT = `(function() {
if (window.__aiSpyInjected) return;
window.__aiSpyInjected = true;

// Inject custom minimalist scrollbars to match the app
const style = document.createElement('style');
style.textContent = \`
  ::-webkit-scrollbar { width: 5px !important; height: 5px !important; background-color: transparent !important; }
  ::-webkit-scrollbar-track { background: transparent !important; }
  ::-webkit-scrollbar-thumb { background-color: rgba(255, 255, 255, 0.2) !important; border-radius: 9999px !important; border: none !important; }
  ::-webkit-scrollbar-thumb:hover { background-color: rgba(255, 255, 255, 0.45) !important; }
  ::-webkit-scrollbar-button { display: none !important; width: 0 !important; height: 0 !important; }
  ::-webkit-scrollbar-corner { background: transparent !important; }
\`;
document.head.appendChild(style);

// ── Intercepteur PDF downloads (laisse passer le téléchargement natif) ───
(function() {
  document.addEventListener('click', function(e) {
    const a = e.target && e.target.closest ? e.target.closest('a[download], a[href*=".pdf"]') : null;
    if (!a) return;
    const href = a.getAttribute('href') || '';
    const fname = a.getAttribute('download') || decodeURIComponent(href.split('/').pop()?.split('?')[0] || 'document.pdf');
    const safeName = fname.toLowerCase().endsWith('.pdf') ? fname : fname + '.pdf';
    console.log(JSON.stringify({ type: 'PDF_CLICK', filename: safeName, href: href.substring(0, 100) }));
  }, true);
})();

function scanCodeBlocks() {
  document.querySelectorAll('pre').forEach(pre => {
    if (pre.querySelector('.nf-save-btn') || !pre.querySelector('code')) return;
    
    if (window.getComputedStyle(pre).position === 'static') {
      pre.style.position = 'relative';
    }
    
    const btn = document.createElement('button');
    btn.className = 'nf-save-btn';
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg> <span style="font-size:12px;margin-left:6px;font-weight:500;">Sauvegarder</span>';
    btn.style.cssText = 'position:absolute;bottom:8px;right:8px;padding:4px 8px;background:rgba(255,255,255,0.03);color:#a1a1aa;border:1px solid rgba(255,255,255,0.05);border-radius:4px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;display:flex;align-items:center;cursor:pointer;z-index:9999;transition:all 0.2s ease;opacity:0.4;backdrop-filter:blur(4px);';
    
    btn.onmouseover = () => {
      btn.style.opacity = '1';
      btn.style.backgroundColor = 'rgba(255,255,255,0.1)';
      btn.style.borderColor = 'rgba(255,255,255,0.1)';
      btn.style.color = '#fff';
    };
    btn.onmouseout = () => {
      btn.style.opacity = '0.4';
      btn.style.backgroundColor = 'rgba(255,255,255,0.03)';
      btn.style.borderColor = 'rgba(255,255,255,0.05)';
      btn.style.color = '#a1a1aa';
    };
    
    btn.addEventListener('click', function(e) {
      e.preventDefault(); e.stopPropagation();
      const codeEl = pre.querySelector('code');
      const rawCode = (codeEl ? codeEl.textContent : pre.textContent || '').trim();
      const langMatch = codeEl ? (codeEl.className || '').match(/language-([a-zA-Z0-9]+)/) : null;
      console.log(JSON.stringify({ type: 'CLAUDE_CODE_SAVE', code: rawCode, language: langMatch ? langMatch[1] : 'text' }));
      
      const originalHtml = btn.innerHTML;
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> <span style="font-size:12px;margin-left:6px;color:#4ade80;font-weight:500;">Sauvegardé</span>';
      setTimeout(() => { 
        btn.innerHTML = originalHtml; 
      }, 2500);
    });
    
    pre.appendChild(btn);
  });
}

scanCodeBlocks();

// Debounced observer to prevent high CPU or React DOM collisions
let scanTimer = null;
const observer = new MutationObserver((mutations) => {
  let shouldScan = false;
  for (const m of mutations) {
    if (m.addedNodes.length > 0) {
      for (const node of m.addedNodes) {
        if (node.nodeType === 1 && !node.classList?.contains('nf-save-btn')) {
          shouldScan = true;
          break;
        }
      }
    }
    if (shouldScan) break;
  }
  if (!shouldScan) return;
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(scanCodeBlocks, 800);
});

observer.observe(document.body, { childList: true, subtree: true });
console.log(JSON.stringify({ type: 'SPY_ACTIVE' }));
})()`

function App() {
  const [selectedFiles, setSelectedFiles] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('app_last_selected_files')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch (err) {
      console.debug('[App]', err)
    }
    return []
  })

  useEffect(() => {
    try {
      if (selectedFiles.length > 0) {
        localStorage.setItem('app_last_selected_files', JSON.stringify(selectedFiles))
      }
    } catch (err) {
      console.debug('[App]', err)
    }
  }, [selectedFiles])

  const [fileContent, setFileContent] = useState<string>('')
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [files, setFiles] = useState<string[]>([])
  const [treeNodes, setTreeNodes] = useState<TreeNode[]>([])
  const [favorites, setFavorites] = useState<string[]>([])
  const [deletedNotes, setDeletedNotes] = useState<DeletedNote[]>([])
  const [activeView, setActiveView] = useState<
    'all' | 'drafts' | 'deleted' | 'workflow' | 'recent' | 'youtube'
  >(() => {
    try {
      const saved = localStorage.getItem('app_last_active_view')
      if (saved && ['all', 'drafts', 'deleted', 'workflow', 'recent', 'youtube'].includes(saved)) {
        return saved as any
      }
    } catch (err) {
      console.debug('[App]', err)
    }
    return 'all'
  })

  useEffect(() => {
    try {
      localStorage.setItem('app_last_active_view', activeView)
    } catch (err) {
      console.debug('[App]', err)
    }
  }, [activeView])

  const [hasOpenedYouTube, setHasOpenedYouTube] = useState(() => {
    try {
      const savedView = localStorage.getItem('app_last_active_view')
      if (savedView === 'youtube') return true
      const saved = localStorage.getItem('youtube_open_tabs')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return true
      }
    } catch (err) {
      console.debug('[App]', err)
    }
    return false
  })

  useEffect(() => {
    if (activeView === 'youtube') {
      setHasOpenedYouTube(true)
    }
  }, [activeView])
  // Tableau : colonnes et statuts des notes suivies, enregistrés dans .config.json (src/shared/workflow.ts)
  const [workflowColumns, setWorkflowColumns] = useState<WorkflowColumn[]>(() =>
    sanitizeColumns(undefined)
  )
  const [noteWorkflowStatuses, setNoteWorkflowStatuses] = useState<WorkflowStatuses>({})
  const workflowMigratedRef = useRef(false)

  const saveWorkflow = (patch: {
    workflowColumns?: WorkflowColumn[]
    workflowStatuses?: WorkflowStatuses
  }): void => {
    window.api.saveConfig(patch).catch((err) => notifyApiError('Tableau', err))
  }

  const handleUpdateWorkflowStatus = (file: string, columnId: string | null): void => {
    const next = setNoteStatus(noteWorkflowStatuses, file, columnId)
    setNoteWorkflowStatuses(next)
    saveWorkflow({ workflowStatuses: next })
  }

  const handleChangeWorkflowColumns = (columns: WorkflowColumn[]): void => {
    setWorkflowColumns(columns)
    saveWorkflow({ workflowColumns: columns })
  }

  const handleRemoveWorkflowColumn = (columnId: string): void => {
    const res = removeWorkflowColumn(workflowColumns, noteWorkflowStatuses, columnId)
    setWorkflowColumns(res.columns)
    setNoteWorkflowStatuses(res.statuses)
    saveWorkflow({ workflowColumns: res.columns, workflowStatuses: res.statuses })
  }

  const [noteTags, setNoteTags] = useState<Record<string, string[]>>({})
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [fullscreenChartModal, setFullscreenChartModal] = useState<{
    open: boolean
    initialSpec?: Partial<ChartSpec> | null
    editId?: string
  }>({ open: false })
  const [searchFilter, setSearchFilter] = useState('')
  const [editorMode, setEditorMode] = useState<'preview' | 'live' | 'edit'>('live')
  // Mode lecture : aperçu seul, non modifiable, sans barre d'insertion (Ctrl+Maj+M), gardé d'une session à l'autre
  const [readerMode, setReaderMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nf_reader_mode') === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('nf_reader_mode', readerMode ? '1' : '0')
    } catch (err) {
      console.debug('[Lecture]', err)
    }
  }, [readerMode])

  // Autocomplete state
  const [autocompleteVisible, setAutocompleteVisible] = useState(false)
  const [autocompleteQuery, setAutocompleteQuery] = useState('')
  const [cursorPos, setCursorPos] = useState<number>(0)

  // Snippets system state (Obsidian style)
  const [snippets, setSnippets] = useState<Snippet[]>(
    (defaultSnippetsJson.snippets as Snippet[]) || []
  )
  const [snippetError, setSnippetError] = useState<string | null>(null)
  const [isSnippetPaletteOpen, setIsSnippetPaletteOpen] = useState(false)
  const [snippetPalettePos, setSnippetPalettePos] = useState<{ top: number; left: number } | null>(
    null
  )
  const [snippetQuery, setSnippetQuery] = useState('')
  const [snippetSelectedIndex, setSnippetSelectedIndex] = useState(0)
  const activeSnippetSessionRef = useRef<SnippetSession | null>(null)

  // Fonctionnalités avancées : Focus Zen, Typewriter, Copilote IA, Time Travel, Export
  const [isZenMode, setIsZenMode] = useState(false)
  const [isTypewriterMode, setIsTypewriterMode] = useState(false)
  const [isCopilotEnabled, setIsCopilotEnabled] = useState(() => {
    try {
      return localStorage.getItem('copilot_enabled') !== 'false'
    } catch {
      return true
    }
  })
  // Lu par l'écouteur des messages du plein écran (installé une fois)
  const isCopilotEnabledRef = useRef(isCopilotEnabled)
  isCopilotEnabledRef.current = isCopilotEnabled
  // Un seul réglage pour les suggestions en ligne : celui de la fenêtre Extensions (enregistré par le
  // main). Le bouton de la barre le suit ; avant, deux interrupteurs séparés pouvaient se contredire.
  useEffect(() => {
    const apply = (enabled: boolean): void => {
      setIsCopilotEnabled(enabled)
      try {
        localStorage.setItem('copilot_enabled', String(enabled))
      } catch (err) {
        console.debug('[App]', err)
      }
    }
    window.api
      ?.getInlineAiConfig?.()
      .then((cfg) => apply(cfg.enabled))
      .catch((err: unknown) => console.error('[Suggestions]', err))
    const onChanged = (e: Event): void => apply(!!(e as CustomEvent<boolean>).detail)
    window.addEventListener('nf-inline-ai-enabled', onChanged)
    return () => window.removeEventListener('nf-inline-ai-enabled', onChanged)
  }, [])
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [pendingRenamePlan, setPendingRenamePlan] = useState<RenameOperationPlan | null>(null)
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false)
  const [isApplyingRename, setIsApplyingRename] = useState(false)
  const [undoRenameBanner, setUndoRenameBanner] = useState<{
    operationId: string
    message: string
    targetPath: string
  } | null>(null)
  const undoBannerTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Plan du document (Outline)
  const [isOutlineOpen, setIsOutlineOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('note_app_outline_open') === 'true'
    } catch {
      return false
    }
  })
  const [outlinePosition, setOutlinePosition] = useState<OutlinePosition>(() => {
    try {
      return (localStorage.getItem('note_app_outline_position') as OutlinePosition) || 'right'
    } catch {
      return 'right'
    }
  })
  const [headings, setHeadings] = useState<OutlineHeading[]>([])
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null)
  const [targetHeading, setTargetHeading] = useState<
    (OutlineHeading & { timestamp: number }) | null
  >(null)

  const handleToggleOutline = useCallback(() => {
    setIsOutlineOpen((prev) => {
      const next = !prev
      try {
        localStorage.setItem('note_app_outline_open', String(next))
      } catch (err) {
        console.debug('[App]', err)
      }
      return next
    })
  }, [])

  const handleChangeOutlinePosition = useCallback((pos: OutlinePosition) => {
    setOutlinePosition(pos)
    try {
      localStorage.setItem('note_app_outline_position', pos)
    } catch (err) {
      console.debug('[App]', err)
    }
  }, [])

  // Modèles de cours & Nouvelle séance
  const [isNewSessionModalOpen, setIsNewSessionModalOpen] = useState(false)
  const [newSessionTargetFolder, setNewSessionTargetFolder] = useState('')
  const [newSessionSuggestion, setNewSessionSuggestion] = useState<SessionSuggestion | null>(null)
  const [availableTemplates, setAvailableTemplates] = useState<NoteTemplate[]>([])
  const [isSubmittingNewSession, setIsSubmittingNewSession] = useState(false)

  // Navigation & Annotations PDF
  const [targetPdfPage, setTargetPdfPage] = useState<number | undefined>(undefined)
  const [lastActiveNote, setLastActiveNote] = useState<string | null>(null)

  // AI integration states
  type AIProvider = 'agent' | 'claude' | 'chatgpt' | 'gemini'
  const [activeAI, setActiveAI] = useState<AIProvider>(() => {
    try {
      const saved = localStorage.getItem('selected_ai_provider') as AIProvider
      if (saved === 'agent' || saved === 'chatgpt' || saved === 'gemini' || saved === 'claude')
        return saved
    } catch (err) {
      console.debug('[App]', err)
    }
    return 'claude'
  })

  // Synchronisation systématique de l'IA active dans localStorage pour persister entre chaque session
  useEffect(() => {
    try {
      localStorage.setItem('selected_ai_provider', activeAI)
    } catch (err) {
      console.debug('[App]', err)
    }
  }, [activeAI])

  const handleSelectAI = (ai: AIProvider) => {
    setActiveAI(ai)
    try {
      localStorage.setItem('selected_ai_provider', ai)
    } catch (err) {
      console.debug('[App]', err)
    }
    setShowAIWorkspace(true)
  }
  const [spyActive, setSpyActive] = useState(false)
  const [showAIWorkspace, setShowAIWorkspace] = useState(() => {
    try {
      return localStorage.getItem('show_ai_workspace') === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('show_ai_workspace', String(showAIWorkspace))
    } catch (err) {
      console.debug('[App]', err)
    }
  }, [showAIWorkspace])
  const claudeWebviewRef = useRef<any>(null)
  const chatgptWebviewRef = useRef<any>(null)
  const geminiWebviewRef = useRef<any>(null)

  const getActiveWebview = () => {
    if (activeAI === 'claude') return claudeWebviewRef.current
    if (activeAI === 'chatgpt') return chatgptWebviewRef.current
    return geminiWebviewRef.current
  }

  const webviewRef = {
    get current() {
      return getActiveWebview()
    }
  }
  const [aiWidth, setAiWidth] = useState<number>(() => {
    const saved = localStorage.getItem('claude_panel_width')
    return saved ? Math.max(380, parseInt(saved, 10)) : 460
  })
  const aiWidthRef = useRef(aiWidth)
  aiWidthRef.current = aiWidth
  const [isResizing, setIsResizing] = useState(false)

  // Sidebar resize & collapse states
  const [sidebarWidth, setSidebarWidth] = useState<number>(260)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isSidebarResizing, setIsSidebarResizing] = useState(false)
  const sidebarDragging = useRef(false)

  // Note editing & settings states
  const [editingFile, setEditingFile] = useState<string | null>(null)
  const [editValue, setEditValue] = useState<string>('')
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isExtensionsOpen, setIsExtensionsOpen] = useState(false)
  // Visite guidée et choix du dossier de notes : au premier lancement (réglage onboardingDone, rangé hors
  // des notes par le main), puis à la demande (bouton des Paramètres, événement « nf-open-tour »)
  const [isTourOpen, setIsTourOpen] = useState(false)
  useEffect(() => {
    let cancelled = false
    window.api
      .getAppSetup()
      .then((setup) => {
        if (!cancelled && !setup.onboardingDone) setIsTourOpen(true)
      })
      .catch((err: unknown) => console.error('[WelcomeTour]', err))
    const open = (): void => setIsTourOpen(true)
    window.addEventListener('nf-open-tour', open)
    return () => {
      cancelled = true
      window.removeEventListener('nf-open-tour', open)
    }
  }, [])
  const closeTour = async (notesDir?: string): Promise<void> => {
    setIsTourOpen(false)
    try {
      // Nouveau dossier de notes : l'interface se recharge dessus, la saisie en attente est écrite avant
      if (notesDir) await flushPendingSave()
      const res = await window.api.finishAppSetup(notesDir)
      if (!res.success && !res.canceled) {
        notifyApiError('Dossier de notes', new Error(res.error))
      }
    } catch (err) {
      notifyApiError('Visite guidée', err)
    }
  }
  const [notesToDelete, setNotesToDelete] = useState<string[]>([])

  // Zoom state
  const [zoomLevel, setZoomLevel] = useState<number>(100)
  const [showZoomIndicator, setShowZoomIndicator] = useState(false)
  const editorContainerRef = useRef<HTMLDivElement>(null)
  const markdownEditorContainerRef = useRef<HTMLDivElement>(null)
  const fullscreenMarkdownRef = useRef<HTMLDivElement>(null)
  const fullscreenHtmlIframeRef = useRef<HTMLIFrameElement>(null)
  const lastFullscreenMutationTimeRef = useRef<number>(0)
  const lastFullscreenEmittedHtmlRef = useRef<string>('')
  const lastFullscreenSrcDocRef = useRef<string>('')
  // Note pour laquelle l'aperçu plein écran affiché a été construit
  const fullscreenSrcDocFileRef = useRef<string | null>(null)

  const getMarkdownScrollElement = (container: HTMLElement | null) => {
    if (!container) return null
    return (
      container.querySelector<HTMLElement>('.w-md-editor-preview') ||
      container.querySelector<HTMLElement>('.w-md-editor-text-input') ||
      container.querySelector<HTMLElement>('.w-md-editor-text') ||
      container.querySelector<HTMLElement>('textarea') ||
      container.querySelector<HTMLElement>('.w-md-editor-content')
    )
  }

  const [shortcuts, setShortcuts] = useState<ShortcutMapping[]>(() => {
    try {
      return mergeShortcuts(JSON.parse(localStorage.getItem('note-app-shortcuts') || 'null'))
    } catch (err) {
      console.error('[Raccourcis]', err)
      return mergeShortcuts(null)
    }
  })
  const shortcutsRef = useRef(shortcuts)
  shortcutsRef.current = shortcuts
  const [recordingUuid, setRecordingUuid] = useState<string | null>(null)

  // Claude Save Modal states
  const [codeToSave, setCodeToSave] = useState<{ code: string; language: string } | null>(null)
  const [saveActionType, setSaveActionType] = useState<'new' | 'append'>('new')
  const [newFileName, setNewFileName] = useState<string>('')
  const [selectedExistingFile, setSelectedExistingFile] = useState<string>('')
  const [saveAsCodeBlock, setSaveAsCodeBlock] = useState<boolean>(true)

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const activeLoadedFileRef = useRef<string | null>(null)
  const fileContentRef = useRef<string>('')
  // Contenu connu identique au disque pour la note ouverte (lu ou enregistré par l'app)
  const savedContentRef = useRef<{ file: string | null; content: string }>({
    file: null,
    content: ''
  })
  const unsavedReportedRef = useRef(false)
  const lastSaveErrorRef = useRef<string | null>(null)
  // Lecture de la note ouverte échouée : éditeur remplacé par un panneau, aucune écriture possible
  const [noteLoadError, setNoteLoadError] = useState<{ file: string; message: string } | null>(null)
  // Note dont le contenu de l'éditeur est issu (lecture terminée) : l'aperçu ne s'affiche et ne
  // s'enregistre que pour elle (previewMatchesNote)
  const [loadedContentFile, setLoadedContentFile] = useState<string | null>(null)
  const [isRetryingNoteLoad, setIsRetryingNoteLoad] = useState(false)
  // Note modifiée, supprimée ou jamais lue côté disque : rien n'est écrit tant que l'utilisateur n'a
  // pas choisi dans la barre de conflit (la ref sert aux callbacks et minuteurs)
  const [noteConflict, setNoteConflict] = useState<{
    file: string
    reason: ExternalChangeReason
    message: string
  } | null>(null)
  const noteConflictRef = useRef<typeof noteConflict>(null)
  const showNoteConflict = (conflict: typeof noteConflict): void => {
    noteConflictRef.current = conflict
    setNoteConflict(conflict)
  }
  const [isResolvingConflict, setIsResolvingConflict] = useState(false)

  // ── Side-by-side panel ──────────────────────────────────────────────────────
  // Onglets de droite : PDF, notes, vidéos YouTube déposés l'un sur l'autre (src/shared/sideTabs.ts)
  const [sideTabs, setSideTabs] = useState<SideTabs>(EMPTY_SIDE_TABS)
  const activeSideTab = sideTabs.tabs[sideTabs.active]
  const sideBySideFile = activeSideTab && activeSideTab.kind === 'file' ? activeSideTab.path : null
  const [sideBySideRatio, setSideBySideRatio] = useState(50)
  const [isSideBySideDragging, setIsSideBySideDragging] = useState(false)

  const fetchFiles = async () => {
    try {
      const [tree, flat, config, deleted] = await Promise.all([
        window.api.getNotesTree(),
        window.api.listMarkdownFiles(),
        window.api.getConfig(),
        window.api.getDeletedNotes()
      ])
      setTreeNodes(tree || [])
      setFiles(flat || [])
      if (config?.favorites && Array.isArray(config.favorites)) {
        setFavorites(config.favorites)
      }
      if (config?.tags && typeof config.tags === 'object') {
        setNoteTags(config.tags)
      }
      if (config) {
        const columns = sanitizeColumns(config.workflowColumns)
        setWorkflowColumns((prev) =>
          JSON.stringify(prev) === JSON.stringify(columns) ? prev : columns
        )
        if (config.workflowStatuses !== undefined) {
          // Déjà repris : l'ancien stockage local ne doit jamais être recopié dans un autre coffre
          localStorage.removeItem('note_workflow_statuses')
          const statuses = sanitizeStatuses(config.workflowStatuses, columns)
          setNoteWorkflowStatuses((prev) =>
            JSON.stringify(prev) === JSON.stringify(statuses) ? prev : statuses
          )
        } else if (!workflowMigratedRef.current) {
          // Reprise unique des statuts gardés autrefois dans le stockage local de la fenêtre
          workflowMigratedRef.current = true
          let legacy: unknown = null
          try {
            legacy = JSON.parse(localStorage.getItem('note_workflow_statuses') || 'null')
          } catch (err) {
            console.error('[Tableau]', err)
          }
          const statuses = sanitizeStatuses(legacy, columns)
          setNoteWorkflowStatuses(statuses)
          if (Object.keys(statuses).length > 0) {
            window.api
              .saveConfig({ workflowStatuses: statuses })
              .then(() => localStorage.removeItem('note_workflow_statuses'))
              .catch((err) => notifyApiError('Tableau', err))
          }
        }
      }
      setDeletedNotes(deleted || [])
      if (flat) {
        setSelectedFiles((prev) => {
          // Si le fichier sélectionné est valide dans flat, on le conserve
          const valid = prev.filter((f) => flat.includes(f) || f === '__claude_code__')
          if (valid.length === prev.length && valid.every((f, i) => f === prev[i])) return prev
          if (valid.length > 0) return valid

          // Sinon, tenter de restaurer depuis le localStorage
          try {
            const saved = localStorage.getItem('app_last_selected_files')
            if (saved) {
              const parsed = JSON.parse(saved)
              if (Array.isArray(parsed) && parsed.length > 0) {
                const validSaved = parsed.filter((f) => flat.includes(f) || f === '__claude_code__')
                if (validSaved.length > 0) return validSaved
              }
            }
          } catch (err) {
            console.debug('[App]', err)
          }

          if (flat.length > 0) {
            const showcase =
              'Equal. Product Design Agency/UX audit & Nav Architecture/The Essentials of Navigation Architecture.md'
            if (flat.includes(showcase)) return [showcase]
            return [flat[0]]
          }
          return []
        })
      }
    } catch (err) {
      console.error('Error fetching tree & files:', err)
    }
  }

  const handleOpenNewSession = useCallback(
    async (folderPath: string) => {
      // Lister les fichiers du dossier cible
      const filesInFolder = files.filter((f) => {
        const parent = f.includes('/') ? f.substring(0, f.lastIndexOf('/')) : ''
        return parent === folderPath
      })

      const suggestion = detectNextSession(folderPath, filesInFolder)
      setNewSessionTargetFolder(folderPath)
      setNewSessionSuggestion(suggestion)

      // Récupérer les modèles disponibles
      try {
        if (window.api?.getTemplates) {
          const tmpls = await window.api.getTemplates()
          setAvailableTemplates(tmpls)
        }
      } catch (err) {
        console.warn('Erreur chargement modèles:', err)
      }

      setIsNewSessionModalOpen(true)
    },
    [files]
  )

  const handleSubmitNewSession = useCallback(
    async (params: {
      folderPath: string
      fileName: string
      templateFileName: string
      noteTitle: string
      sessionNumber: number
      tags: string[]
    }) => {
      if (!window.api?.createNoteFromTemplate) return
      setIsSubmittingNewSession(true)

      try {
        const res = await window.api.createNoteFromTemplate({
          folderPath: params.folderPath,
          fileName: params.fileName,
          templateFileName: params.templateFileName,
          context: {
            noteTitle: params.noteTitle,
            folderName: params.folderPath.split('/').pop() || '',
            sessionNumber: params.sessionNumber,
            tags: params.tags
          }
        })

        if (res && res.success && res.relativePath) {
          setIsNewSessionModalOpen(false)
          await fetchFiles()
          setSelectedFiles([res.relativePath])
          setActiveView('all')
          showClaudeToast(`Séance "${params.noteTitle}" créée avec succès !`)
        } else {
          showClaudeToast('Erreur lors de la création de la séance.')
        }
      } catch (err: unknown) {
        console.error('Erreur createNoteFromTemplate:', err)
        showClaudeToast(`Erreur : ${describeApiError(err) || 'Impossible de créer la note'}`)
      } finally {
        setIsSubmittingNewSession(false)
      }
    },
    [fetchFiles]
  )

  // Helper: renvoie "il y a X" à partir d'un timestamp ms
  const timeAgo = (tsMs: number | undefined): string => {
    if (!tsMs) return ''
    const diff = Date.now() - tsMs
    const mins = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    const days = Math.floor(diff / 86400000)
    const weeks = Math.floor(days / 7)
    const months = Math.floor(days / 30)
    if (mins < 1) return "à l'instant"
    if (mins < 60) return `il y a ${mins} min`
    if (hours < 24) return `il y a ${hours}h`
    if (days < 7) return `il y a ${days} jour${days > 1 ? 's' : ''}`
    if (weeks < 5) return `il y a ${weeks} sem.`
    return `il y a ${months} mois`
  }

  const formatFileSize = (bytes?: number): string => {
    if (!bytes || bytes === 0) return ''
    const k = 1024
    const sizes = ['o', 'Ko', 'Mo', 'Go']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
  }

  // Cherche le nœud TreeNode correspondant au fichier courant pour ses vraies dates
  const findNode = (nodes: TreeNode[], relPath: string): TreeNode | null => {
    for (const n of nodes) {
      if (n.relativePath === relPath) return n
      if (n.children) {
        const found = findNode(n.children, relPath)
        if (found) return found
      }
    }
    return null
  }

  useEffect(() => {
    fetchFiles()

    // Surveillance automatique en direct du dossier Notes (fs.watch depuis Electron)
    const unsub = window.api?.onNotesUpdated?.(() => {
      fetchFiles()
    })

    // Rafraîchissement automatique dès que l'utilisateur revient dans l'application
    const handleWindowFocus = () => {
      fetchFiles()
    }
    window.addEventListener('focus', handleWindowFocus)

    // Polling de secours toutes les 5s — déclenche un vrai fetchFiles UNIQUEMENT
    // si la liste de fichiers a changé (évite les re-renders qui cassent les drags).
    const lastFlatRef = { current: [] as string[] }
    const pollInterval = setInterval(async () => {
      try {
        const flat: string[] = await window.api.listMarkdownFiles()
        const prev = lastFlatRef.current
        const changed = flat.length !== prev.length || flat.some((f, i) => f !== prev[i])
        if (changed) {
          lastFlatRef.current = flat
          fetchFiles()
        }
      } catch {
        // silencieux
      }
    }, 5000)

    // Surveillance des téléchargements terminés depuis l'IA ou le Webview
    const unsubDownload = window.api?.onDownloadCompleted?.((relPath, fileName) => {
      fetchFiles()
      showClaudeToast(`${fileName} téléchargé dans vos notes`)
      setSelectedFiles([relPath])
    })

    // Raccourcis tapés dans un panneau web (Claude, YouTube…) : reconnus par le main, qui renvoie l'action
    const unsubRecent = window.api?.onShortcutAction?.((actionId) => {
      if (SHORTCUT_ACTIONS.some((a) => a.id === actionId && a.remote)) {
        runShortcutActionRef.current(actionId)
      }
    })

    return () => {
      unsub?.()
      unsubDownload?.()
      unsubRecent?.()
      window.removeEventListener('focus', handleWindowFocus)
      clearInterval(pollInterval)
    }
  }, [])

  // Side-by-side panel resize drag
  useEffect(() => {
    if (!isSideBySideDragging) return
    const handleMove = (e: MouseEvent) => {
      const totalW = document.documentElement.clientWidth
      const sideW = isSidebarCollapsed ? 0 : sidebarWidth
      const avail = totalW - sideW
      const ratio = ((e.clientX - sideW) / avail) * 100
      setSideBySideRatio(Math.min(Math.max(ratio, 20), 80))
    }
    const handleUp = () => setIsSideBySideDragging(false)
    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)
    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }
  }, [isSideBySideDragging, isSidebarCollapsed, sidebarWidth])

  // Zoom logic universel pour tous les fichiers (Markdown, HTML, plein écran)
  const zoomTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const applyZoom = useCallback((newZoomOrFn: number | ((prev: number) => number)) => {
    setZoomLevel((prev) => {
      const next = typeof newZoomOrFn === 'function' ? newZoomOrFn(prev) : newZoomOrFn
      const clamped = Math.min(Math.max(next, 50), 300)

      if (editorContainerRef.current) {
        editorContainerRef.current.style.setProperty('--editor-zoom', `${clamped}%`)
      }
      if (fullscreenMarkdownRef.current) {
        fullscreenMarkdownRef.current.style.setProperty('--editor-zoom', `${clamped}%`)
      }
      if (fullscreenHtmlIframeRef.current?.contentWindow) {
        fullscreenHtmlIframeRef.current.contentWindow.postMessage(
          { type: 'SET_HTML_ZOOM', zoom: clamped },
          '*'
        )
      }

      setShowZoomIndicator(true)
      if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
      zoomTimeoutRef.current = setTimeout(() => setShowZoomIndicator(false), 1400)

      return clamped
    })
  }, [])

  useEffect(() => {
    const handleGlobalWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        const target = e.target as HTMLElement | null
        // Lecteur PDF : il gère son propre zoom (sinon les notes zoomaient en même temps)
        if (target?.closest('[data-pdf-viewer]')) return
        if (
          isRenderFullscreenRef.current ||
          target?.closest('.w-md-editor') ||
          target?.closest('.wmde-markdown') ||
          target?.closest('iframe') ||
          editorContainerRef.current?.contains(target)
        ) {
          e.preventDefault()
          let zoomChange = 0
          if (Math.abs(e.deltaY) >= 40) {
            zoomChange = e.deltaY < 0 ? 5 : -5
          } else {
            const d = Math.round(-e.deltaY * 0.35)
            zoomChange = Math.max(Math.min(d === 0 ? (e.deltaY < 0 ? 1 : -1) : d, 6), -6)
          }
          applyZoom((prev) => prev + zoomChange)
        }
      }
    }

    window.addEventListener('wheel', handleGlobalWheel, { passive: false })
    return () => {
      window.removeEventListener('wheel', handleGlobalWheel)
      if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
    }
  }, [applyZoom])

  useEffect(() => {
    if (codeToSave) {
      const now = new Date()
      setNewFileName(
        `claude-${codeToSave.language}-${now.toISOString().slice(0, 10)}-${now.toTimeString().slice(0, 5).replace(':', 'h')}`
      )

      const isHtmlOrMd =
        codeToSave.language === 'html' ||
        codeToSave.language === 'xml' ||
        codeToSave.language === 'markdown'
      setSaveAsCodeBlock(!isHtmlOrMd)

      const realFiles = files.filter((f) => f !== '__claude_code__')
      if (realFiles.length > 0) {
        if (selectedFiles.length === 1 && selectedFiles[0] !== '__claude_code__') {
          setSelectedExistingFile(selectedFiles[0])
        } else {
          setSelectedExistingFile(realFiles[0])
        }
      }
    }
  }, [codeToSave, files, selectedFiles])

  const confirmSaveClaudeCode = async () => {
    if (!codeToSave) return
    const now = new Date()
    const contentBlock = saveAsCodeBlock
      ? `\n\n# Code ${codeToSave.language} — depuis Claude\n\n> ${now.toLocaleString('fr-FR')}\n\n\`\`\`${codeToSave.language}\n${codeToSave.code}\n\`\`\`\n`
      : `\n\n> *Extrait ajouté le ${now.toLocaleString('fr-FR')}*\n\n${codeToSave.code}\n`

    try {
      if (saveActionType === 'new') {
        const finalName = (newFileName || 'claude-code').trim()
        const finalFileName = finalName.endsWith('.md') ? finalName : finalName + '.md'
        await window.api.createNoteWithContent(finalFileName, contentBlock.trimStart())
        fetchFiles()
        setSelectedFiles([finalFileName])
        setEditingFile(finalFileName)
      } else {
        const targetFile = selectedExistingFile
        if (targetFile) {
          if (savedContentRef.current.file === targetFile) {
            // Note ouverte : on part du contenu en mémoire (saisie non encore enregistrée comprise)
            const updated = fileContentRef.current + contentBlock
            setFileContent(updated)
            fileContentRef.current = updated
            if (!(await saveOpenNote(targetFile, updated))) return
          } else {
            const existingContent = await window.api.readNote(targetFile)
            ensureSuccess(await window.api.writeNote(targetFile, existingContent + contentBlock))
          }
          fetchFiles()
          setSelectedFiles([targetFile])
        }
      }
    } catch (err) {
      notifyApiError('Sauvegarde du code', err)
      return
    }
    setCodeToSave(null)
  }

  useEffect(() => {
    const webviewList: { id: AIProvider; webview: any }[] = [
      { id: 'claude', webview: claudeWebviewRef.current },
      { id: 'chatgpt', webview: chatgptWebviewRef.current },
      { id: 'gemini', webview: geminiWebviewRef.current }
    ]

    const cleanups: (() => void)[] = []

    webviewList.forEach(({ id, webview }) => {
      if (!webview) return

      let injected = false
      const tryInject = () => {
        if (injected) return true
        if (webview && typeof webview.executeJavaScript === 'function') {
          try {
            webview
              .executeJavaScript(AI_SPY_SCRIPT)
              .then(() => {
                injected = true
              })
              .catch(() => {})
            return true
          } catch (e) {
            return false
          }
        }
        return false
      }

      const onLoad = () => {
        setTimeout(tryInject, 500)
      }

      const onConsole = (e: any) => {
        if (!e.message?.startsWith('{')) return
        try {
          const data = JSON.parse(e.message)
          if (data.type === 'SPY_ACTIVE') {
            if (activeAI === id) setSpyActive(true)
          }
          if (data.type === 'CLAUDE_CODE_SAVE' && data.code) {
            setCodeToSave({ code: data.code, language: data.language || 'text' })
          }
          if (data.type === 'PDF_DOWNLOAD' && data.base64 && data.filename) {
            ;(async () => {
              try {
                await window.api.savePdfBase64(data.filename, data.base64)
                showClaudeToast(`PDF sauvegardé : ${data.filename}`)
              } catch (err) {
                showClaudeToast(`Erreur lors de la sauvegarde du PDF : ${describeApiError(err)}`)
              }
            })()
          }
          if (data.type === 'PDF_URL_DOWNLOAD' && data.url && data.filename) {
            ;(async () => {
              try {
                await window.api.downloadPdfFromUrl(data.url, data.filename)
                showClaudeToast(`PDF sauvegardé : ${data.filename}`)
              } catch (err) {
                showClaudeToast(`Erreur lors du téléchargement du PDF : ${describeApiError(err)}`)
              }
            })()
          }
        } catch (err) {
          console.debug('[App]', err)
        }
      }

      webview.addEventListener('dom-ready', onLoad)
      webview.addEventListener('did-finish-load', onLoad)
      webview.addEventListener('console-message', onConsole)

      let pollInterval: NodeJS.Timeout | null = null
      if (!tryInject()) {
        pollInterval = setInterval(() => {
          if (tryInject() && pollInterval) {
            clearInterval(pollInterval)
            pollInterval = null
          }
        }, 1000)
      }

      cleanups.push(() => {
        if (pollInterval) clearInterval(pollInterval)
        webview.removeEventListener('dom-ready', onLoad)
        webview.removeEventListener('did-finish-load', onLoad)
        webview.removeEventListener('console-message', onConsole)
      })
    })

    return () => {
      cleanups.forEach((c) => c())
    }
  }, [claudeWebviewRef.current, chatgptWebviewRef.current, geminiWebviewRef.current, activeAI])

  useEffect(() => {
    const target =
      selectedFiles.length === 1 && selectedFiles[0] !== '__claude_code__' ? selectedFiles[0] : null

    // Si le fichier cible est déjà celui actuellement chargé en mémoire, NE JAMAIS relire depuis le disque !
    // Cela protège à 100% la saisie de l'utilisateur contre les écrasements intempestifs.
    if (target && activeLoadedFileRef.current === target) {
      return
    }

    // Note en conflit avec le disque : la sauvegarde automatique est en pause, quitter la note
    // abandonnerait la saisie. On demande ; si l'utilisateur refuse, on revient sur la note.
    const leaving = activeLoadedFileRef.current
    if (
      leaving &&
      shouldConfirmLeavingNote({
        conflictFile: noteConflictRef.current?.file ?? null,
        activeFile: leaving,
        targetFile: target,
        hasUnsavedEdits:
          savedContentRef.current.file === leaving &&
          fileContentRef.current !== savedContentRef.current.content
      }) &&
      !window.confirm(
        `Abandonner tes modifications ?\n\n« ${leaving.split('/').pop()} » a été modifiée sur le ` +
          "disque et ta version n'est pas enregistrée.\n\nAnnuler pour revenir à la note et choisir " +
          'dans la barre en haut : Recharger, Garder ma version ou Enregistrer une copie.'
      )
    ) {
      setSelectedFiles([leaving])
      return
    }

    // Changement de note : la sauvegarde en attente de l'ancienne part tout de suite
    void flushPendingSave()

    activeLoadedFileRef.current = target
    // Tant que la lecture n'est pas finie, aucune écriture n'est possible pour la nouvelle note
    savedContentRef.current = { file: null, content: '' }
    setNoteLoadError(null)
    setLoadedContentFile(null)
    showNoteConflict(null)
    reportUnsavedState()

    if (target) {
      if (target.toLowerCase().endsWith('.pdf')) {
        setFileContent('')
        fileContentRef.current = ''
        return
      }
      void loadOpenNote(target)
    } else {
      setFileContent('')
      fileContentRef.current = ''
    }
  }, [selectedFiles])

  // Lecture de la note ouverte. En cas d'échec, l'éditeur est remplacé par UnreadableNotePanel :
  // la note reste « non lue », donc decideNoteSave refuse toute écriture
  const loadOpenNote = async (target: string): Promise<void> => {
    try {
      const content = await window.api.readNote(target)
      if (activeLoadedFileRef.current !== target) return
      savedContentRef.current = { file: target, content }
      setNoteLoadError(null)
      setLoadedContentFile(target)
      setFileContent(content)
      fileContentRef.current = content
      reportUnsavedState()
    } catch (err) {
      console.error('[Lecture de la note]', target, err)
      if (activeLoadedFileRef.current !== target) return
      setFileContent('')
      fileContentRef.current = ''
      setNoteLoadError({ file: target, message: describeApiError(err) })
    }
  }

  // Barre de conflit, « Recharger » : la version du disque remplace celle de l'éditeur
  const handleConflictReload = async (): Promise<void> => {
    const conflict = noteConflictRef.current
    if (!conflict) return
    const hasLocalEdits = fileContentRef.current !== savedContentRef.current.content
    if (
      hasLocalEdits &&
      !(await askConfirm({
        title: 'Recharger la version du disque ?',
        message: 'Vos modifications non enregistrées seront perdues.',
        confirmLabel: 'Recharger',
        danger: true
      }))
    ) {
      return
    }
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }
    setIsResolvingConflict(true)
    try {
      await loadOpenNote(conflict.file)
      showNoteConflict(null)
    } finally {
      setIsResolvingConflict(false)
      reportUnsavedState()
    }
  }

  // « Garder ma version » : écrase la version du disque, choix explicite de l'utilisateur
  const handleConflictKeepMine = async (): Promise<void> => {
    const conflict = noteConflictRef.current
    if (!conflict) return
    setIsResolvingConflict(true)
    try {
      const ok = await persistOpenNote(conflict.file, fileContentRef.current, { force: true })
      if (ok) showNoteConflict(null)
    } finally {
      setIsResolvingConflict(false)
    }
  }

  // « Enregistrer une copie » : ta version va dans une nouvelle note, l'original n'est pas touché
  const handleConflictSaveCopy = async (): Promise<void> => {
    const conflict = noteConflictRef.current
    if (!conflict) return
    const copyPath = copyNoteName(conflict.file, files)
    setIsResolvingConflict(true)
    try {
      ensureSuccess(await window.api.writeNote(copyPath, fileContentRef.current))
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
        saveTimeoutRef.current = null
      }
      // La saisie est dans la copie : plus rien à écrire dans l'original
      savedContentRef.current = { file: null, content: '' }
      showNoteConflict(null)
      await fetchFiles()
      setSelectedFiles([copyPath])
      showClaudeToast(`Ta version a été enregistrée dans « ${copyPath.split('/').pop()} »`)
    } catch (err) {
      notifyApiError('Enregistrement de la copie', err)
    } finally {
      setIsResolvingConflict(false)
      reportUnsavedState()
    }
  }

  const retryLoadOpenNote = async (): Promise<void> => {
    const target = activeLoadedFileRef.current
    if (!target) return
    setIsRetryingNoteLoad(true)
    try {
      await loadOpenNote(target)
    } finally {
      setIsRetryingNoteLoad(false)
    }
  }

  // Signale au main s'il reste une saisie non enregistrée (il retarde alors l'arrêt de Windows)
  const reportUnsavedState = (): void => {
    const saved = savedContentRef.current
    const unsaved =
      saved.file !== null &&
      saved.file === activeLoadedFileRef.current &&
      fileContentRef.current !== saved.content
    // Barre d'état : React ignore une valeur identique, pas de rendu en trop
    setSaveStatus(lastSaveErrorRef.current ? 'error' : unsaved ? 'pending' : 'saved')
    if (unsaved === unsavedReportedRef.current) return
    unsavedReportedRef.current = unsaved
    window.api.setUnsavedChanges(unsaved).catch((err) => console.error('[Fermeture]', err))
  }

  // Seule porte d'écriture de la note ouverte. N'écrit rien si le contenu est celui du disque
  // (lu ou déjà enregistré) ; la note doit avoir été lue dans cette session.
  const persistOpenNote = async (
    file: string,
    content: string,
    options: { force?: boolean } = {}
  ): Promise<boolean> => {
    const decision = decideNoteSave(savedContentRef.current, file, content)
    if (decision === 'unchanged') return true
    if (decision === 'not-loaded') {
      // Ancienne note déjà quittée : rien à faire. Note ouverte illisible : l'ajout est refusé.
      if (file !== activeLoadedFileRef.current) return true
      lastSaveErrorRef.current = 'Note illisible : les modifications ne seront pas enregistrées.'
      notifyApiError('Sauvegarde de la note', new Error(lastSaveErrorRef.current))
      return false
    }
    try {
      const res = await window.api.writeNote(file, content, options.force ? { force: true } : {})
      if (!res.success) {
        lastSaveErrorRef.current = res.error
        if (res.code === 'EXTERNAL_CHANGE' && res.reason && file === activeLoadedFileRef.current) {
          // Pas d'écrasement : la barre de conflit propose Recharger / Garder ma version / Copie
          showNoteConflict({ file, reason: res.reason, message: res.error })
        } else {
          notifyApiError('Sauvegarde de la note', new Error(res.error))
        }
        return false
      }
      if (savedContentRef.current.file === file) savedContentRef.current = { file, content }
      lastSaveErrorRef.current = null
      if (noteConflictRef.current?.file === file) showNoteConflict(null)
      return true
    } catch (err) {
      lastSaveErrorRef.current = describeApiError(err)
      notifyApiError('Sauvegarde de la note', err)
      return false
    } finally {
      reportUnsavedState()
    }
  }

  // Écrit tout de suite la sauvegarde en attente (changement de note, renommage, fermeture)
  const flushPendingSave = async (): Promise<boolean> => {
    if (!saveTimeoutRef.current) return true
    clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = null
    const file = activeLoadedFileRef.current
    if (!file) return true
    return persistOpenNote(file, fileContentRef.current)
  }

  // Écriture immédiate demandée par une action de l'utilisateur (lien inséré, réponse IA…) :
  // annule la sauvegarde automatique en attente pour qu'elle n'écrase pas cet ajout
  const saveOpenNote = async (file: string, content: string): Promise<boolean> => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }
    return persistOpenNote(file, content)
  }

  const handleContentChange = (value?: string) => {
    const newContent = value || ''
    setFileContent(newContent)
    fileContentRef.current = newContent

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }

    reportUnsavedState()
    const fileToSave = activeLoadedFileRef.current
    if (
      !fileToSave ||
      fileToSave === '__claude_code__' ||
      fileToSave.toLowerCase().endsWith('.pdf')
    ) {
      return
    }
    // Revenu exactement au contenu du disque, ou note pas (encore) lue : rien à écrire
    if (decideNoteSave(savedContentRef.current, fileToSave, newContent) !== 'write') return
    // Conflit en cours : on garde la saisie en mémoire jusqu'au choix dans la barre
    if (noteConflictRef.current?.file === fileToSave) return

    saveTimeoutRef.current = setTimeout(() => {
      saveTimeoutRef.current = null
      void persistOpenNote(fileToSave, newContent)
    }, 700)
  }

  // Fermeture de l'app (Alt+F4, barre des tâches, arrêt de Windows) : la saisie en attente est
  // écrite avant que le main ferme la fenêtre ; il demande confirmation si l'écriture échoue
  const handleBeforeClose = async (): Promise<void> => {
    let ok = await flushPendingSave()
    // Une écriture précédente a pu échouer sans sauvegarde en attente : nouvel essai
    const file = activeLoadedFileRef.current
    if (
      ok &&
      file &&
      savedContentRef.current.file === file &&
      fileContentRef.current !== savedContentRef.current.content
    ) {
      ok = await persistOpenNote(file, fileContentRef.current)
    }
    await window.api.closeReady(
      ok
        ? { success: true }
        : { success: false, error: lastSaveErrorRef.current || 'Écriture impossible.' }
    )
  }
  // L'abonnement est posé une fois ; la ref donne toujours la version courante du gestionnaire
  const beforeCloseRef = useRef(handleBeforeClose)
  beforeCloseRef.current = handleBeforeClose
  useEffect(() => window.api.onBeforeClose(() => void beforeCloseRef.current()), [])

  // Temporaires d'écriture d'un arrêt brutal, rangés dans .recovery au démarrage
  useEffect(() => {
    window.api
      .getRecoveryReport()
      .then((report) => {
        if (report.recovered.length > 0) {
          showClaudeToast(
            `${report.recovered.length} sauvegarde(s) interrompue(s) récupérée(s) dans le dossier .recovery de vos notes`
          )
        }
      })
      .catch((err) => console.error('[Récupération]', err))
  }, [])

  useEffect(() => {
    const fetchSnippets = async () => {
      try {
        if (window.api?.getSnippets) {
          const res = await window.api.getSnippets()
          if (res) {
            if (Array.isArray(res.snippets) && res.snippets.length > 0) {
              setSnippets(res.snippets)
            }
            if (res.error) {
              setSnippetError(res.error)
            } else {
              setSnippetError(null)
            }
          }
        }
      } catch (err: any) {
        console.error('Error fetching snippets in App:', err)
      }
    }
    fetchSnippets()
    let cleanup: (() => void) | undefined
    if (window.api?.onSnippetsUpdated) {
      cleanup = window.api.onSnippetsUpdated(fetchSnippets)
    }
    return () => {
      cleanup?.()
    }
  }, [])

  const updateCursorAndCheckAutocomplete = (target: HTMLTextAreaElement) => {
    const position = target.selectionStart
    setCursorPos(position)

    const textBeforeCursor = target.value.substring(0, position)
    const match = textBeforeCursor.match(/\[\[([^\]]*)$/)

    if (match) {
      setAutocompleteQuery(match[1])
      setAutocompleteVisible(true)
    } else {
      setAutocompleteVisible(false)
    }

    // Détection de la commande de snippets '/'
    const slashMatch = textBeforeCursor.match(/(?:^|[\s\n])\/([a-zA-Z0-9_-]*)$/)
    if (slashMatch) {
      setSnippetQuery(slashMatch[1])
      setSnippetSelectedIndex(0)
      try {
        const coords = getCaretCoordinates(target, position)
        const rect = target.getBoundingClientRect()
        setSnippetPalettePos({
          top: Math.max(20, rect.top + coords.top + 22 - target.scrollTop),
          left: Math.max(10, rect.left + coords.left - target.scrollLeft)
        })
        setIsSnippetPaletteOpen(true)
      } catch {
        setSnippetPalettePos(null)
        setIsSnippetPaletteOpen(true)
      }
    } else {
      if (isSnippetPaletteOpen) {
        setIsSnippetPaletteOpen(false)
      }
    }
  }

  // Snippets de l'éditeur Markdown : ceux du fichier, plus ceux « à nombre » générés d'après la saisie
  // (/tbl-3-2) ; un snippet existant de même nom garde la priorité
  const markdownPaletteSnippets = useMemo(() => {
    const known = new Set(snippets.map((s) => s.prefix.toLowerCase()))
    const generated = generateDynamicSnippets(snippetQuery).filter((s) => !known.has(s.prefix))
    return [...generated, ...snippets]
  }, [snippets, snippetQuery])

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLTextAreaElement
    if (target && target.tagName === 'TEXTAREA' && isSnippetPaletteOpen) {
      // Même liste et même filtre que la palette affichée, sinon Entrée insérerait un autre snippet
      const filtered = filterSnippets(markdownPaletteSnippets, snippetQuery, 'markdown')
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        setSnippetSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setSnippetSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        )
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        if (filtered.length > 0 && filtered[snippetSelectedIndex]) {
          e.preventDefault()
          e.stopPropagation()
          handleSelectMarkdownSnippet(filtered[snippetSelectedIndex])
          return
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setIsSnippetPaletteOpen(false)
        return
      }
    }

    if (target && target.tagName === 'TEXTAREA' && activeSnippetSessionRef.current) {
      const session = activeSnippetSessionRef.current
      if (e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        session.adjustForEdit(target.selectionStart, target.selectionEnd)
        const nextTarget = e.shiftKey ? session.previous() : session.next()
        if (nextTarget) {
          target.setSelectionRange(nextTarget.start, nextTarget.end)
        } else {
          activeSnippetSessionRef.current = null
        }
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        activeSnippetSessionRef.current = null
        return
      }
    }
  }

  const handleSelectMarkdownSnippet = (snippet: Snippet) => {
    setIsSnippetPaletteOpen(false)
    const container = fullscreenMarkdownRef.current || markdownEditorContainerRef.current
    const textarea =
      container?.querySelector<HTMLTextAreaElement>('textarea') ||
      document.querySelector<HTMLTextAreaElement>('textarea')
    if (!textarea) return

    const pos = textarea.selectionStart
    const textBefore = fileContent.substring(0, pos)
    const slashMatch = textBefore.match(/(?:^|[\s\n])\/([a-zA-Z0-9_-]*)$/)
    const slashOffset = slashMatch ? slashMatch[0].lastIndexOf('/') : -1
    const replaceStart =
      slashMatch && slashOffset !== -1
        ? textBefore.length - slashMatch[0].length + slashOffset
        : pos

    // Texte sélectionné (pour ${TM_SELECTED_TEXT})
    const selStart = textarea.selectionStart
    const selEnd = textarea.selectionEnd
    const selectedText = selEnd > selStart ? fileContent.substring(selStart, selEnd) : ''

    // Expansion du snippet
    const expanded = expandSnippet(
      snippet.body,
      selectedText,
      new Date(),
      activeLoadedFileRef.current || ''
    )

    const newContent =
      fileContent.substring(0, replaceStart) + expanded.text + fileContent.substring(pos)
    setFileContent(newContent)
    fileContentRef.current = newContent
    handleContentChange(newContent)

    // Initialisation de la session de navigation par Tab
    const session = new SnippetSession(expanded, replaceStart)
    activeSnippetSessionRef.current = session

    setTimeout(() => {
      textarea.focus()
      const targetRange = session.getCurrentTarget()
      if (targetRange) {
        textarea.setSelectionRange(targetRange.start, targetRange.end)
      }
    }, 40)
  }

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLTextAreaElement
    if (target.tagName === 'TEXTAREA') {
      updateCursorAndCheckAutocomplete(target)
    }
  }

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLTextAreaElement
    if (target.tagName === 'TEXTAREA') {
      updateCursorAndCheckAutocomplete(target)
    }
  }

  const insertLink = (linkName: string) => {
    const textBeforeCursor = fileContent.substring(0, cursorPos)
    const textAfterCursor = fileContent.substring(cursorPos)

    const lastBracketIndex = textBeforeCursor.lastIndexOf('[[')
    if (lastBracketIndex !== -1) {
      const newBefore = textBeforeCursor.substring(0, lastBracketIndex)
      const newContent = newBefore + `[[${linkName}]] ` + textAfterCursor
      setFileContent(newContent)
      fileContentRef.current = newContent
      setAutocompleteVisible(false)

      if (activeLoadedFileRef.current) {
        void saveOpenNote(activeLoadedFileRef.current, newContent)
      }
    }
  }

  // Côte à côte : un PDF, une note (lecture seule, ⇄ pour la modifier) ou une vidéo YouTube à droite.
  // La note est lue par le panneau (peek-note), jamais par read-note qui changerait l'empreinte suivie.
  const handleOpenSideBySide = (filePath: string): void => {
    if (!/\.(pdf|html?|md|markdown)$/i.test(filePath)) {
      showClaudeToast('Côte à côte : PDF, notes HTML ou Markdown, ou une vidéo YouTube')
      return
    }
    setSideTabs((prev) => addSideTab(prev, { kind: 'file', path: filePath }))
  }

  const handleOpenSideVideo = (video: YouTubeVideo): void => {
    setSideTabs((prev) => addSideTab(prev, { kind: 'video', id: video.id, start: video.start }))
  }

  const closeSideBySide = (): void => setSideTabs(EMPTY_SIDE_TABS)
  const stepSide = useCallback((delta: number): void => {
    setSideTabs((prev) => stepSideTab(prev, delta))
  }, [])

  // Dépôt sur la zone principale : une note ou un PDF de la barre latérale, un fichier du PC, un lien
  // YouTube. Capté sur la fenêtre (en capture) d'après la position de la souris, sans zone ajoutée
  // pendant le glisser ; les aperçus et webviews ne captent plus la souris pendant ce temps
  // (html.nf-dragging), sinon ils avalent le dépôt. Tiers gauche « remplacer ici », reste « à côté ».
  const [isItemDragging, setIsItemDragging] = useState(false)
  const [dropZone, setDropZone] = useState<DropZone | null>(null)
  const dropAreaRef = useRef<HTMLDivElement>(null)
  const dropHandlerRef = useRef<(dt: DataTransfer, zone: DropZone) => Promise<void>>(
    async () => undefined
  )
  const hasOpenNoteRef = useRef(false)
  useEffect(() => {
    let lastZone: DropZone | null = null
    const zoneOf = (e: DragEvent): DropZone | null => {
      const area = dropAreaRef.current
      if (!area) return null
      // Panneau qui reçoit lui-même ses dépôts (assistants : pièces jointes)
      const own = area.querySelectorAll<HTMLElement>('[data-own-drop]')
      for (const el of Array.from(own)) {
        const r = el.getBoundingClientRect()
        if (
          r.width > 0 &&
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom
        ) {
          return null
        }
      }
      const r = area.getBoundingClientRect()
      return dropZoneAt(e.clientX, e.clientY, r, hasOpenNoteRef.current)
    }
    const setZone = (zone: DropZone | null): void => {
      if (zone === lastZone) return
      lastZone = zone
      setDropZone(zone)
    }
    const stop = (): void => {
      document.documentElement.classList.remove('nf-dragging')
      setIsItemDragging(false)
      setZone(null)
    }
    const onEnter = (e: DragEvent): void => {
      if (!acceptsDrag(Array.from(e.dataTransfer?.types || []))) return
      document.documentElement.classList.add('nf-dragging')
      setIsItemDragging(true)
    }
    const onOver = (e: DragEvent): void => {
      if (!acceptsDrag(Array.from(e.dataTransfer?.types || []))) return
      document.documentElement.classList.add('nf-dragging')
      const zone = zoneOf(e)
      setZone(zone)
      if (!zone) return // barre latérale : son propre glisser (ranger dans un dossier)
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onLeave = (e: DragEvent): void => {
      // Sortie de la fenêtre seulement (pas le passage d'un élément à l'autre)
      const out =
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight
      if (out) stop()
    }
    const onDrop = (e: DragEvent): void => {
      const dt = e.dataTransfer
      const zone = dt && acceptsDrag(Array.from(dt.types)) ? zoneOf(e) : null
      stop()
      if (!zone || !dt) return
      // Avant Monaco, l'aperçu ou tout autre écouteur de la zone
      e.preventDefault()
      e.stopPropagation()
      void dropHandlerRef.current(dt, zone)
    }
    window.addEventListener('dragenter', onEnter, true)
    window.addEventListener('dragover', onOver, true)
    window.addEventListener('dragleave', onLeave, true)
    window.addEventListener('drop', onDrop, true)
    window.addEventListener('dragend', stop, true)
    return () => {
      window.removeEventListener('dragenter', onEnter, true)
      window.removeEventListener('dragover', onOver, true)
      window.removeEventListener('dragleave', onLeave, true)
      window.removeEventListener('drop', onDrop, true)
      window.removeEventListener('dragend', stop, true)
      document.documentElement.classList.remove('nf-dragging')
    }
  }, [])

  const handleEditorDrop = async (dt: DataTransfer, zone: DropZone): Promise<void> => {
    // Tout est lu tout de suite : le DataTransfer n'est plus lisible après l'événement
    const notePath = dt.getData('application/x-note-path')
    const link = dt.getData('text/uri-list') || dt.getData('text/plain')
    const droppedFiles = Array.from(dt.files || [])
    if (notePath) {
      if (zone === 'side' && currentFile && notePath !== currentFile) handleOpenSideBySide(notePath)
      else {
        setActiveView('all')
        setSelectedFiles([notePath])
      }
      return
    }
    // Vidéo : toujours à côté (l'éditeur n'affiche pas de vidéo)
    const video = link ? parseYouTubeLink(link) : null
    if (video) {
      handleOpenSideVideo(video)
      return
    }
    if (droppedFiles.length > 0) {
      const slash = currentFile.lastIndexOf('/')
      const folder = slash === -1 ? '' : currentFile.slice(0, slash)
      if (zone === 'here' || !currentFile) {
        await importDroppedFiles(droppedFiles, folder)
        return
      }
      // Fichier du PC à côté : importé dans le dossier de la note ouverte, puis ouvert à droite
      const file = droppedFiles[0]
      try {
        const rel = await window.api.importDroppedFile(file, folder)
        if (rel) {
          await fetchFiles()
          handleOpenSideBySide(rel)
        }
      } catch (err) {
        notifyApiError(`Import de « ${file.name} »`, err)
      }
      return
    }
    if (link) showClaudeToast('Lien non pris en charge : déposez une vidéo YouTube')
  }

  // ⇄ : la note de droite passe à gauche (modifiable), celle de gauche à droite
  const swapSideBySide = (): void => {
    const side = sideBySideFile
    if (!side || !currentFile) return
    setSideTabs((prev) => replaceActiveFile(prev, currentFile))
    setActiveView('all')
    setSelectedFiles([side])
  }

  // Note Action Handlers
  const currentFile =
    selectedFiles.length === 1 && selectedFiles[0] !== '__claude_code__' ? selectedFiles[0] : ''
  const isHtml = currentFile.endsWith('.html') || currentFile.endsWith('.htm')
  const isPdf = currentFile.toLowerCase().endsWith('.pdf')
  // Dépôt capté par la fenêtre : note ouverte et gestionnaire à jour
  useEffect(() => {
    hasOpenNoteRef.current = !!currentFile
    dropHandlerRef.current = handleEditorDrop
  })
  const noteWordCount = useMemo(() => countWords(fileContent, isHtml), [fileContent, isHtml])

  // Synchroniser le dossier actif pour que les téléchargements (HTML, PDF, etc.) y aillent automatiquement
  useEffect(() => {
    if (window.api?.setActiveFolder) {
      let folder = ''
      if (currentFile && currentFile.includes('/')) {
        folder = currentFile.substring(0, currentFile.lastIndexOf('/'))
      }
      window.api.setActiveFolder(folder).catch((err) => notifyApiError('Dossier actif', err))
    }
    if (
      currentFile &&
      !currentFile.toLowerCase().endsWith('.pdf') &&
      currentFile !== '__claude_code__'
    ) {
      setLastActiveNote(currentFile)
    }
  }, [currentFile])

  // Extrait PDF envoyé vers la note ouverte : inséré dans le contenu de l'éditeur (puis enregistré par
  // lui). Écrit directement sur le disque, il était écrasé par la sauvegarde suivante de l'éditeur.
  const insertIntoOpenNote = (notePath: string, block: string, isHtml: boolean): boolean => {
    if (!notePath || notePath !== currentFile || loadedContentFile !== currentFile) return false
    handleContentChange(insertQuoteIntoNoteContent(fileContentRef.current, block, isHtml))
    return true
  }

  // Navigation vers un document PDF à une page donnée
  const handleOpenPdfLink = useCallback(
    (href: string) => {
      const parsed = parsePdfHref(href)
      if (!parsed) return

      // Chemin relatif au dossier de la note qui contient le lien ; refusé s'il sort du dossier de notes
      const resolved = resolveVaultLinkPath(currentFile || '', parsed.path)
      if (!resolved) {
        showClaudeToast(`Lien PDF refusé : « ${parsed.path} » sort du dossier de notes`)
        return
      }

      const lowerResolved = resolved.toLowerCase()
      const lowerLink = parsed.path.replace(/^(\.\/)+/, '').toLowerCase()
      const resolvedPath = files.includes(resolved)
        ? resolved
        : files.find(
            (f) =>
              f.toLowerCase() === lowerResolved ||
              f.toLowerCase() === lowerLink ||
              f.toLowerCase().endsWith(`/${lowerLink}`)
          )
      if (!resolvedPath) {
        showClaudeToast(`PDF introuvable : ${parsed.path}`)
        return
      }

      try {
        localStorage.setItem('pdf_page_' + resolvedPath, String(parsed.page))
      } catch (err) {
        console.debug('[App]', err)
      }

      setTargetPdfPage(parsed.page)
      setSelectedFiles([resolvedPath])
      showClaudeToast(`Ouverture du PDF à la page ${parsed.page}`)
    },
    [currentFile, files]
  )

  // Fichiers du PC déposés : importés dans le dossier donné, le premier est ouvert
  const importDroppedFiles = async (droppedFiles: File[], targetFolder: string): Promise<void> => {
    let firstImported = ''
    for (const file of droppedFiles) {
      try {
        const rel = await window.api.importDroppedFile(file, targetFolder)
        if (rel && !firstImported) firstImported = rel
      } catch (err) {
        notifyApiError(`Import de « ${file.name} »`, err)
      }
    }
    if (firstImported) {
      await fetchFiles()
      setActiveView('all')
      setSelectedFiles([firstImported])
    }
  }

  const draftFiles = files.filter((f) => {
    const lower = f.toLowerCase()
    return (
      lower.startsWith('draft') ||
      lower.includes('/draft') ||
      lower.includes('untitled') ||
      lower.includes('sans titre') ||
      noteTags[f]?.some((t) => t.toLowerCase() === 'draft' || t.toLowerCase() === 'brouillon')
    )
  })

  const getNoteTitle = () => {
    if (!currentFile) return ''
    if (!isHtml) {
      const firstLine = fileContent.split('\n')[0]
      if (firstLine && firstLine.startsWith('# ')) {
        return firstLine.replace('# ', '').trim()
      }
    } else {
      const match = fileContent.match(/<title>([^<]*)<\/title>/i)
      if (match && match[1].trim()) {
        return match[1].trim()
      }
    }
    return (
      currentFile
        .split('/')
        .pop()
        ?.replace(/\.(md|html|htm)$/, '') || ''
    )
  }

  const handleTitleChange = (newTitle: string) => {
    if (isHtml) {
      let updated = fileContent
      if (/<title>([^<]*)<\/title>/i.test(updated)) {
        updated = updated.replace(/<title>([^<]*)<\/title>/i, `<title>${newTitle}</title>`)
      } else if (/<head>/i.test(updated)) {
        updated = updated.replace(/<head>/i, `<head>\n  <title>${newTitle}</title>`)
      } else {
        updated = `<title>${newTitle}</title>\n` + updated
      }
      handleContentChange(updated)
      return
    }
    const lines = fileContent.split('\n')
    if (lines.length > 0 && lines[0].startsWith('# ')) {
      lines[0] = `# ${newTitle}`
    } else {
      lines.unshift(`# ${newTitle}`, '')
    }
    const updated = lines.join('\n')
    handleContentChange(updated)
  }

  const handleToggleFavorite = async (filePath: string) => {
    const newFavs = favorites.includes(filePath)
      ? favorites.filter((f) => f !== filePath)
      : [...favorites, filePath]
    setFavorites(newFavs)
    await window.api.saveConfig({ favorites: newFavs, tags: noteTags })
  }

  const handleAddTag = async (tag: string) => {
    if (!currentFile) return
    const currentTags = noteTags[currentFile] || []
    const updated = { ...noteTags, [currentFile]: [...currentTags, tag] }
    setNoteTags(updated)
    await window.api.saveConfig({ favorites, tags: updated })
  }

  const handleRemoveTag = async (tag: string) => {
    if (!currentFile) return
    const currentTags = noteTags[currentFile] || []
    const updated = { ...noteTags, [currentFile]: currentTags.filter((t) => t !== tag) }
    setNoteTags(updated)
    await window.api.saveConfig({ favorites, tags: updated })
  }

  const handleCreateNote = async (
    parentFolder = '',
    title = '',
    // HTML par défaut (design system, aperçu éditable) ; Markdown seulement sur demande
    templateType: 'html' | 'md' = 'html'
  ) => {
    let newFile: string
    try {
      newFile = await window.api.createNote(parentFolder, title, templateType)
    } catch (err) {
      notifyApiError('Création de la note', err)
      return
    }
    await fetchFiles()
    setSelectedFiles([newFile])
    if (!title) {
      setEditingFile(newFile)
      setEditValue('')
    } else {
      setEditingFile(null)
      setEditValue('')
    }
  }

  const handleCreateFolder = async (parentFolder: string, name: string) => {
    try {
      await window.api.createFolder(parentFolder, name)
    } catch (err) {
      notifyApiError('Création du dossier', err)
      return
    }
    await fetchFiles()
  }

  // Renommage ou déplacement d'une note ou d'un dossier par l'app : tout ce qui pointe vers l'élément
  // ou à l'intérieur suit (note ouverte et sa base, conflit, sélection, panneau côte à côte, dernière
  // note active, favoris, tags, statuts). Sinon la sauvegarde suivante recréerait la note à l'ancien
  // chemin.
  const followMovedPath = (oldPath: string, newPath: string): void => {
    const remap = (p: string): string => remapMovedPath(p, oldPath, newPath)

    if (activeLoadedFileRef.current) {
      activeLoadedFileRef.current = remap(activeLoadedFileRef.current)
    }
    if (savedContentRef.current.file) {
      savedContentRef.current = {
        ...savedContentRef.current,
        file: remap(savedContentRef.current.file)
      }
    }
    if (noteConflictRef.current) {
      showNoteConflict({ ...noteConflictRef.current, file: remap(noteConflictRef.current.file) })
    }
    setNoteLoadError((prev) => (prev ? { ...prev, file: remap(prev.file) } : prev))
    setSelectedFiles((prev) => remapMovedPaths(prev, oldPath, newPath))
    setSideTabs((prev) => remapSideTabs(prev, remap))
    setLastActiveNote((prev) => (prev ? remap(prev) : prev))
    setLoadedContentFile((prev) => (prev ? remap(prev) : prev))

    const updatedFavs = remapMovedPaths(favorites, oldPath, newPath)
    if (updatedFavs !== favorites) {
      setFavorites(updatedFavs)
      window.api
        .saveConfig({ favorites: updatedFavs })
        .catch((err) => notifyApiError('Mise à jour des favoris', err))
    }
    const updatedTags = remapMovedKeys(noteTags, oldPath, newPath)
    if (updatedTags !== noteTags) {
      setNoteTags(updatedTags)
      window.api
        .saveConfig({ tags: updatedTags })
        .catch((err) => notifyApiError('Mise à jour des tags', err))
    }
    const movedStatuses = remapMovedKeys(noteWorkflowStatuses, oldPath, newPath)
    if (movedStatuses !== noteWorkflowStatuses) {
      setNoteWorkflowStatuses(movedStatuses)
      saveWorkflow({ workflowStatuses: movedStatuses })
    }
  }

  const handleApplyRenamePlan = async (plan: RenameOperationPlan) => {
    setIsApplyingRename(true)
    try {
      const res = await window.api.applyRenameOrMove(plan)
      if (res.success && res.newPath) {
        setIsRenameModalOpen(false)
        setPendingRenamePlan(null)

        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current)
          saveTimeoutRef.current = null
        }

        const sourcePath = plan.oldPath
        const newPath = res.newPath
        // Chemin de la note ouverte avant l'opération : le plan référence les anciens chemins
        const previousActive = activeLoadedFileRef.current

        // Note, ou dossier et tout son contenu : chemins et références suivent
        followMovedPath(sourcePath, newPath)

        // Liens actualisés dans la note ouverte : l'éditeur reprend le contenu écrit par le main
        const activeFilePlan = previousActive
          ? plan.affectedFiles.find((f) => f.relativePath === previousActive)
          : undefined
        if (activeFilePlan) {
          fileContentRef.current = activeFilePlan.newContent
          setFileContent(activeFilePlan.newContent)
          // Ce contenu vient d'être écrit sur le disque par le main
          if (savedContentRef.current.file === activeLoadedFileRef.current) {
            savedContentRef.current = {
              file: activeLoadedFileRef.current,
              content: activeFilePlan.newContent
            }
          }
        }

        await fetchFiles()

        // Afficher la bannière d'annulation
        const msg = plan.isFolder
          ? `Dossier déplacé (${plan.totalChanges} lien${plan.totalChanges > 1 ? 's' : ''} actualisé${plan.totalChanges > 1 ? 's' : ''})`
          : `Note renommée (${plan.totalChanges} lien${plan.totalChanges > 1 ? 's' : ''} actualisé${plan.totalChanges > 1 ? 's' : ''})`

        setUndoRenameBanner({
          operationId: res.operationId || '',
          message: msg,
          targetPath: newPath
        })

        if (undoBannerTimerRef.current) clearTimeout(undoBannerTimerRef.current)
        undoBannerTimerRef.current = setTimeout(() => {
          setUndoRenameBanner(null)
        }, 15000)
      } else {
        notifyApiError('Renommage', new Error(res.error || 'erreur inconnue'))
      }
    } catch (err) {
      notifyApiError('Renommage', err)
    } finally {
      setIsApplyingRename(false)
    }
  }

  const handleUndoRename = async (operationId?: string) => {
    // L'annulation réécrit des notes et recharge la note ouverte : la saisie en attente passe d'abord
    if (!(await flushPendingSave())) return
    try {
      const res = await window.api.undoRenameOrMove(operationId)
      if (res.success) {
        setUndoRenameBanner(null)
        await fetchFiles()
        if (res.restoredPath) {
          // L'élément revient à son ancien chemin : la note ouverte et les références suivent
          if (res.fromPath) followMovedPath(res.fromPath, res.restoredPath)
          if (activeLoadedFileRef.current) {
            const restoredContent = await window.api
              .readNote(activeLoadedFileRef.current)
              .catch(() => null)
            if (restoredContent !== null) {
              fileContentRef.current = restoredContent
              setFileContent(restoredContent)
              savedContentRef.current = {
                file: activeLoadedFileRef.current,
                content: restoredContent
              }
            }
          }
        }
      } else {
        notifyApiError('Annulation du renommage', new Error(res.error || 'erreur inconnue'))
      }
    } catch (err) {
      notifyApiError('Annulation du renommage', err)
    }
  }

  const handleMoveItem = async (sourcePath: string, targetFolderPath: string) => {
    // Le plan part du disque : la saisie en attente doit y être avant
    await flushPendingSave()
    try {
      console.log('[MoveItem] Moving:', sourcePath, '->', targetFolderPath)
      const plan = await window.api.prepareRenameOrMove(sourcePath, targetFolderPath, false, true)
      if (plan.hasCollision) {
        notifyApiError(
          'Déplacement',
          new Error(
            plan.collisionError || 'un élément du même nom existe déjà dans le dossier cible.'
          )
        )
        return
      }

      if (plan.totalChanges > 0) {
        setPendingRenamePlan(plan)
        setIsRenameModalOpen(true)
      } else {
        await handleApplyRenamePlan(plan)
      }
    } catch (err) {
      // Un refus de chemin ne doit pas être contourné par le déplacement simple
      if (isAccessDenied(err) || !window.api?.moveItem) {
        notifyApiError('Déplacement', err)
        return
      }
      console.error('Error moving item:', err)
      try {
        const newPath = await window.api.moveItem(sourcePath, targetFolderPath)
        if (newPath) {
          // Note, ou dossier et tout son contenu : chemins et références suivent
          followMovedPath(sourcePath, newPath)
          await fetchFiles()
        }
      } catch (fallbackErr) {
        notifyApiError('Déplacement', fallbackErr)
      }
    }
  }

  const handleRestoreDeleted = async (trashId: string) => {
    let restored: string | null = null
    try {
      restored = await window.api.restoreDeletedNote(trashId)
    } catch (err) {
      notifyApiError('Restauration depuis la corbeille', err)
    }
    await fetchFiles()
    if (restored) setSelectedFiles([restored])
  }

  const handleEmptyTrash = async () => {
    if (deletedNotes.length === 0) return
    const confirmed = await askConfirm({
      title: 'Vider la corbeille ?',
      message: 'Les notes seront supprimées définitivement.',
      confirmLabel: 'Vider la corbeille',
      danger: true
    })
    if (!confirmed) return
    await window.api.emptyTrash()
    await fetchFiles()
  }

  const handleDeletePermanently = async (trashId: string) => {
    const confirmed = await askConfirm({
      title: 'Supprimer définitivement cette note ?',
      message: 'Elle ne pourra plus être restaurée depuis la corbeille.',
      confirmLabel: 'Supprimer',
      danger: true
    })
    if (!confirmed) return
    try {
      await window.api.deletePermanently(trashId)
    } catch (err) {
      notifyApiError('Suppression définitive', err)
    }
    await fetchFiles()
  }

  const submitRename = async () => {
    if (editingFile && editValue) {
      const parts = editingFile.split('/')
      const oldBase = parts.pop()?.replace(/\.(html|htm|md|markdown)$/i, '')
      if (editValue.trim() !== oldBase) {
        // Le plan part du disque : la saisie en attente doit y être avant
        await flushPendingSave()
        try {
          const plan = await window.api.prepareRenameOrMove(
            editingFile,
            editValue.trim(),
            false,
            false
          )
          if (plan.hasCollision) {
            notifyApiError(
              'Renommage',
              new Error(plan.collisionError || 'un élément du même nom existe déjà.')
            )
            setEditingFile(null)
            setEditValue('')
            return
          }

          if (plan.totalChanges > 0) {
            setPendingRenamePlan(plan)
            setIsRenameModalOpen(true)
          } else {
            await handleApplyRenamePlan(plan)
          }
        } catch (err) {
          console.error('[submitRename] Erreur:', err)
          // Un nom ou un chemin refusé ne doit pas être contourné par le renommage simple
          if (isAccessDenied(err)) {
            notifyApiError('Renommage', err)
          } else {
            try {
              const newFileName = await window.api.renameNote(editingFile, editValue.trim())
              if (newFileName) {
                // Note, ou dossier et tout son contenu : chemins et références suivent
                followMovedPath(editingFile, newFileName)
                await fetchFiles()
              }
            } catch (fallbackErr) {
              notifyApiError('Renommage', fallbackErr)
            }
          }
        }
      }
    }
    setEditingFile(null)
    setEditValue('')
  }

  const handleDeleteNotes = (fileNames: string[]) => {
    const toDelete = fileNames.filter((f) => f !== '__claude_code__')
    if (toDelete.length > 0) {
      setNotesToDelete(toDelete)
    }
  }

  const confirmDeleteNotes = async () => {
    if (notesToDelete.length === 0) return
    const insideDeleted = (p: string | null, removed: string[]): boolean =>
      !!p && removed.some((r) => isInsideRemovedPath(p, r))

    // Note ouverte supprimée elle-même ou avec son dossier : la saisie en attente est écrite d'abord,
    // la note part ainsi à la corbeille avec sa dernière version
    if (insideDeleted(activeLoadedFileRef.current, notesToDelete)) {
      await flushPendingSave()
    }

    const deleted: string[] = []
    for (const file of notesToDelete) {
      let success = false
      try {
        success = await window.api.deleteNote(file)
      } catch (err) {
        notifyApiError(`Suppression de « ${file} »`, err)
      }
      if (success) {
        deleted.push(file)
        if (editingFile && isInsideRemovedPath(editingFile, file)) {
          setEditingFile(null)
        }
      }
    }

    if (deleted.length > 0) {
      // Plus rien ne doit pointer vers une note supprimée : sinon la sauvegarde suivante la recréerait
      // hors de la corbeille (l'écriture d'une note absente passe pour une création)
      if (insideDeleted(activeLoadedFileRef.current, deleted)) {
        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current)
          saveTimeoutRef.current = null
        }
        activeLoadedFileRef.current = null
        savedContentRef.current = { file: null, content: '' }
        fileContentRef.current = ''
        setFileContent('')
        showNoteConflict(null)
        setNoteLoadError(null)
        setLoadedContentFile(null)
        reportUnsavedState()
      }
      setSelectedFiles((prev) => withoutRemovedPaths(prev, deleted))
      setSideTabs((prev) => remapSideTabs(prev, (p) => (insideDeleted(p, deleted) ? null : p)))
      setLastActiveNote((prev) => (insideDeleted(prev, deleted) ? null : prev))
      fetchFiles()
    }
    setNotesToDelete([])
  }

  // État du plein écran du rendu (aperçu immersif sans forcer le plein écran OS Windows)
  const insertBar = useInsertBar()

  // Fichier autonome (thème compris, adapté au téléphone) : la note elle-même n'est pas modifiée
  const saveNoteForPhone = async (): Promise<void> => {
    try {
      const res = await window.api.exportNote({
        format: 'html',
        title: getNoteTitle(),
        content: fileContent,
        htmlRendered: isHtml
          ? await exportCopyOf(fileContent)
          : await exportCopyOf(markdownToHtml(fileContent), { math: false }),
        notePath: currentFile || undefined,
        extraCss: exportExtraCss()
      })
      if (res.success) {
        const gaps = describeExportGaps(res)
        showClaudeToast(gaps ? `Fichier prêt. À savoir : ${gaps}` : 'Fichier prêt à partager')
      } else if (res.error && res.error !== "Annulé par l'utilisateur") {
        throw new Error(res.error)
      }
    } catch (err) {
      notifyApiError('Fichier à partager', err)
    }
  }
  const [isRenderFullscreen, setIsRenderFullscreen] = useState(false)
  const isRenderFullscreenRef = useRef(false)
  useEffect(() => {
    isRenderFullscreenRef.current = isRenderFullscreen
    // Barre d'insertion : toujours masquée en entrant, le raccourci l'appelle
    setInsertBarFullscreen(false)
  }, [isRenderFullscreen])

  // Panneau IA spécifique au mode plein écran (fermé par défaut pour que le rendu soit 100% plein écran sans se rétracter !)
  const [showAIInFullscreen, setShowAIInFullscreen] = useState(false)

  // Sortie du plein écran du rendu (inconditionnelle)
  const fullscreenEscapeTimerRef = useRef<number | null>(null)

  // Ctrl+F en plein écran sans avoir cliqué dans la note : le clavier est sur l'app, on ouvre la
  // recherche de l'aperçu plein écran (celle de l'aperçu normal est relayée par CodeWorkspace)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
      const frame = fullscreenHtmlIframeRef.current
      if (!isRenderFullscreenRef.current || !frame?.contentWindow) return
      e.preventDefault()
      frame.focus()
      frame.contentWindow.postMessage({ type: 'NF_OPEN_FIND' }, '*')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const pendingFullscreenExitRef = useRef<boolean>(false)
  const exitRenderFullscreen = useCallback(() => {
    pendingFullscreenExitRef.current = false
    if (fullscreenEscapeTimerRef.current !== null) {
      window.clearTimeout(fullscreenEscapeTimerRef.current)
      fullscreenEscapeTimerRef.current = null
    }
    isRenderFullscreenRef.current = false
    setIsRenderFullscreen(false)
    setShowAIInFullscreen(false)
  }, [])

  const requestFullscreenExit = useCallback(() => {
    if (!isRenderFullscreenRef.current) return
    if (isHtml && fullscreenHtmlIframeRef.current?.contentWindow) {
      pendingFullscreenExitRef.current = true
      fullscreenHtmlIframeRef.current.contentWindow.postMessage(
        { type: 'NF_ESCAPE_PRESSED' },
        '*'
      )
      if (fullscreenEscapeTimerRef.current === null) {
        fullscreenEscapeTimerRef.current = window.setTimeout(() => {
          fullscreenEscapeTimerRef.current = null
          if (isRenderFullscreenRef.current) {
            exitRenderFullscreen()
          }
        }, 350)
      }
      return
    }
    exitRenderFullscreen()
  }, [isHtml, exitRenderFullscreen])

  // Bascule du plein écran du rendu (Ctrl+F)
  const handleToggleRenderFullscreen = useCallback(() => {
    if (isRenderFullscreenRef.current) {
      requestFullscreenExit()
      return
    }
    isRenderFullscreenRef.current = true
    setIsRenderFullscreen(true)
    setShowAIInFullscreen(false) // 100% pleine largeur à l'entrée, ne se rétracte jamais !
  }, [requestFullscreenExit])

  // Bascule unifiée et intelligente de l'IA (en plein écran, dans un fichier ou à l'accueil)
  // L'anti-rebond de 250ms empêche les doubles déclenchements simultanés (IPC Electron + événement DOM)
  const lastToggleAiRef = useRef<number>(0)
  const handleToggleAi = useCallback(() => {
    const now = Date.now()
    if (now - lastToggleAiRef.current < 250) {
      return
    }
    lastToggleAiRef.current = now

    if (isRenderFullscreenRef.current) {
      setShowAIInFullscreen((prev) => !prev)
    } else {
      setShowAIWorkspace((prev) => !prev)
    }
  }, [])

  // Écouteur global pour raccourcis plein écran (Ctrl+F), sortie (Échap) et bascule IA (Ctrl+J)
  useEffect(() => {
    const captureCurrentFullscreenScroll = () => {
      if (!currentFile) return
      // Note HTML : rien à relever, l'aperçu plein écran rapporte sa position (HTML_SCROLL_UPDATE,
      // gardée par handleMessage) ; son document n'est pas lisible d'ici (chantier 3b-2)
      if (!isPdf && !isHtml && fullscreenMarkdownRef.current) {
        try {
          const el = fullscreenMarkdownRef.current
          const max = el.scrollHeight - el.clientHeight
          const ratio = max > 0 ? el.scrollTop / max : 0
          localStorage.setItem(
            'markdown_scroll_' + currentFile,
            JSON.stringify({ ratio, scrollTop: el.scrollTop })
          )
        } catch (err) {
          console.debug('[App]', err)
        }
      }
    }

    const handleKeyDownCapture = (e: KeyboardEvent) => {
      // Échap : sort du plein écran immédiatement, priorité absolue !
      if (e.key === 'Escape' || e.keyCode === 27) {
        // Menu de la barre d'insertion : il se ferme d'abord
        if (closeInsertMenu()) {
          e.preventDefault()
          e.stopPropagation()
          return
        }
        if (isRenderFullscreenRef.current) {
          e.preventDefault()
          e.stopPropagation()
          captureCurrentFullscreenScroll()
          requestFullscreenExit()
          return
        }
      }
      // Les autres raccourcis passent par le registre (handleGlobalKeyDown, src/shared/shortcuts.ts)
    }

    const handleMessage = (event: MessageEvent) => {
      // Seulement une iframe d'aperçu de la fenêtre, sous une forme du protocole (utils/previewMessages.ts)
      const received = receivePreviewMessage(event, { allowSelf: true })
      if (!received) return
      const { message, frame } = received
      const fullscreenFrame = fullscreenHtmlIframeRef.current
      const fromFullscreen = !!frame && frame === fullscreenFrame
      // Position gardée seulement si elle vient d'un aperçu de la note ouverte
      const keepScroll = (data: { scrollY?: number; ratio?: number }): boolean => {
        if (data.ratio === undefined || !frameShowsFile(frame, currentFile)) return false
        try {
          localStorage.setItem(
            'html_scroll_' + currentFile,
            JSON.stringify({ scrollY: data.scrollY, ratio: data.ratio })
          )
        } catch (err) {
          console.debug('[App]', err)
        }
        return true
      }
      if (!frame && message.type !== 'HTML_EXIT_FULLSCREEN') return
      if (message.type === 'OPEN_EXTERNAL_URL') {
        // Seule l'iframe plein écran est traitée ici (l'aperçu normal l'est par CodeWorkspace)
        if (!fromFullscreen) return
        window.api.openExternalUrl(message.href).catch((err: unknown) => {
          notifyApiError('Ouverture du lien', err)
        })
      } else if (message.type === 'HTML_EXIT_FULLSCREEN') {
        if (!keepScroll(message)) captureCurrentFullscreenScroll()
        exitRenderFullscreen()
      } else if (message.type === 'HTML_TOGGLE_FULLSCREEN') {
        if (!keepScroll(message) && isRenderFullscreenRef.current) captureCurrentFullscreenScroll()
        handleToggleRenderFullscreen()
      } else if (message.type === 'NF_SHORTCUT') {
        // Raccourci tapé dans un aperçu : seules les actions autorisées à distance (jamais la suppression)
        const actionId = message.actionId
        if (SHORTCUT_ACTIONS.some((a) => a.id === actionId && a.remote)) {
          runShortcutActionRef.current(actionId)
        }
      } else if (message.type === 'OUTLINE_ACTIVE_HEADING') {
        // L'aperçu normal est suivi par CodeWorkspace
        if (!fromFullscreen) return
        const id = message.id || (message.line ? String(message.line) : null)
        if (id) setActiveHeadingId(id)
      } else if (message.type === 'REQUEST_ZOOM_CHANGE') {
        applyZoom((prev) => prev + message.zoomChange)
      } else if (message.type === 'HTML_SCROLL_UPDATE') {
        // Seulement l'iframe plein écran : l'aperçu normal est suivi par CodeWorkspace
        if (currentFile && fromFullscreen) keepScroll(message)
      } else if (message.type === 'PREVIEW_DOC_MUTATED') {
        // Seulement l'iframe plein écran (l'aperçu normal est traité par CodeWorkspace), et seulement
        // si elle affiche la note ouverte : sinon le HTML d'une autre note serait enregistré dans celle-ci
        if (!fromFullscreen) return
        if (
          !previewMatchesNote({
            previewFile: fullscreenSrcDocFileRef.current,
            currentFile: activeLoadedFileRef.current,
            contentFile: savedContentRef.current.file
          })
        ) {
          return
        }
        const newHtml = message.html.replace(/\r\n/g, '\n')
        lastFullscreenMutationTimeRef.current = Date.now()
        lastFullscreenEmittedHtmlRef.current = newHtml
        // Plus de normalisation automatique (inactivité, blur) : seul Shift+Alt+F reformate la note
        handleContentChange(newHtml)
        if (pendingFullscreenExitRef.current) {
          captureCurrentFullscreenScroll()
          exitRenderFullscreen()
        }
      } else if (message.type === 'OPEN_PDF_PAGE') {
        handleOpenPdfLink(message.href)
      } else if (message.type === 'NF_RENDER_MATH') {
        if (!fromFullscreen) return
        void renderSingleTexToSvg(message.tex, message.display).then((svg) => {
          fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
            { type: 'NF_MATH_SVG', id: message.id, svg },
            '*'
          )
        })
      } else if (message.type === 'NF_OPEN_CHART') {
        if (!fromFullscreen) return
        let parsedSpec: Partial<ChartSpec> | null = null
        if (message.chartSpec) {
          try {
            parsedSpec = JSON.parse(message.chartSpec) as Partial<ChartSpec>
          } catch {
            parsedSpec = null
          }
        } else if (message.tableHtml) {
          parsedSpec = inferChartSpecFromTableHtml(message.tableHtml)
        } else if (message.rawData !== undefined) {
          parsedSpec = { rawData: message.rawData }
        }
        setFullscreenChartModal({ open: true, initialSpec: parsedSpec, editId: message.editId })
      } else if (message.type === 'NF_INLINE_REQUEST') {
        // L'aperçu normal est servi par CodeWorkspace
        if (!fromFullscreen) return
        void answerPreviewInlineRequest(
          fullscreenHtmlIframeRef.current?.contentWindow,
          message,
          isCopilotEnabledRef.current
        )
      } else if (message.type === 'NF_RESIZE_CHART') {
        if (!fromFullscreen) return
        try {
          const parsed = JSON.parse(message.chartSpec) as ChartSpec
          const html = renderChartFigureHtml({
            ...parsed,
            width: message.width,
            height: message.height
          })
          fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
            { type: 'NF_INSERT_CHART', html, editId: message.editId },
            '*'
          )
        } catch {
          // ignore malformed chart spec
        }
      } else if (message.type === 'NF_UPDATE_CHART') {
        if (!fromFullscreen) return
        try {
          const parsed = JSON.parse(message.chartSpec) as ChartSpec
          const html = renderChartFigureHtml(parsed)
          fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
            { type: 'NF_INSERT_CHART', html, editId: message.editId },
            '*'
          )
        } catch {
          // ignore malformed chart spec
        }
      }
    }

    window.addEventListener('keydown', handleKeyDownCapture, true)
    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('keydown', handleKeyDownCapture, true)
      window.removeEventListener('message', handleMessage)
    }
  }, [
    currentFile,
    isHtml,
    isPdf,
    exitRenderFullscreen,
    handleToggleRenderFullscreen,
    applyZoom
  ])

  // Écouter directement les événements matériels globaux d'Electron (before-input-event)
  useEffect(() => {
    const unsubEscape = window.api?.onEscapePressed?.(() => {
      if (closeInsertMenu()) return
      if (previewKeepsEscape()) return
      if (isRenderFullscreenRef.current) {
        if (isHtml && fullscreenHtmlIframeRef.current?.contentWindow) {
          requestFullscreenExit()
          return
        }
        if (currentFile) {
          // Note HTML : position déjà rapportée par l'aperçu (HTML_SCROLL_UPDATE)
          if (!isPdf && !isHtml && fullscreenMarkdownRef.current) {
            try {
              const el = fullscreenMarkdownRef.current
              const max = el.scrollHeight - el.clientHeight
              const ratio = max > 0 ? el.scrollTop / max : 0
              localStorage.setItem(
                'markdown_scroll_' + currentFile,
                JSON.stringify({ ratio, scrollTop: el.scrollTop })
              )
            } catch (err) {
              console.debug('[App]', err)
            }
          }
        }
        exitRenderFullscreen()
      }
    })
    const unsubGoogle = window.api?.onGoogleLoginSuccess?.((service) => {
      if (service) {
        const wv = getActiveWebview()
        if (wv && typeof wv.reload === 'function') {
          try {
            console.log('[App] Connexion Google terminée, rechargement du webview IA...')
            wv.reload()
          } catch (_) {
            console.debug('[App]', _)
          }
        }
      }
    })
    return () => {
      unsubEscape?.()
      unsubGoogle?.()
    }
  }, [exitRenderFullscreen, handleToggleRenderFullscreen, currentFile, isHtml])

  // Surveillance et persistance du défilement dans l'éditeur Markdown (mode normal)
  useEffect(() => {
    if (isPdf || isHtml || isRenderFullscreen) return
    const container = markdownEditorContainerRef.current
    if (!container) return

    let scrollTimeout: any = null
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement
      if (
        target &&
        (target.classList.contains('w-md-editor-preview') ||
          target.classList.contains('w-md-editor-text-input') ||
          target.classList.contains('w-md-editor-text') ||
          target.tagName === 'TEXTAREA' ||
          target.classList.contains('w-md-editor-content'))
      ) {
        clearTimeout(scrollTimeout)
        scrollTimeout = setTimeout(() => {
          const max = target.scrollHeight - target.clientHeight
          const ratio = max > 0 ? target.scrollTop / max : 0
          if (currentFile) {
            try {
              localStorage.setItem(
                'markdown_scroll_' + currentFile,
                JSON.stringify({ ratio, scrollTop: target.scrollTop })
              )
            } catch (err) {
              console.debug('[App]', err)
            }
          }
          // Scroll-spy pour le plan Markdown
          const domHeadings = container.querySelectorAll('h1, h2, h3, h4, h5, h6')
          let activeId: string | null = null
          for (let i = 0; i < domHeadings.length; i++) {
            const rect = domHeadings[i].getBoundingClientRect()
            if (rect.top <= 140) {
              const text = domHeadings[i].textContent || ''
              activeId = slugifyHeading(text)
            } else {
              break
            }
          }
          if (activeId) {
            setActiveHeadingId(activeId)
          }
        }, 50)
      }
    }

    container.addEventListener('scroll', handleScroll, true)
    return () => {
      container.removeEventListener('scroll', handleScroll, true)
      clearTimeout(scrollTimeout)
    }
  }, [currentFile, isPdf, isHtml, isRenderFullscreen, editorMode])

  // Restauration de la position de lecture Markdown en mode normal (au chargement ou en quittant le plein écran)
  useEffect(() => {
    if (isPdf || isHtml || isRenderFullscreen) return
    if (!currentFile) return

    let savedRatio = 0
    let savedTop = 0
    try {
      const raw = localStorage.getItem('markdown_scroll_' + currentFile)
      if (raw) {
        const parsed = JSON.parse(raw)
        savedRatio = parsed.ratio || 0
        savedTop = parsed.scrollTop || 0
      }
    } catch (err) {
      console.debug('[App]', err)
    }

    if (savedRatio <= 0 && savedTop <= 0) return

    let userHasScrolled = false
    const onUserInteract = () => {
      userHasScrolled = true
    }
    const container = markdownEditorContainerRef.current
    if (container) {
      container.addEventListener('wheel', onUserInteract, { passive: true })
      container.addEventListener('touchmove', onUserInteract, { passive: true })
      container.addEventListener('keydown', onUserInteract, { passive: true })
    }

    const restore = () => {
      if (userHasScrolled) return
      const currentContainer = markdownEditorContainerRef.current
      if (!currentContainer) return
      const scrollEl = getMarkdownScrollElement(currentContainer)
      if (scrollEl) {
        const max = scrollEl.scrollHeight - scrollEl.clientHeight
        const targetTop = savedRatio > 0 && max > 0 ? savedRatio * max : savedTop
        if (targetTop > 0) {
          scrollEl.scrollTop = targetTop
        }
      }
    }

    restore()
    const raf = requestAnimationFrame(restore)
    const t1 = setTimeout(restore, 40)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t1)
      if (container) {
        container.removeEventListener('wheel', onUserInteract)
        container.removeEventListener('touchmove', onUserInteract)
        container.removeEventListener('keydown', onUserInteract)
      }
    }
  }, [currentFile, isPdf, isHtml, isRenderFullscreen, editorMode])

  // Restauration de la position de lecture Markdown dans le conteneur plein écran
  useEffect(() => {
    if (!isRenderFullscreen || isPdf || isHtml) return
    if (!currentFile) return

    let savedRatio = 0
    let savedTop = 0
    try {
      const raw = localStorage.getItem('markdown_scroll_' + currentFile)
      if (raw) {
        const parsed = JSON.parse(raw)
        savedRatio = parsed.ratio || 0
        savedTop = parsed.scrollTop || 0
      }
    } catch (err) {
      console.debug('[App]', err)
    }

    if (savedRatio <= 0 && savedTop <= 0) return

    let userHasScrolled = false
    const onUserInteract = () => {
      userHasScrolled = true
    }
    const el = fullscreenMarkdownRef.current
    if (el) {
      el.addEventListener('wheel', onUserInteract, { passive: true })
      el.addEventListener('touchmove', onUserInteract, { passive: true })
      el.addEventListener('keydown', onUserInteract, { passive: true })
    }

    const restore = () => {
      if (userHasScrolled) return
      const currentEl = fullscreenMarkdownRef.current
      if (currentEl) {
        const max = currentEl.scrollHeight - currentEl.clientHeight
        const targetTop = savedRatio > 0 && max > 0 ? savedRatio * max : savedTop
        if (targetTop > 0) {
          currentEl.scrollTop = targetTop
        }
      }
    }

    restore()
    const raf = requestAnimationFrame(restore)
    const t1 = setTimeout(restore, 40)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t1)
      if (el) {
        el.removeEventListener('wheel', onUserInteract)
        el.removeEventListener('touchmove', onUserInteract)
        el.removeEventListener('keydown', onUserInteract)
      }
    }
  }, [isRenderFullscreen, currentFile, isPdf, isHtml])

  // Extraction en temps réel (debouncée) du plan de document (Outline)
  useEffect(() => {
    if (!currentFile || isPdf) {
      setHeadings([])
      setActiveHeadingId(null)
      return
    }

    const timer = setTimeout(() => {
      const extracted = extractOutline(fileContent, isHtml ? 'html' : 'md')
      setHeadings(extracted)
    }, 200)

    return () => clearTimeout(timer)
  }, [fileContent, currentFile, isHtml, isPdf])

  // Clic sur un titre dans le plan de document (Outline)
  const handleSelectHeading = useCallback(
    (heading: OutlineHeading) => {
      setActiveHeadingId(heading.id)
      setTargetHeading({ ...heading, timestamp: Date.now() })

      // Scroll dans le preview HTML en mode plein écran
      if (isHtml && isRenderFullscreen && fullscreenHtmlIframeRef.current?.contentWindow) {
        fullscreenHtmlIframeRef.current.contentWindow.postMessage(
          {
            type: 'SCROLL_TO_HEADING',
            id: heading.id,
            line: heading.line,
            text: heading.text
          },
          '*'
        )
      }

      // Navigation dans le document Markdown si actif
      if (!isHtml && !isPdf) {
        const container = isRenderFullscreen
          ? fullscreenMarkdownRef.current
          : markdownEditorContainerRef.current
        if (container) {
          const domHeadings = container.querySelectorAll('h1, h2, h3, h4, h5, h6')
          let targetEl: Element | null = null
          for (let i = 0; i < domHeadings.length; i++) {
            const hText = domHeadings[i].textContent?.trim() || ''
            if (slugifyHeading(hText) === heading.id || hText === heading.text.trim()) {
              targetEl = domHeadings[i]
              break
            }
          }
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
        }
      }
    },
    [isHtml, isPdf, isRenderFullscreen]
  )

  // Global keyboard shortcuts logic
  // Action d'un raccourci, quelle que soit son origine (fenêtre, aperçu, panneau web via le main)
  const runShortcutAction = (actionId: string): void => {
    const toggleView = (view: 'recent' | 'workflow' | 'youtube'): void =>
      setActiveView((prev) => (prev === view ? 'all' : view))
    switch (actionId) {
      case 'create-note':
        handleCreateNote()
        break
      case 'create-folder':
        setIsSidebarCollapsed(false)
        window.dispatchEvent(new Event('nf-create-folder'))
        break
      case 'import-pdf':
        setIsSidebarCollapsed(false)
        window.dispatchEvent(new Event('nf-import-pdf'))
        break
      case 'delete-note':
        if (selectedFiles.length > 0) handleDeleteNotes(selectedFiles)
        break
      case 'open-search':
        setIsSearchOpen(true)
        break
      case 'open-recent':
        toggleView('recent')
        break
      case 'open-board':
        toggleView('workflow')
        break
      case 'open-youtube':
        toggleView('youtube')
        break
      case 'toggle-favorite':
        if (currentFile) {
          showClaudeToast(
            favorites.includes(currentFile) ? 'Retirée des favoris' : 'Ajoutée aux favoris'
          )
          void handleToggleFavorite(currentFile)
        }
        break
      case 'cycle-editor-mode':
        setReaderMode(false)
        setEditorMode((prev) => (prev === 'edit' ? 'live' : prev === 'live' ? 'preview' : 'edit'))
        break
      case 'mode-code':
        setReaderMode(false)
        setEditorMode('edit')
        break
      case 'mode-split':
        setReaderMode(false)
        setEditorMode('live')
        break
      case 'mode-preview':
        setReaderMode(false)
        setEditorMode('preview')
        break
      case 'toggle-reader': {
        const next = !readerMode
        setReaderMode(next)
        showClaudeToast(
          next ? 'Mode lecture : Ctrl+Maj+M pour modifier à nouveau' : 'Mode lecture désactivé'
        )
        break
      }
      case 'side-next':
      case 'side-prev':
        if (sideTabs.tabs.length < 2) {
          showClaudeToast(
            sideTabs.tabs.length === 0
              ? 'Aucun élément ouvert à côté'
              : 'Un seul élément ouvert à côté'
          )
          break
        }
        stepSide(actionId === 'side-next' ? 1 : -1)
        break
      case 'open-history':
        if (currentFile && !isPdf) setIsHistoryOpen(true)
        break
      case 'open-export':
        if (currentFile && !isPdf) setIsExportOpen(true)
        break
      case 'toggle-outline':
        handleToggleOutline()
        break
      case 'toggle-zen':
        setIsZenMode((prev) => !prev)
        break
      case 'toggle-fullscreen':
        handleToggleRenderFullscreen()
        break
      case 'toggle-insert-bar':
        if (isHtml) toggleInsertBar(isRenderFullscreenRef.current)
        break
      case 'open-math-palette':
        if (!isHtml || isPdf) break
        if (isRenderFullscreenRef.current) {
          fullscreenHtmlIframeRef.current?.contentWindow?.postMessage({ type: 'NF_OPEN_MATH' }, '*')
        } else {
          window.dispatchEvent(new Event('nf-open-math'))
        }
        break
      case 'toggle-sidebar':
        setIsSidebarCollapsed((prev) => !prev)
        break
      case 'toggle-claude':
        handleToggleAi()
        break
      case 'switch-ai': {
        const order: AIProvider[] = ['agent', 'claude', 'chatgpt', 'gemini']
        const names: Record<AIProvider, string> = {
          agent: 'Agent local',
          claude: 'Claude',
          chatgpt: 'ChatGPT',
          gemini: 'Gemini'
        }
        const next = order[(order.indexOf(activeAI) + 1) % order.length]
        handleSelectAI(next)
        setShowAIWorkspace(true)
        showClaudeToast(`Assistant : ${names[next]}`)
        break
      }
      case 'send-to-ai':
        if (!currentFile || isPdf) break
        if (activeAI === 'agent') {
          showClaudeToast('L’envoi de la note se fait vers Claude, ChatGPT ou Gemini')
          break
        }
        setShowAIWorkspace(true)
        void sendToClaude(fileContent)
        break
      case 'zoom-in':
      case 'zoom-out':
      case 'zoom-reset': {
        // Un lecteur PDF visé (dernier cliqué, ou le principal) zoome lui-même ; sinon, zoom des notes
        const dir = actionId === 'zoom-in' ? 'in' : actionId === 'zoom-out' ? 'out' : 'reset'
        const pdfZoom = new CustomEvent('nf-pdf-zoom', { detail: dir, cancelable: true })
        window.dispatchEvent(pdfZoom)
        if (pdfZoom.defaultPrevented) break
        applyZoom(dir === 'in' ? (prev) => prev + 10 : dir === 'out' ? (prev) => prev - 10 : 100)
        break
      }
      case 'open-settings':
        setIsSettingsOpen((prev) => !prev)
        break
      default:
        console.debug('[Raccourcis] action inconnue', actionId)
    }
  }
  const runShortcutActionRef = useRef(runShortcutAction)
  runShortcutActionRef.current = runShortcutAction

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (notesToDelete.length > 0) {
        if (e.key === 'Escape') {
          e.preventDefault()
          setNotesToDelete([])
        } else if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
          // Sur un bouton, Entrée l'active : « Annuler » ne doit pas supprimer
          e.preventDefault()
          confirmDeleteNotes()
        }
        return
      }

      if (recordingUuid || isSettingsOpen) return

      const activeEl = document.activeElement
      const isTyping =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          (activeEl as HTMLElement).isContentEditable ||
          Boolean(activeEl.closest?.('.monaco-editor')))

      const match = matchShortcut(shortcutsRef.current, e)
      if (match) {
        // Une touche seule (Suppr) n'agit pas pendant la saisie
        if (isTyping && needsModifier(match)) return
        e.preventDefault()
        e.stopPropagation()
        runShortcutActionRef.current(match.actionId)
        return
      }
      if (e.key === 'Escape' && isZenMode) setIsZenMode(false)
    }

    // Phase de capture : avant Monaco, qui garde pour lui certaines combinaisons (Ctrl+Maj+O…)
    window.addEventListener('keydown', handleGlobalKeyDown, true)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true)
  }, [isSettingsOpen, recordingUuid, notesToDelete, isZenMode, confirmDeleteNotes])

  // Recording shortcut combination keydown handler
  useEffect(() => {
    if (!recordingUuid || !isSettingsOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()

      if (e.key === 'Escape') {
        setRecordingUuid(null)
        setShortcuts((prev) => {
          const item = prev.find((m) => m.uuid === recordingUuid)
          if (item && !item.key) {
            return prev.filter((m) => m.uuid !== recordingUuid)
          }
          return prev
        })
        return
      }

      const key = e.key.toLowerCase()
      if (['control', 'shift', 'alt', 'meta'].includes(key)) {
        return
      }

      setShortcuts((prev) => {
        const updated = prev.map((m) => {
          if (m.uuid === recordingUuid) {
            return {
              ...m,
              key: e.key,
              ctrlKey: e.ctrlKey,
              shiftKey: e.shiftKey,
              altKey: e.altKey
            }
          }
          return m
        })
        localStorage.setItem('note-app-shortcuts', JSON.stringify(updated))
        return updated
      })

      setRecordingUuid(null)
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [recordingUuid, isSettingsOpen])

  // Reset recording if settings panel is closed
  useEffect(() => {
    if (!isSettingsOpen) {
      setRecordingUuid(null)
    }
  }, [isSettingsOpen])

  const formatShortcut = (s: ShortcutMapping): string => formatShortcutLabel(s)

  // Combinaisons utilisables depuis l'aperçu et les panneaux web (jamais la suppression)
  const shortcutCombos = useMemo(() => remoteCombos(shortcuts), [shortcuts])
  useEffect(() => {
    window.api
      ?.setShortcutKeys?.(shortcutCombos)
      .then((res) => {
        if (!res.success) console.error('[Raccourcis]', res.error)
      })
      .catch((err: unknown) => console.error('[Raccourcis]', err))
  }, [shortcutCombos])

  useEffect(() => {
    if (!isRenderFullscreen || !isHtml) return
    fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
      { type: 'SET_SHORTCUTS', combos: shortcutCombos },
      '*'
    )
  }, [shortcutCombos, isRenderFullscreen, isHtml])

  const [isExportingClaude, setIsExportingClaude] = useState(false)
  const [isSavingClaudeOffline, setIsSavingClaudeOffline] = useState(false)
  const [isSendingToClaude, setIsSendingToClaude] = useState(false)
  const [claudeNotification, setClaudeNotification] = useState<string | null>(null)

  const showClaudeToast = (msg: string) => {
    setClaudeNotification(msg)
    setTimeout(() => setClaudeNotification(null), 3000)
  }

  const sendToClaude = async (prompt: string) => {
    const webview = webviewRef.current
    if (!webview) {
      console.error("La Webview Claude.ai n'est pas disponible.")
      return
    }

    setIsSendingToClaude(true)

    const script = `
      (async () => {
        const editor = document.querySelector('div[contenteditable="true"]') ||
                       document.querySelector('#prompt-textarea') ||
                       document.querySelector('textarea') ||
                       document.querySelector('.ql-editor');
        if (!editor) {
          console.error("Zone de saisie IA non trouvée");
          return false;
        }

        editor.focus();
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(editor);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }

        const inserted = document.execCommand('insertText', false, ${JSON.stringify(prompt)});
        if (!inserted) {
          if ('value' in editor) {
            (editor as any).value = ${JSON.stringify(prompt)};
          } else {
            editor.textContent = ${JSON.stringify(prompt)};
          }
        }

        try {
          editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ${JSON.stringify(prompt)} }));
        } catch (_) {
          editor.dispatchEvent(new Event('input', { bubbles: true }));
        }
        editor.dispatchEvent(new Event('change', { bubbles: true }));

        await new Promise(resolve => setTimeout(resolve, 400));

        // Dispatch Enter keydown on editor
        const enterEvt = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true });
        editor.dispatchEvent(enterEvt);

        const selectors = [
          'button[aria-label*="Send Message" i]',
          'button[aria-label*="Send message" i]',
          'button[aria-label*="Send prompt" i]',
          'button[aria-label*="Send" i]',
          'button[aria-label*="Envoyer" i]',
          'button[aria-label*="Submit" i]',
          'button[type="submit"]',
          'fieldset button:not([disabled])'
        ];

        let sendButton = null;
        for (const selector of selectors) {
          try {
            const btn = document.querySelector(selector);
            if (btn && !btn.disabled) {
              sendButton = btn;
              break;
            }
          } catch (e) {}
        }

        if (!sendButton) {
          const buttons = Array.from(document.querySelectorAll('button'));
          sendButton = buttons.find(btn => {
            const label = (btn.getAttribute('aria-label') || '').toLowerCase();
            const text = (btn.innerText || '').toLowerCase();
            return (label.includes('send') || label.includes('envoyer') || label.includes('submit') ||
                    text.includes('send') || text.includes('envoyer') || text.includes('submit')) && !btn.disabled;
          });
        }

        if (sendButton) {
          sendButton.focus();
          sendButton.click();
          return true;
        }

        return true;
      })()
    `

    try {
      const success = await webview.executeJavaScript(script)
      const currentAIName =
        activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'
      if (success) {
        showClaudeToast(`Note envoyée à ${currentAIName}`)
      } else {
        showClaudeToast("Échec de l'envoi")
      }
    } catch (error) {
      console.error("Erreur d'exécution JavaScript dans la webview :", error)
      showClaudeToast("Erreur d'envoi")
    } finally {
      setTimeout(() => setIsSendingToClaude(false), 1200)
    }
  }

  // Enregistrer la page de Claude/ChatGPT/Gemini en HTML hors-ligne complet avec fidélité 100%
  const saveClaudePageOfflineHtml = async () => {
    const webview = webviewRef.current
    if (!webview) return
    setIsSavingClaudeOffline(true)
    const currentAIName =
      activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'

    const script = `
      (() => {
        try {
          const aiName = ${JSON.stringify(currentAIName)};

          // 1. Détection du titre de la conversation
          let title = '';
          const titleCandidates = [
            document.querySelector('[data-testid="chat-title"]'),
            document.querySelector('button[data-testid="chat-menu-trigger"]'),
            document.querySelector('h1'),
            document.querySelector('.font-tiempos'),
            document.querySelector('title')
          ];
          for (const el of titleCandidates) {
            if (el && el.innerText && el.innerText.trim()) {
              title = el.innerText.trim();
              break;
            }
          }
          if (!title) title = document.title || ('Discussion ' + aiName);
          title = title.replace(new RegExp(aiName, 'gi'), '').replace(/^[-–—\\s]+|[-–—\\s]+$/g, '').trim() || ('Discussion ' + aiName);

          // 2. Détection du thème
          const isDark = document.documentElement.classList.contains('dark') ||
                         document.body.classList.contains('dark') ||
                         document.documentElement.getAttribute('data-theme') === 'dark' ||
                         window.matchMedia('(prefers-color-scheme: dark)').matches;

          // 3. Extraction de TOUS les styles CSS de la page
          let stylesMarkup = '';
          document.querySelectorAll('style').forEach((s) => {
            stylesMarkup += s.outerHTML + '\\n';
          });
          document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
            if (l.href) {
              stylesMarkup += '<link rel="stylesheet" href="' + l.href + '">\\n';
            }
          });

          // 4. Clonage du conteneur de discussion
          const mainEl = document.querySelector('main') || document.querySelector('[role="main"]') || document.body;
          const clone = mainEl.cloneNode(true);

          // Nettoyage complet : formulaires, sr-only, nav Claude, boutons parasites, MessageActions
          clone.querySelectorAll(
            'form, fieldset, textarea, ' +
            '[data-testid="chat-input"], [data-testid="prompt-textarea"], ' +
            '[contenteditable="true"], ' +
            'button[aria-label="Send message"], button[aria-label="Envoyer"], button[aria-label="Send prompt"], ' +
            'h2[data-find-omitted], span[data-find-omitted], .sr-only, h2.sr-only, ' +
            '[data-testid*="announcer"], [role="status"], [aria-live="polite"], ' +
            '[data-testid*="collapse-button"], ' +
            '[data-cds="MessageActions"], ' +
            '[data-testid="chat-header"], .dframe-header, ' +
            'button[aria-controls]'
          ).forEach((el) => el.remove());

          // Débloquer la troncature (clamp) des messages utilisateur
          clone.querySelectorAll('[style*="max-height"]').forEach((el) => {
            el.style.maxHeight = 'none';
            el.style.maskImage = 'none';
            el.style.webkitMaskImage = 'none';
          });

          // Supprimer les classes Tailwind de troncature sur les éléments clampés
          clone.querySelectorAll('[class*="mask-image"]').forEach((el) => {
            el.className = el.className.replace(/[mask-image:[^]]+]/g, '');
          });

          // URLs absolues pour les images
          clone.querySelectorAll('img').forEach((img) => {
            if (img.src) img.src = img.src;
          });

          const htmlClass = document.documentElement.className || (isDark ? 'dark' : '');
          const htmlTheme = document.documentElement.getAttribute('data-theme') || (isDark ? 'dark' : 'light');
          const bodyClass = document.body.className || '';
          const bodyBg = isDark ? '#1a1918' : '#faf9f5';
          const bodyColor = isDark ? '#f4f4f5' : '#18181b';

          const pillStyles = {
            Claude: { bg: 'rgba(217, 119, 87, 0.15)', border: 'rgba(217, 119, 87, 0.35)', color: '#e88d71' },
            ChatGPT: { bg: 'rgba(16, 163, 127, 0.12)', border: 'rgba(16, 163, 127, 0.3)', color: '#10a37f' },
            Gemini: { bg: 'rgba(66, 133, 244, 0.12)', border: 'rgba(66, 133, 244, 0.3)', color: '#4285f4' }
          }[aiName] || { bg: 'rgba(217, 119, 87, 0.15)', border: 'rgba(217, 119, 87, 0.35)', color: '#e88d71' };

          const now = new Date();
          const dateStr = now.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
          const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

          const fullHtml = '<!DOCTYPE html>\\n' +
            '<html lang="fr" class="' + htmlClass + '" data-theme="' + htmlTheme + '">\\n' +
            '<head>\\n' +
            '  <meta charset="utf-8">\\n' +
            '  <meta name="viewport" content="width=device-width, initial-scale=1">\\n' +
            '  <title>' + title.replace(/</g, '&lt;').replace(/>/g, '&gt;') + ' - ' + aiName + '</title>\\n' +
            stylesMarkup +
            '  <style>\\n' +
            '    html, body {\\n' +
            '      margin: 0 !important;\\n' +
            '      padding: 0 !important;\\n' +
            '      background-color: ' + bodyBg + ' !important;\\n' +
            '      color: ' + bodyColor + ' !important;\\n' +
            '      min-height: 100vh;\\n' +
            '      overflow-y: auto !important;\\n' +
            '      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;\\n' +
            '    }\\n' +
            '    .sr-only, h2.sr-only, [data-find-omitted], [data-testid*="announcer"], [role="status"], [aria-live="polite"], span[hidden] {\\n' +
            '      display: none !important;\\n' +
            '    }\\n' +
            '    main {\\n' +
            '      max-width: 820px !important;\\n' +
            '      margin: 0 auto !important;\\n' +
            '      padding: 24px 20px 100px 20px !important;\\n' +
            '      box-sizing: border-box !important;\\n' +
            '    }\\n' +
            '    /* USER MESSAGE BUBBLE */\\n' +
            '    [data-perf-row="human"] {\\n' +
            '      display: flex !important;\\n' +
            '      flex-direction: column !important;\\n' +
            '      align-items: flex-end !important;\\n' +
            '      margin: 28px 0 !important;\\n' +
            '      width: 100% !important;\\n' +
            '    }\\n' +
            '    [data-user-scope] {\\n' +
            '      display: flex !important;\\n' +
            '      justify-content: flex-end !important;\\n' +
            '      width: 100% !important;\\n' +
            '      background: transparent !important;\\n' +
            '      border: none !important;\\n' +
            '      box-shadow: none !important;\\n' +
            '    }\\n' +
            '    [data-cds="UserMessage"] {\\n' +
            '      display: flex !important;\\n' +
            '      flex-direction: column !important;\\n' +
            '      align-items: flex-end !important;\\n' +
            '      max-width: 85% !important;\\n' +
            '      background: transparent !important;\\n' +
            '      border: none !important;\\n' +
            '    }\\n' +
            '    [data-cds="UserMessage"] > div, [data-testid="user-message"] {\\n' +
            '      background-color: ' + (isDark ? '#2b2a27' : '#f0eee6') + ' !important;\\n' +
            '      color: ' + (isDark ? '#ffffff' : '#18181b') + ' !important;\\n' +
            '      border: 1px solid ' + (isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)') + ' !important;\\n' +
            '      border-radius: 1.25rem !important;\\n' +
            '      padding: 14px 20px !important;\\n' +
            '      box-shadow: 0 4px 14px ' + (isDark ? 'rgba(0, 0, 0, 0.25)' : 'rgba(0, 0, 0, 0.06)') + ' !important;\\n' +
            '      font-size: 14.5px !important;\\n' +
            '      line-height: 1.55 !important;\\n' +
            '      white-space: pre-wrap !important;\\n' +
            '      word-break: break-word !important;\\n' +
            '    }\\n' +
            '    [data-cds="UserMessage"] [style*="max-height"] {\\n' +
            '      max-height: none !important;\\n' +
            '      mask-image: none !important;\\n' +
            '      -webkit-mask-image: none !important;\\n' +
            '    }\\n' +
            '    /* ASSISTANT MESSAGE */\\n' +
            '    [data-perf-row="assistant"] {\\n' +
            '      display: flex !important;\\n' +
            '      flex-direction: column !important;\\n' +
            '      align-items: flex-start !important;\\n' +
            '      margin: 16px 0 36px 0 !important;\\n' +
            '      width: 100% !important;\\n' +
            '      color: ' + bodyColor + ' !important;\\n' +
            '    }\\n' +
            '    [data-cds="AssistantMessage"], .prose {\\n' +
            '      color: ' + bodyColor + ' !important;\\n' +
            '      font-size: 15px !important;\\n' +
            '      line-height: 1.68 !important;\\n' +
            '      width: 100% !important;\\n' +
            '    }\\n' +
            '    .offline-page-bar {\\n' +
            '      position: sticky !important;\\n' +
            '      top: 0 !important;\\n' +
            '      z-index: 9999 !important;\\n' +
            '      background: ' + (isDark ? 'rgba(26, 25, 24, 0.95)' : 'rgba(250, 249, 245, 0.95)') + ' !important;\\n' +
            '      backdrop-filter: blur(10px) !important;\\n' +
            '      border-bottom: 1px solid ' + (isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)') + ' !important;\\n' +
            '      padding: 10px 24px !important;\\n' +
            '      display: flex !important;\\n' +
            '      align-items: center !important;\\n' +
            '      justify-content: space-between !important;\\n' +
            '      font-size: 12px !important;\\n' +
            '      color: ' + (isDark ? '#a1a1aa' : '#71717a') + ' !important;\\n' +
            '    }\\n' +
            '    .offline-pill {\\n' +
            '      display: inline-flex !important;\\n' +
            '      align-items: center !important;\\n' +
            '      gap: 6px !important;\\n' +
            '      padding: 3px 10px !important;\\n' +
            '      border-radius: 999px !important;\\n' +
            '      background: ' + pillStyles.bg + ' !important;\\n' +
            '      border: 1px solid ' + pillStyles.border + ' !important;\\n' +
            '      color: ' + pillStyles.color + ' !important;\\n' +
            '      font-weight: 600 !important;\\n' +
            '      font-size: 11.5px !important;\\n' +
            '    }\\n' +
            '    .offline-copy-code-btn {\\n' +
            '      position: absolute;\\n' +
            '      top: 8px;\\n' +
            '      right: 8px;\\n' +
            '      padding: 3px 8px;\\n' +
            '      font-size: 11px;\\n' +
            '      background: rgba(255, 255, 255, 0.1);\\n' +
            '      border: 1px solid rgba(255, 255, 255, 0.15);\\n' +
            '      border-radius: 4px;\\n' +
            '      color: #fff;\\n' +
            '      cursor: pointer;\\n' +
            '      z-index: 10;\\n' +
            '    }\\n' +
            '    .offline-copy-code-btn:hover { background: rgba(255, 255, 255, 0.2); }\\n' +
            '    pre { position: relative; }\\n' +
            '  </style>\\n' +
            '</head>\\n' +
            '<body class="' + bodyClass + '">\\n' +
            '  <header class="offline-page-bar">\\n' +
            '    <div style="display: flex; align-items: center; gap: 8px;">\\n' +
            '      <span class="offline-pill">Page Hors-Ligne • ' + aiName + '</span>\\n' +
            '      <strong style="color: ' + (isDark ? '#f4f4f5' : '#18181b') + ';">' + title.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</strong>\\n' +
            '    </div>\\n' +
            '    <div>Sauvegardée le ' + dateStr + ' à ' + timeStr + '</div>\\n' +
            '  </header>\\n' +
            '  <main>\\n' +
            clone.innerHTML +
            '  </main>\\n' +
            '  <script>\\n' +
            '    document.querySelectorAll("pre").forEach(function(p) {\\n' +
            '      var c = p.querySelector("code") || p;\\n' +
            '      var b = document.createElement("button");\\n' +
            '      b.className = "offline-copy-code-btn";\\n' +
            '      b.innerText = "Copier";\\n' +
            '      b.onclick = function() {\\n' +
            '        navigator.clipboard.writeText(c.innerText).then(function() {\\n' +
            '          b.innerText = "Copié !";\\n' +
            '          setTimeout(function() { b.innerText = "Copier"; }, 2000);\\n' +
            '        });\\n' +
            '      };\\n' +
            '      p.appendChild(b);\\n' +
            '    });\\n' +
            '  <\\/script>\\n' +
            '</body>\\n' +
            '</html>';

          return { success: true, title, html: fullHtml };
        } catch (e) {
          return { success: false, error: String(e) };
        }
      })()
    `

    try {
      const res = await webview.executeJavaScript(script)
      if (res && res.success && res.html) {
        let folder = ''
        if (currentFile && currentFile.includes('/')) {
          folder = currentFile.substring(0, currentFile.lastIndexOf('/'))
        }

        const cleanTitle =
          res.title.replace(/[\\\\/:*?"<>|]/g, '-').trim() || `Page ${currentAIName}`
        const dateStr = new Date().toISOString().slice(0, 10)
        const baseName = folder
          ? `${folder}/${cleanTitle} (${dateStr})`
          : `${cleanTitle} (${dateStr})`
        let fileName = `${baseName}.html`
        let count = 1
        while (files.includes(fileName)) {
          fileName = `${baseName} (${count}).html`
          count++
        }

        ensureSuccess(await window.api.writeNote(fileName, res.html))
        await fetchFiles()
        setSelectedFiles([fileName])
        showClaudeToast(`Page ${currentAIName} sauvegardée en HTML hors-ligne`)
      } else {
        showClaudeToast('Impossible de capturer la page')
      }
    } catch (err) {
      console.error('Erreur sauvegarde hors-ligne:', err)
      showClaudeToast(`Erreur lors de la capture de la page : ${describeApiError(err)}`)
    } finally {
      setIsSavingClaudeOffline(false)
    }
  }

  // Exporter toute la discussion active vers une nouvelle note Markdown
  const exportClaudeDiscussion = async () => {
    const webview = webviewRef.current
    if (!webview) return
    setIsExportingClaude(true)
    const currentAIName =
      activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'

    const script = `
      (() => {
        try {
          const aiName = ${JSON.stringify(currentAIName)};
          let title = '';
          const titleCandidates = [
            document.querySelector('[data-testid="chat-title"]'),
            document.querySelector('button[data-testid="chat-menu-trigger"]'),
            document.querySelector('h1'),
            document.querySelector('.font-tiempos')
          ];
          for (const el of titleCandidates) {
            if (el && el.innerText && el.innerText.trim()) {
              title = el.innerText.trim();
              break;
            }
          }
          if (!title) title = document.title || ('Discussion ' + aiName);
          title = title.replace(new RegExp(aiName, 'gi'), '').replace(/^[-–—\\s]+|[-–—\\s]+$/g, '').trim() || ('Discussion ' + aiName);

          const chatContainer = document.querySelector('main') || document.body;
          const allElements = Array.from(chatContainer.querySelectorAll('.font-user-message, .font-claude-message, [data-testid="user-message"], [data-message-author-role="user"], [data-message-author-role="assistant"], user-query, model-response'));
          const genericMsgs = Array.from(document.querySelectorAll('.font-claude-message, [data-message-author-role="assistant"], model-response, .markdown'));

          let markdown = '# ' + title + '\\n\\n';
          markdown += '> *Discussion exportée depuis ' + aiName + ' le ' + new Date().toLocaleDateString('fr-FR') + ' à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '*\\n\\n---\\n\\n';

          if (allElements.length > 0) {
            allElements.forEach((el) => {
              const isUser = el.classList.contains('font-user-message') ||
                             el.getAttribute('data-testid') === 'user-message' ||
                             el.getAttribute('data-message-author-role') === 'user' ||
                             el.tagName.toLowerCase() === 'user-query';
              const sender = isUser ? '**Vous**' : ('**' + aiName + '**');
              const text = (el.innerText || el.textContent || '').trim();
              if (text) {
                markdown += '### ' + sender + '\\n\\n' + text + '\\n\\n---\\n\\n';
              }
            });
          } else if (genericMsgs.length > 0) {
            genericMsgs.forEach((el, idx) => {
              const text = (el.innerText || el.textContent || '').trim();
              if (text) {
                markdown += '### **Réponse ' + aiName + ' ' + (idx + 1) + '**\\n\\n' + text + '\\n\\n---\\n\\n';
              }
            });
          } else {
            return { success: false, reason: 'Aucun message détecté dans la discussion' };
          }

          return { success: true, title, markdown };
        } catch (e) {
          return { success: false, error: String(e) };
        }
      })()
    `

    try {
      const res = await webview.executeJavaScript(script)
      if (res && res.success && res.markdown) {
        let folder = ''
        if (currentFile && currentFile.includes('/')) {
          folder = currentFile.substring(0, currentFile.lastIndexOf('/'))
        }

        const cleanTitle =
          res.title.replace(/[\\\\/:*?"<>|]/g, '-').trim() || `Discussion ${currentAIName}`
        const dateStr = new Date().toISOString().slice(0, 10)
        const fileName = folder
          ? `${folder}/${cleanTitle} (${dateStr}).md`
          : `${cleanTitle} (${dateStr}).md`

        const createdPath = await window.api.createNoteWithContent(fileName, res.markdown)
        await fetchFiles()
        setSelectedFiles([createdPath || fileName])
        showClaudeToast('Discussion exportée en note')
      } else {
        showClaudeToast('Aucun message détecté à exporter')
      }
    } catch (err) {
      console.error('Erreur export discussion:', err)
      showClaudeToast(`Erreur lors de l'exportation : ${describeApiError(err)}`)
    } finally {
      setIsExportingClaude(false)
    }
  }

  // Récupérer et insérer la dernière réponse de l'IA active directement dans la note courante
  const importLastClaudeMessage = async () => {
    const webview = webviewRef.current
    if (!webview) return
    const currentAIName =
      activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'

    const script = `
      (() => {
        try {
          const aiMsgs = Array.from(document.querySelectorAll('.font-claude-message, [data-message-author-role="assistant"], model-response, message-content, .response-container'));
          if (aiMsgs.length === 0) return { success: false };
          const lastMsg = aiMsgs[aiMsgs.length - 1];
          const text = (lastMsg.innerText || lastMsg.textContent || '').trim();
          return { success: true, text };
        } catch (e) {
          return { success: false, error: String(e) };
        }
      })()
    `

    try {
      const res = await webview.executeJavaScript(script)
      if (res && res.success && res.text) {
        const current = fileContentRef.current
        const separator = current.trim() ? '\n\n---\n\n' : ''
        const updated = current + separator + res.text
        setFileContent(updated)
        fileContentRef.current = updated
        if (activeLoadedFileRef.current) {
          if (!(await saveOpenNote(activeLoadedFileRef.current, updated))) return
        }
        showClaudeToast('Réponse insérée dans la note')
      } else {
        showClaudeToast(`Aucune réponse ${currentAIName} trouvée`)
      }
    } catch (err) {
      console.error('Erreur récupération message:', err)
      showClaudeToast(`Erreur de récupération : ${describeApiError(err)}`)
    }
  }

  const isDragging = useRef(false)

  const handleResize = (e: MouseEvent | React.MouseEvent) => {
    if (!isDragging.current) return
    const clientX = 'clientX' in e ? e.clientX : 0
    const currentSidebarWidth = isSidebarCollapsed ? 0 : sidebarWidth
    const minEditorWidth = 180
    const minClaudeWidth = 360
    const availableForContent = window.innerWidth - currentSidebarWidth
    const maxClaudeWidth = Math.max(minClaudeWidth, availableForContent - minEditorWidth)

    const newWidth = window.innerWidth - clientX
    const clamped = Math.max(minClaudeWidth, Math.min(newWidth, maxClaudeWidth))
    setAiWidth(clamped)
  }

  const stopResize = () => {
    isDragging.current = false
    setIsResizing(false)
    try {
      localStorage.setItem('claude_panel_width', String(aiWidthRef.current))
    } catch (err) {
      console.debug('[App]', err)
    }
    document.removeEventListener('mousemove', handleResize as any)
    document.removeEventListener('mouseup', stopResize)
    window.removeEventListener('mouseup', stopResize)
  }

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    isDragging.current = true
    setIsResizing(true)
    document.addEventListener('mousemove', handleResize as any)
    document.addEventListener('mouseup', stopResize)
    window.addEventListener('mouseup', stopResize)
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-color-mode', 'dark')
  }, [])

  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleResize)
      document.removeEventListener('mouseup', stopResize)
      window.removeEventListener('mouseup', stopResize)
    }
  }, [])

  // Sidebar resize handlers
  const handleSidebarResize = (e: MouseEvent) => {
    if (!sidebarDragging.current) return
    const newWidth = e.clientX
    if (newWidth > 150 && newWidth < 600) {
      setSidebarWidth(newWidth)
    }
  }

  const stopSidebarResize = () => {
    sidebarDragging.current = false
    setIsSidebarResizing(false)
    document.removeEventListener('mousemove', handleSidebarResize)
    document.removeEventListener('mouseup', stopSidebarResize)
    window.removeEventListener('mouseup', stopSidebarResize)
  }

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault()
    sidebarDragging.current = true
    setIsSidebarResizing(true)
    document.addEventListener('mousemove', handleSidebarResize)
    document.addEventListener('mouseup', stopSidebarResize)
    window.addEventListener('mouseup', stopSidebarResize)
  }

  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleSidebarResize)
      document.removeEventListener('mouseup', stopSidebarResize)
      window.removeEventListener('mouseup', stopSidebarResize)
    }
  }, [])

  // Écouteurs de sécurité globaux pour éviter que l'overlay de resize reste bloqué
  useEffect(() => {
    const handleSafetyRelease = () => {
      if (isResizing || isDragging.current) stopResize()
      if (isSidebarResizing || sidebarDragging.current) stopSidebarResize()
    }
    window.addEventListener('mouseup', handleSafetyRelease)
    window.addEventListener('blur', handleSafetyRelease)
    return () => {
      window.removeEventListener('mouseup', handleSafetyRelease)
      window.removeEventListener('blur', handleSafetyRelease)
    }
  }, [isResizing, isSidebarResizing])

  // Synchronisation des snippets vers l'iframe plein écran lors de mises à jour
  useEffect(() => {
    if (snippets.length === 0) return
    if (fullscreenHtmlIframeRef.current?.contentWindow) {
      fullscreenHtmlIframeRef.current.contentWindow.postMessage(
        {
          type: 'UPDATE_PREVIEW_SNIPPETS',
          snippets
        },
        '*'
      )
    }
  }, [snippets])

  // Écran d'accueil : les 5 notes modifiées le plus récemment (un seul parcours de l'arbre)
  const recentNotes = useMemo(() => {
    const mtimes = new Map<string, number>()
    const walk = (nodes: TreeNode[]): void => {
      for (const node of nodes) {
        if (node.type === 'folder') walk(node.children ?? [])
        else mtimes.set(node.relativePath, node.mtime ?? 0)
      }
    }
    walk(treeNodes)
    return files
      .filter((f) => f !== '__claude_code__')
      .map((file) => ({ file, mtime: mtimes.get(file) ?? 0 }))
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 5)
  }, [files, treeNodes])

  // Préparation mémoïsée du HTML plein écran pour éviter tout rechargement d'iframe pendant le défilement et la frappe
  const fullscreenHtmlSrcDoc = useMemo(() => {
    // Contenu de la note ouverte pas encore chargé (ou encore celui de la note précédente) : écran neutre
    if (!currentFile || loadedContentFile !== currentFile) {
      fullscreenSrcDocFileRef.current = null
      return PREVIEW_LOADING_SRCDOC
    }
    // Hors plein écran, l'iframe n'existe pas : en y revenant, elle est neuve et doit recevoir le contenu
    // actuel, jamais le srcDoc gelé d'avant (sinon le texte tapé entre-temps n'apparaissait pas)
    if (!isRenderFullscreen) {
      lastFullscreenSrcDocRef.current = ''
      lastFullscreenEmittedHtmlRef.current = ''
      lastFullscreenMutationTimeRef.current = 0
      return PREVIEW_LOADING_SRCDOC
    }
    // Tant que l'utilisateur reste en plein écran sur la même note, ne jamais recharger
    // l'iframe (l'iframe plein écran est la source directe des modifications).
    if (lastFullscreenSrcDocRef.current && fullscreenSrcDocFileRef.current === currentFile) {
      return lastFullscreenSrcDocRef.current
    }

    let savedRatio = 0
    let savedScrollY = 0
    try {
      const saved = localStorage.getItem('html_scroll_' + currentFile)
      if (saved) {
        const parsed = JSON.parse(saved)
        savedRatio = parsed.ratio || 0
        savedScrollY = parsed.scrollY || 0
      }
    } catch (err) {
      console.debug('[App]', err)
    }
    const prepared = prepareHtmlPreview(
      fileContent,
      savedRatio,
      savedScrollY,
      snippets,
      !readerMode,
      currentFile || '',
      // Jetons à part : l'aperçu caché sous le plein écran se rend à chaque pause de frappe et faisait
      // expirer celui du plein écran (figé), dont toute la saisie était alors refusée puis perdue
      'fullscreen'
    )
    lastFullscreenSrcDocRef.current = prepared
    fullscreenSrcDocFileRef.current = currentFile
    return prepared
  }, [fileContent, currentFile, snippets, loadedContentFile, isRenderFullscreen, readerMode])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        backgroundColor: 'var(--app-bg)',
        color: 'var(--text-primary)',
        fontFamily: 'inherit',
        margin: 0,
        padding: 0,
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          position: 'relative'
        }}
      >
      {/* Overlay transparent global pendant le resize pour empêcher le webview et les iframes de bloquer la souris */}
      {(isResizing || isSidebarResizing) && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999999,
            cursor: 'col-resize',
            userSelect: 'none',
            backgroundColor: 'transparent'
          }}
          onMouseMove={(e) => {
            if (isResizing) handleResize(e.nativeEvent)
            else if (isSidebarResizing) handleSidebarResize(e.nativeEvent)
          }}
          onMouseUp={() => {
            stopResize()
            stopSidebarResize()
          }}
          onClick={() => {
            stopResize()
            stopSidebarResize()
          }}
        />
      )}

      {/* Sidebar wrapper with transition */}
      <div
        style={{
          width: isZenMode || isSidebarCollapsed ? '0px' : `${sidebarWidth}px`,
          minWidth: isZenMode || isSidebarCollapsed ? '0px' : `${sidebarWidth}px`,
          overflow: 'hidden',
          transition: isSidebarResizing
            ? 'none'
            : 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1), min-width 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          display: isZenMode ? 'none' : 'flex',
          flexShrink: 0,
          position: 'relative'
        }}
      >
        <Sidebar
          onSelectFiles={(newFiles) => {
            setActiveView('all')
            setSelectedFiles(newFiles)
          }}
          selectedFiles={selectedFiles}
          files={files}
          fetchFiles={fetchFiles}
          treeNodes={treeNodes}
          editingFile={editingFile}
          setEditingFile={setEditingFile}
          editValue={editValue}
          setEditValue={setEditValue}
          onDeleteNotes={handleDeleteNotes}
          onCreateNote={handleCreateNote}
          onCreateFolder={handleCreateFolder}
          onMoveItem={handleMoveItem}
          onOpenSideBySide={handleOpenSideBySide}
          onOpenNewSession={handleOpenNewSession}
          submitRename={submitRename}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
          activeView={activeView}
          setActiveView={setActiveView}
          deletedCount={deletedNotes.length}
          onEmptyTrash={handleEmptyTrash}
          draftsCount={draftFiles.length}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenExtensions={() => setIsExtensionsOpen(true)}
          onOpenSearch={() => setIsSearchOpen(true)}
          onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          width={sidebarWidth}
        />
      </div>

      {/* Sidebar resize handle */}
      {!isSidebarCollapsed && (
        <div
          onMouseDown={startSidebarResize}
          style={{
            width: '4px',
            cursor: 'col-resize',
            backgroundColor: isSidebarResizing ? '#00d2ff' : 'transparent',
            transition: 'background-color 0.15s ease',
            zIndex: 100,
            flexShrink: 0,
            position: 'relative'
          }}
          onMouseEnter={(e) => {
            if (!isSidebarResizing) e.currentTarget.style.backgroundColor = '#00d2ff55'
          }}
          onMouseLeave={(e) => {
            if (!isSidebarResizing) e.currentTarget.style.backgroundColor = 'transparent'
          }}
        />
      )}
      <div
        ref={dropAreaRef}
        style={{
          flex: 1,
          minWidth: 0,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#1e1e1e',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        {/* Glisser en cours : où le dépôt va s'ouvrir (repère seulement, le dépôt est capté par la fenêtre) */}
        {isItemDragging && dropZone && (
          <div className="nf-drop" aria-hidden="true">
            {(currentFile ? (['here', 'side'] as const) : (['here'] as const)).map((zone) => (
              <div key={zone} className={'nf-drop-zone ' + zone + (dropZone === zone ? ' on' : '')}>
                {zone === 'here' ? (currentFile ? 'Remplacer ici' : 'Ouvrir') : 'Ouvrir à côté'}
              </div>
            ))}
          </div>
        )}
        {/* YouTube Workspace (avec support multi-onglets et lecture continue en arrière-plan) */}
        {hasOpenedYouTube && (
          <div
            style={
              activeView === 'youtube'
                ? {
                    display: 'flex',
                    flex: 1,
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden'
                  }
                : {
                    position: 'absolute',
                    left: '-99999px',
                    top: '-99999px',
                    width: '1280px',
                    height: '720px',
                    opacity: 0.001,
                    pointerEvents: 'none',
                    zIndex: -9999
                  }
            }
          >
            <YouTubeWorkspace />
          </div>
        )}

        {activeView === 'youtube' ? null : (
          <div
            style={{ display: 'flex', flex: 1, width: '100%', height: '100%', overflow: 'hidden' }}
          >
            {/* Zone principale (masquée si Claude Code plein écran) */}
            <div
              style={{
                flex: 1,
                minWidth: 0,
                height: '100%',
                display:
                  selectedFiles.length === 1 && selectedFiles[0] === '__claude_code__'
                    ? 'none'
                    : 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                position: 'relative'
              }}
            >
              {activeView === 'workflow' ? (
                <WorkflowView
                  files={files}
                    columns={workflowColumns}
                    statuses={noteWorkflowStatuses}
                    onChangeColumns={handleChangeWorkflowColumns}
                    onRemoveColumn={handleRemoveWorkflowColumn}
                    onSetStatus={handleUpdateWorkflowStatus}
                  onOpenNote={(file) => {
                    setSelectedFiles([file])
                    setActiveView('all')
                  }}
                  onCreateNote={handleCreateNote}
                    noteTags={noteTags}
                    modifiedLabel={(file) => {
                      const mtime = findNode(treeNodes, file)?.mtime
                      return mtime ? timeAgo(mtime) : undefined
                    }}
                />
              ) : activeView === 'deleted' ? (
                <div
                  style={{
                    flex: 1,
                    padding: '40px',
                    backgroundColor: 'var(--app-bg)',
                    color: 'var(--text-strong)',
                    overflowY: 'auto'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '8px',
                      maxWidth: '640px'
                    }}
                  >
                    <h2
                      style={{
                        fontSize: 'var(--fs-2xl)',
                        fontWeight: 700,
                        margin: 0,
                        color: 'var(--text-primary)'
                      }}
                    >
                      Corbeille
                    </h2>
                    {deletedNotes.length > 0 && (
                      <button
                        onClick={handleEmptyTrash}
                        title="Supprimer définitivement toutes les notes de la corbeille"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          backgroundColor:
                            'color-mix(in srgb, var(--danger-strong) 12%, transparent)',
                          color: 'var(--danger-color)',
                          border:
                            '1px solid color-mix(in srgb, var(--danger-strong) 30%, transparent)',
                          fontWeight: 600,
                          fontSize: 'var(--fs-sm)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor =
                            'color-mix(in srgb, var(--danger-strong) 22%, transparent)'
                          e.currentTarget.style.color = 'var(--text-strong)'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor =
                            'color-mix(in srgb, var(--danger-strong) 12%, transparent)'
                          e.currentTarget.style.color = 'var(--danger-color)'
                        }}
                      >
                        <TrashIcon size={13} />
                        <span>Vider la corbeille</span>
                      </button>
                    )}
                  </div>
                  <p
                    style={{
                      color: 'var(--text-secondary)',
                      fontSize: 'var(--fs-md)',
                      marginBottom: '24px'
                    }}
                  >
                    {deletedNotes.length} note(s) dans la corbeille. Vous pouvez les restaurer à
                    tout moment.
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      maxWidth: '640px'
                    }}
                  >
                    {deletedNotes.map((item) => (
                      <div
                        key={item.trashId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 18px',
                          backgroundColor: 'var(--element-bg)',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          gap: '12px'
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {getFileIcon(item.name, 15)}
                            <span
                              style={{
                                fontSize: 'var(--fs-lg)',
                                fontWeight: 500,
                                color: 'var(--text-strong)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {item.name.replace(/\.(html|htm|md|markdown)$/i, '')}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 'var(--fs-xs)',
                              color: 'var(--text-muted)',
                              marginTop: '3px'
                            }}
                          >
                            Supprimé le {new Date(item.deletedAt).toLocaleString('fr-FR')}
                          </div>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexShrink: 0
                          }}
                        >
                          <button
                            onClick={() => handleRestoreDeleted(item.trashId)}
                            style={{
                              padding: '6px 14px',
                              borderRadius: '6px',
                              backgroundColor: 'var(--accent-color)',
                              color: '#111',
                              border: 'none',
                              fontWeight: 600,
                              fontSize: 'var(--fs-sm)',
                              cursor: 'pointer'
                            }}
                          >
                            Restaurer
                          </button>
                          <button
                            onClick={() => handleDeletePermanently(item.trashId)}
                            title="Supprimer définitivement"
                            style={{
                              padding: '6px 8px',
                              borderRadius: '6px',
                              backgroundColor: 'transparent',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border-color)',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor =
                                'color-mix(in srgb, var(--danger-strong) 15%, transparent)'
                              e.currentTarget.style.color = 'var(--danger-color)'
                              e.currentTarget.style.borderColor =
                                'color-mix(in srgb, var(--danger-strong) 30%, transparent)'
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'transparent'
                              e.currentTarget.style.color = 'var(--text-secondary)'
                              e.currentTarget.style.borderColor = 'var(--border-color)'
                            }}
                          >
                            <TrashIcon size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {deletedNotes.length === 0 && (
                      <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-md)' }}>
                        La corbeille est vide.
                      </div>
                    )}
                  </div>
                </div>
              ) : activeView === 'drafts' ? (
                <div
                  style={{
                    flex: 1,
                    padding: '40px',
                    backgroundColor: 'var(--app-bg)',
                    color: 'var(--text-strong)',
                    overflowY: 'auto'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '8px',
                      maxWidth: '700px'
                    }}
                  >
                    <h2
                      style={{
                        fontSize: 'var(--fs-2xl)',
                        fontWeight: 700,
                        color: 'var(--text-primary)'
                      }}
                    >
                      Brouillons
                    </h2>
                    <button
                      onClick={() => handleCreateNote('Draft')}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--accent-color)',
                        color: '#111',
                        border: 'none',
                        fontWeight: 600,
                        fontSize: 'var(--fs-sm)',
                        cursor: 'pointer'
                      }}
                    >
                      + Nouveau brouillon
                    </button>
                  </div>
                  <p
                    style={{
                      color: 'var(--text-secondary)',
                      fontSize: 'var(--fs-md)',
                      marginBottom: '24px'
                    }}
                  >
                    {draftFiles.length} brouillon(s) en attente. Notes en cours de réflexion ou sans
                    destination finale.
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      maxWidth: '700px'
                    }}
                  >
                    {draftFiles.map((file) => (
                      <div
                        className="hv-background-color-element-bg-hover"
                        key={file}
                        onClick={() => {
                          setActiveView('all')
                          setSelectedFiles([file])
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '14px 18px',
                          backgroundColor: 'var(--element-bg)',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {getFileIcon(file, 16)}
                          <div>
                            <div
                              style={{
                                fontSize: 'var(--fs-lg)',
                                fontWeight: 500,
                                color: 'var(--text-strong)'
                              }}
                            >
                              {file
                                .split('/')
                                .pop()
                                ?.replace(/\.(html|htm|md|markdown)$/i, '')}
                            </div>
                            <div
                              style={{
                                fontSize: 'var(--fs-xs)',
                                color: 'var(--text-muted)',
                                marginTop: '3px'
                              }}
                            >
                              Dossier:{' '}
                              {file.includes('/')
                                ? file.substring(0, file.lastIndexOf('/'))
                                : 'Racine'}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveView('all')
                            setSelectedFiles([file])
                          }}
                          style={{
                            padding: '5px 12px',
                            borderRadius: '6px',
                            backgroundColor: 'rgba(255, 255, 255, 0.08)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-color)',
                            fontSize: 'var(--fs-sm)',
                            cursor: 'pointer'
                          }}
                        >
                          Ouvrir
                        </button>
                      </div>
                    ))}
                    {draftFiles.length === 0 && (
                      <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-md)' }}>
                        Aucun brouillon trouvé.
                      </div>
                    )}
                  </div>
                </div>
              ) : activeView === 'recent' ? (
                <div
                  style={{
                    flex: 1,
                    padding: '40px',
                    backgroundColor: 'var(--app-bg)',
                    color: 'var(--text-strong)',
                    overflowY: 'auto'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '8px',
                      maxWidth: '800px'
                    }}
                  >
                    <div>
                      <h2
                        style={{
                          fontSize: 'var(--fs-2xl)',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px'
                        }}
                      >
                        <span>Notes & Documents récents</span>
                        <span
                          style={{
                            fontSize: 'var(--fs-xs)',
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: '12px',
                            backgroundColor:
                              'color-mix(in srgb, var(--accent-color) 15%, transparent)',
                            color: 'var(--accent-color)',
                            border:
                              '1px solid color-mix(in srgb, var(--accent-color) 30%, transparent)'
                          }}
                        >
                          Ctrl+R
                        </span>
                      </h2>
                      <p
                        style={{
                          color: 'var(--text-secondary)',
                          fontSize: 'var(--fs-md)',
                          marginTop: '4px'
                        }}
                      >
                        Fichiers classés par date de dernière modification.
                      </p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      maxWidth: '800px',
                      marginTop: '20px'
                    }}
                  >
                    {[...files]
                      .filter((f) => f !== '__claude_code__')
                      .sort((a, b) => {
                        const nodeA = findNode(treeNodes, a)
                        const nodeB = findNode(treeNodes, b)
                        return (nodeB?.mtime || 0) - (nodeA?.mtime || 0)
                      })
                      .map((file) => {
                        const node = findNode(treeNodes, file)
                        const isPdfFile = file.toLowerCase().endsWith('.pdf')
                        const isHtmlFile =
                          file.toLowerCase().endsWith('.html') ||
                          file.toLowerCase().endsWith('.htm')
                        return (
                          <div
                            key={file}
                            onClick={() => {
                              setActiveView('all')
                              setSelectedFiles([file])
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '12px 18px',
                              backgroundColor: 'var(--element-bg)',
                              borderRadius: '8px',
                              border: '1px solid var(--border-color)',
                              cursor: 'pointer',
                              transition: 'background-color 0.15s, border-color 0.15s'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = 'var(--element-bg-hover)'
                              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.2)'
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'var(--element-bg)'
                              e.currentTarget.style.borderColor = 'var(--border-color)'
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                minWidth: 0
                              }}
                            >
                              {getFileIcon(file, 18)}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span
                                    style={{
                                      fontSize: 'var(--fs-lg)',
                                      fontWeight: 600,
                                      color: 'var(--text-strong)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    {file
                                      .split('/')
                                      .pop()
                                      ?.replace(/\.(html|htm|md|markdown)$/i, '')}
                                  </span>
                                  {isPdfFile && (
                                    <span
                                      style={{
                                        fontSize: 'var(--fs-xs)',
                                        fontWeight: 700,
                                        padding: '1px 5px',
                                        borderRadius: '6px',
                                        backgroundColor:
                                          'color-mix(in srgb, var(--danger-strong) 15%, transparent)',
                                        color: 'var(--danger-color)',
                                        border:
                                          '1px solid color-mix(in srgb, var(--danger-strong) 30%, transparent)'
                                      }}
                                    >
                                      PDF
                                    </span>
                                  )}
                                  {isHtmlFile && (
                                    <span
                                      style={{
                                        fontSize: 'var(--fs-xs)',
                                        fontWeight: 700,
                                        padding: '1px 5px',
                                        borderRadius: '6px',
                                        backgroundColor: 'rgba(249, 115, 22, 0.15)',
                                        color: '#fb923c',
                                        border: '1px solid rgba(249, 115, 22, 0.3)'
                                      }}
                                    >
                                      HTML
                                    </span>
                                  )}
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    fontSize: 'var(--fs-xs)',
                                    color: 'var(--text-muted)',
                                    marginTop: '3px'
                                  }}
                                >
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                  >
                                    <FolderIcon size={11} />{' '}
                                    {file.includes('/')
                                      ? file.substring(0, file.lastIndexOf('/'))
                                      : 'Racine'}
                                  </span>
                                  {node?.mtime ? (
                                    <span>• Modifié {timeAgo(node.mtime)}</span>
                                  ) : null}
                                  {node?.size ? <span>• {formatFileSize(node.size)}</span> : null}
                                </div>
                              </div>
                            </div>

                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setActiveView('all')
                                setSelectedFiles([file])
                              }}
                              style={{
                                padding: '6px 14px',
                                borderRadius: '6px',
                                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                                color: 'var(--text-primary)',
                                border: '1px solid var(--border-color)',
                                fontSize: 'var(--fs-sm)',
                                fontWeight: 500,
                                cursor: 'pointer',
                                flexShrink: 0
                              }}
                            >
                              Ouvrir
                            </button>
                          </div>
                        )
                      })}
                    {files.filter((f) => f !== '__claude_code__').length === 0 && (
                      <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-md)' }}>
                        Aucun fichier récent trouvé.
                      </div>
                    )}
                  </div>
                </div>
              ) : selectedFiles.length > 0 ? (
                selectedFiles.length > 1 ? (
                  /* Multi-selection info screen */
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center',
                      backgroundColor: 'var(--app-bg)',
                      color: 'var(--text-secondary)',
                      gap: '16px'
                    }}
                  >
                    <svg
                      width="48"
                      height="48"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="var(--accent-color)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ filter: 'drop-shadow(0 0 8px rgba(62, 166, 255, 0.4))' }}
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="9" y1="15" x2="15" y2="15" />
                      <line x1="9" y1="11" x2="15" y2="11" />
                    </svg>
                    <div
                      style={{
                        fontSize: 'var(--fs-xl)',
                        fontWeight: 600,
                        color: 'var(--text-primary)'
                      }}
                    >
                      {selectedFiles.length} notes sélectionnées
                    </div>
                    <button
                      onClick={() => handleDeleteNotes(selectedFiles)}
                      style={{
                        backgroundColor: 'transparent',
                        color: 'var(--danger-color)',
                        border: '1px solid var(--danger-color)',
                        borderRadius: '8px',
                        padding: '8px 16px',
                        fontSize: 'var(--fs-md)',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--danger-color)'
                        e.currentTarget.style.color = 'var(--text-strong)'
                        e.currentTarget.style.boxShadow = '0 0 10px rgba(255, 85, 85, 0.4)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent'
                        e.currentTarget.style.color = 'var(--danger-color)'
                        e.currentTarget.style.boxShadow = 'none'
                      }}
                    >
                      Supprimer les {selectedFiles.length} notes
                    </button>
                  </div>
                ) : selectedFiles[0] === '__claude_code__' ? null : (
                  /* HTML or Markdown editor with resizable Claude panel */
                  <div
                    data-color-mode="dark"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      height: '100%',
                      overflow: 'hidden',
                      position: 'relative',
                      display: 'flex',
                      flexDirection: 'row'
                    }}
                    onKeyDownCapture={!isHtml && !isPdf ? handleEditorKeyDown : undefined}
                    onKeyUp={!isHtml && !isPdf ? handleKeyUp : undefined}
                    onClick={!isHtml && !isPdf ? handleClick : undefined}
                  >
                    {/* Panneau Plan du document (Outline) - position Gauche */}
                    {isOutlineOpen && !isPdf && outlinePosition === 'left' && (
                      <OutlinePanel
                        headings={headings}
                        activeHeadingId={activeHeadingId}
                        onSelectHeading={handleSelectHeading}
                        onClose={() => setIsOutlineOpen(false)}
                        position={outlinePosition}
                        onChangePosition={handleChangeOutlinePosition}
                      />
                    )}

                    {/* Center pane: Editor or PDF Viewer */}
                    <div
                      ref={editorContainerRef}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        position: 'relative'
                      }}
                    >
                      {snippetError && (
                        <div
                          style={{
                            background: 'color-mix(in srgb, var(--danger-strong) 15%, transparent)',
                            borderBottom:
                              '1px solid color-mix(in srgb, var(--danger-strong) 30%, transparent)',
                            color: 'var(--danger-color)',
                            padding: '6px 16px',
                            fontSize: 'var(--fs-sm)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            zIndex: 20
                          }}
                        >
                            <span>
                              <AlertIcon
                                size={13}
                                style={{ verticalAlign: '-2px', marginRight: '6px' }}
                              />
                              {snippetError}
                            </span>
                          <button
                            onClick={() => setSnippetError(null)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--danger-color)',
                              cursor: 'pointer',
                              fontSize: 'var(--fs-md)',
                              padding: '0 6px'
                            }}
                              aria-label="Fermer l’erreur"
                          >
                              <XIcon size={13} />
                          </button>
                        </div>
                      )}
                      {isPdf ? (
                        <PdfViewer
                          currentFilePath={currentFile}
                          fileSize={findNode(treeNodes, currentFile)?.size}
                          modifiedAt={timeAgo(findNode(treeNodes, currentFile)?.mtime)}
                          onDelete={() => handleDeleteNotes([currentFile])}
                          showAIWorkspace={showAIWorkspace}
                          onToggleAIWorkspace={() => setShowAIWorkspace(!showAIWorkspace)}
                          activeAI={activeAI}
                          isFullscreen={isRenderFullscreen}
                          onToggleFullscreen={handleToggleRenderFullscreen}
                          isResizing={isResizing}
                          initialPageNumber={targetPdfPage}
                          lastActiveNote={lastActiveNote}
                          allNotes={files}
                          onShowToast={showClaudeToast}
                          onInsertIntoNote={insertIntoOpenNote}
                        />
                      ) : noteLoadError && noteLoadError.file === currentFile ? (
                        <UnreadableNotePanel
                          filePath={currentFile}
                          errorMessage={noteLoadError.message}
                          isRetrying={isRetryingNoteLoad}
                          onRetry={() => void retryLoadOpenNote()}
                        />
                      ) : (
                        <>
                          <EditorHeader
                            currentFilePath={currentFile}
                            isFavorite={favorites.includes(currentFile)}
                            onToggleFavorite={() => handleToggleFavorite(currentFile)}
                            showAIWorkspace={showAIWorkspace}
                            onToggleAIWorkspace={() => setShowAIWorkspace(!showAIWorkspace)}
                            activeAI={activeAI}
                            tags={noteTags[currentFile] || []}
                            onAddTag={handleAddTag}
                            onRemoveTag={handleRemoveTag}
                            createdAt={timeAgo(findNode(treeNodes, currentFile)?.birthtime)}
                            modifiedAt={timeAgo(findNode(treeNodes, currentFile)?.mtime)}
                            noteTitle={getNoteTitle()}
                            onTitleChange={handleTitleChange}
                            editorMode={editorMode}
                            onChangeEditorMode={(mode) => {
                              setReaderMode(false)
                              setEditorMode(mode)
                            }}
                            readerMode={isHtml && readerMode}
                            onToggleReaderMode={
                              isHtml ? () => runShortcutAction('toggle-reader') : undefined
                            }
                            onToggleEditorMode={() =>
                              setEditorMode((prev) => (prev === 'preview' ? 'live' : 'preview'))
                            }
                              workflowStatus={noteWorkflowStatuses[currentFile] ?? null}
                              workflowColumns={workflowColumns}
                            onStatusChange={(status) =>
                              handleUpdateWorkflowStatus(currentFile, status)
                            }
                            noteContent={fileContent}
                            onDeleteNote={() => handleDeleteNotes([currentFile])}
                            onOpenInBrowser={
                              isHtml && window.api?.openInBrowser
                                ? () =>
                                    window.api
                                      .openInBrowser(currentFile)
                                      .catch((err) => notifyApiError('Ouverture externe', err))
                                : undefined
                            }
                            isFullscreen={isRenderFullscreen}
                            onToggleFullscreen={handleToggleRenderFullscreen}
                            onOpenSideBySide={
                              !sideBySideFile ? () => handleOpenSideBySide(currentFile) : undefined
                            }
                            isZenMode={isZenMode}
                            onToggleZenMode={() => setIsZenMode((prev) => !prev)}
                            isTypewriterMode={isTypewriterMode}
                            onToggleTypewriterMode={() => setIsTypewriterMode((prev) => !prev)}
                            onHighlightCode={() => {
                              if (isHtml) {
                                const { newHtml, count } = highlightAllCodeBlocksInHtml(fileContent)
                                if (count > 0) {
                                  handleContentChange(newHtml)
                                  showClaudeToast(`${count} bloc(s) de code colorié(s) !`)
                                } else {
                                  showClaudeToast('Aucun nouveau bloc <pre> à colorier.')
                                }
                              }
                            }}
                            onOpenHistory={() => setIsHistoryOpen(true)}
                            onOpenExport={() => setIsExportOpen(true)}
                            isCopilotEnabled={isCopilotEnabled}
                            onToggleCopilot={() => {
                              const next = !isCopilotEnabled
                              setIsCopilotEnabled(next)
                              try {
                                localStorage.setItem('copilot_enabled', String(next))
                              } catch (err) {
                                console.debug('[App]', err)
                              }
                              // Même réglage que l'interrupteur de la fenêtre Extensions
                              const saving = window.api?.saveInlineAiConfig?.({ enabled: next })
                              saving?.catch((err: unknown) =>
                                notifyApiError('Suggestions en ligne', err)
                              )
                              showClaudeToast(
                                next
                                  ? 'Suggestions en ligne activées'
                                  : 'Suggestions en ligne désactivées'
                              )
                            }}
                            isOutlineOpen={isOutlineOpen}
                            onToggleOutline={handleToggleOutline}
                            onSaveForPhone={isPdf ? undefined : () => void saveNoteForPhone()}
                            isInsertBarOpen={insertBar.open}
                            onToggleInsertBar={isHtml ? () => toggleInsertBar(false) : undefined}
                          />

                          {isHtml ? (
                            /* HTML Code Workspace: Monaco Editor + Live Sandboxed Preview */
                            <CodeWorkspace
                                shortcutCombos={shortcutCombos}
                              value={fileContent}
                              onChange={handleContentChange}
                              currentFilePath={currentFile}
                              contentFilePath={loadedContentFile}
                              editorMode={readerMode ? 'preview' : editorMode}
                              readerMode={readerMode}
                              onChangeEditorMode={(mode) => {
                                setReaderMode(false)
                                setEditorMode(mode)
                              }}
                              onOpenInBrowser={
                                window.api?.openInBrowser
                                  ? () =>
                                      window.api
                                        .openInBrowser(currentFile)
                                        .catch((err) => notifyApiError('Ouverture externe', err))
                                  : undefined
                              }
                              isHtmlFullscreen={isRenderFullscreen}
                              allNotes={files}
                              zoomLevel={zoomLevel}
                              isZenMode={isZenMode}
                              isTypewriterMode={isTypewriterMode}
                              isCopilotEnabled={isCopilotEnabled}
                              copilotModel="qwen2.5:7b-instruct"
                              snippets={snippets}
                              targetHeading={targetHeading}
                              headings={headings}
                              onActiveHeadingChange={setActiveHeadingId}
                              onHighlightCode={() => {
                                const { newHtml, count } = highlightAllCodeBlocksInHtml(fileContent)
                                if (count > 0) {
                                  handleContentChange(newHtml)
                                  showClaudeToast(`${count} bloc(s) de code colorié(s) !`)
                                }
                              }}
                            />
                          ) : (
                            <>
                              {autocompleteVisible && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    top: '45px',
                                    right: '10px',
                                    width: '250px',
                                    backgroundColor: 'var(--element-bg)',
                                    border: '1px solid var(--border-color)',
                                    borderRadius: '8px',
                                    zIndex: 1000,
                                    maxHeight: '300px',
                                    overflowY: 'auto',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                                  }}
                                >
                                  <div
                                    style={{
                                      padding: '8px',
                                      borderBottom: '1px solid var(--border-subtle)',
                                      fontSize: 'var(--fs-sm)',
                                      color: 'var(--text-secondary)'
                                    }}
                                  >
                                    Lier à une note...
                                  </div>
                                  {files
                                    .filter((f) =>
                                      f.toLowerCase().includes(autocompleteQuery.toLowerCase())
                                    )
                                    .map((f) => {
                                      const name = f.replace('.md', '')
                                      return (
                                        <div
                                          className="hv-background-color-element-bg-hover"
                                          key={f}
                                          onClick={() => insertLink(name)}
                                          style={{
                                            padding: '8px',
                                            cursor: 'pointer',
                                            borderBottom: '1px solid var(--border-subtle)',
                                            transition: 'background-color 0.2s'
                                          }}
                                        >
                                          {name}
                                        </div>
                                      )
                                    })}
                                  {files.filter((f) =>
                                    f.toLowerCase().includes(autocompleteQuery.toLowerCase())
                                  ).length === 0 && (
                                    <div
                                      className="hv-background-color-element-bg-hover"
                                      onClick={() => insertLink(autocompleteQuery)}
                                      style={{
                                        padding: '8px',
                                        cursor: 'pointer',
                                        color: 'var(--accent-color)'
                                      }}
                                    >
                                      Créer "{autocompleteQuery}"
                                    </div>
                                  )}
                                </div>
                              )}
                              <div
                                ref={markdownEditorContainerRef}
                                style={{ flex: 1, overflow: 'hidden', padding: '0 36px' }}
                              >
                                <MDEditor
                                  value={fileContent}
                                  onChange={handleContentChange}
                                  height="100%"
                                  style={{ height: '100%', borderRadius: 0, border: 'none' }}
                                  preview={
                                    editorMode === 'edit'
                                      ? 'edit'
                                      : editorMode === 'live'
                                        ? 'live'
                                        : 'preview'
                                  }
                                  commands={modernCommands}
                                  extraCommands={[]}
                                  hideToolbar={true}
                                  previewOptions={{
                                    remarkPlugins: [wikiLinkPlugin],
                                    components: {
                                      blockquote: ({ children }) => {
                                        return <div className="callout-box">{children}</div>
                                      },
                                      a: ({ node, href, children, ...props }) => {
                                        if (props.className?.includes('internal')) {
                                          const linkName =
                                            children && Array.isArray(children)
                                              ? String(children[0])
                                              : String(children || '')
                                          return (
                                            <a
                                              {...props}
                                              href="#"
                                              onClick={async (e) => {
                                                e.preventDefault()
                                                try {
                                                  const fileName =
                                                    await window.api.createSpecificNote(linkName)
                                                  fetchFiles()
                                                  setSelectedFiles([fileName])
                                                } catch (err) {
                                                  notifyApiError('Création de la note liée', err)
                                                }
                                              }}
                                              style={{
                                                color: 'var(--accent-color)',
                                                textDecoration: 'underline',
                                                cursor: 'pointer'
                                              }}
                                            >
                                              {children}
                                            </a>
                                          )
                                        }
                                        // Lien web : navigateur du système, jamais la fenêtre de l'app
                                        if (href && /^https?:\/\//i.test(href.trim())) {
                                          return (
                                            <a
                                              {...props}
                                              href={href}
                                              onClick={(e) => {
                                                e.preventDefault()
                                                window.api
                                                  .openExternalUrl(href.trim())
                                                  .catch((err: unknown) =>
                                                    notifyApiError('Ouverture du lien', err)
                                                  )
                                              }}
                                            >
                                              {children}
                                            </a>
                                          )
                                        }
                                        const isPdfLink = href && parsePdfHref(href) !== null
                                        if (isPdfLink) {
                                          return (
                                            <a
                                              {...props}
                                              href={href}
                                              onClick={(e) => {
                                                e.preventDefault()
                                                handleOpenPdfLink(href)
                                              }}
                                              style={{
                                                color: 'var(--accent-color)',
                                                textDecoration: 'underline',
                                                cursor: 'pointer'
                                              }}
                                            >
                                              {children}
                                            </a>
                                          )
                                        }
                                        return (
                                          <a href={href} {...props}>
                                            {children}
                                          </a>
                                        )
                                      }
                                    },
                                    rehypePlugins: [
                                      [
                                        rehypeSanitize,
                                        {
                                          ...defaultSchema,
                                          attributes: {
                                            ...defaultSchema.attributes,
                                            span: [
                                              ...(defaultSchema.attributes?.span || []),
                                              'style',
                                              'className'
                                            ],
                                            div: [
                                              ...(defaultSchema.attributes?.div || []),
                                              'style',
                                              'className'
                                            ],
                                            p: [
                                              ...(defaultSchema.attributes?.p || []),
                                              'style',
                                              'className'
                                            ]
                                          }
                                        }
                                      ]
                                    ]
                                  }}
                                />
                              </div>
                              {!isHtml && !isPdf && (
                                <SnippetPalette
                                  isOpen={isSnippetPaletteOpen}
                                  onClose={() => setIsSnippetPaletteOpen(false)}
                                  scope="markdown"
                                  snippets={markdownPaletteSnippets}
                                  initialQuery={snippetQuery}
                                  selectedIndex={snippetSelectedIndex}
                                  position={snippetPalettePos}
                                  onSelectSnippet={handleSelectMarkdownSnippet}
                                />
                              )}
                            </>
                          )}
                          <NoteStatusBar
                            status={saveStatus}
                            kind={isHtml ? 'HTML' : 'Markdown'}
                            words={noteWordCount}
                              modified={
                                timeAgo(findNode(treeNodes, currentFile)?.mtime) || undefined
                              }
                          />
                        </>
                      )}
                    </div>

                    {/* Côte à côte : poignée de largeur puis panneau de droite (PDF, note, YouTube) */}
                    {sideTabs.tabs.length > 0 && (
                      <>
                        <div
                          role="separator"
                          aria-orientation="vertical"
                          aria-label="Largeur du côte à côte"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            setIsSideBySideDragging(true)
                          }}
                          style={{
                            width: '6px',
                            flex: 'none',
                            cursor: 'col-resize',
                            background: isSideBySideDragging
                              ? 'var(--accent-color)'
                              : 'var(--border-subtle)'
                          }}
                        />
                        <div
                          style={{
                            width: `${100 - sideBySideRatio}%`,
                            minWidth: '260px',
                            flex: 'none',
                            height: '100%'
                          }}
                        >
                          <SideBySidePanel
                            state={sideTabs}
                            fileVersion={(path) => findNode(treeNodes, path)?.mtime}
                            snippets={snippets}
                            onSelect={(i) => setSideTabs((prev) => ({ ...prev, active: i }))}
                            onStep={stepSide}
                            onCloseTab={(i) => setSideTabs((prev) => closeSideTab(prev, i))}
                            onCloseAll={closeSideBySide}
                            onSwap={sideBySideFile && currentFile ? swapSideBySide : undefined}
                            onShowToast={showClaudeToast}
                            activeNote={isPdf ? lastActiveNote : currentFile || lastActiveNote}
                            allNotes={files}
                            onInsertIntoNote={insertIntoOpenNote}
                          />
                        </div>
                        {/* Pendant le glisser, les iframes et webviews ne doivent pas capter la souris */}
                        {isSideBySideDragging && (
                          <div
                            style={{ position: 'fixed', inset: 0, zIndex: 99998, cursor: 'col-resize' }}
                          />
                        )}
                      </>
                    )}

                    {/* Panneau Plan du document (Outline) - position Droite */}
                    {isOutlineOpen && !isPdf && outlinePosition === 'right' && (
                      <OutlinePanel
                        headings={headings}
                        activeHeadingId={activeHeadingId}
                        onSelectHeading={handleSelectHeading}
                        onClose={() => setIsOutlineOpen(false)}
                        position={outlinePosition}
                        onChangePosition={handleChangeOutlinePosition}
                      />
                    )}
                  </div>
                )
              ) : (
                <div
                  style={{
                    flex: 1,
                    position: 'relative',
                    overflowY: 'auto',
                    backgroundColor: 'var(--page-bg)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  {/* Marge rouge du cahier : seul ornement de l'accueil */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: '120px',
                      width: '2px',
                      background: 'var(--accent-marge)',
                      opacity: 0.85
                    }}
                  />
                  <div
                    style={{
                      maxWidth: '760px',
                      margin: '0 0 0 152px',
                      padding: '72px 32px 48px 0'
                    }}
                  >
                    <h1
                      style={{
                        fontFamily: 'var(--font-title)',
                        fontWeight: 400,
                        fontSize: '38px',
                        lineHeight: 1.25,
                        color: 'var(--text-primary)',
                        margin: 0
                      }}
                    >
                      {(() => {
                        const label = new Date().toLocaleDateString('fr-FR', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long'
                        })
                        return label.charAt(0).toUpperCase() + label.slice(1)
                      })()}
                    </h1>
                    <p
                      style={{
                        margin: '6px 0 0',
                        fontSize: 'var(--fs-lg)',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      {recentNotes.length > 0
                        ? 'Reprenez là où vous vous êtes arrêté.'
                        : 'Aucune note pour l’instant : créez la première ou importez un PDF.'}
                    </p>

                    {recentNotes.length > 0 && (
                      <ul
                        aria-label="Notes récentes"
                        style={{
                          listStyle: 'none',
                          margin: '36px 0 0',
                          padding: 0,
                          borderTop: '1px solid var(--border-strong)'
                        }}
                      >
                        {recentNotes.map(({ file, mtime }) => {
                          const slash = file.lastIndexOf('/')
                          const fileName = file.slice(slash + 1)
                          const dot = fileName.lastIndexOf('.')
                          const title = dot > 0 ? fileName.slice(0, dot) : fileName
                          const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : ''
                          const folder = slash > 0 ? file.slice(0, slash) : 'Racine'
                          return (
                            <li
                              key={file}
                              style={{
                                position: 'relative',
                                borderBottom: '1px solid var(--border-color)'
                              }}
                            >
                              {/* Date écrite dans la marge, comme dans un cahier */}
                              <span
                                style={{
                                  position: 'absolute',
                                  right: 'calc(100% + 48px)',
                                  top: '20px',
                                  fontSize: 'var(--fs-md)',
                                  color: 'var(--text-muted)',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {formatRelativeDate(mtime)}
                              </span>
                              <button
                                onClick={() => {
                                  setActiveView('all')
                                  setSelectedFiles([file])
                                }}
                                style={{
                                  display: 'flex',
                                  alignItems: 'baseline',
                                  gap: '14px',
                                  width: '100%',
                                  padding: '14px 8px',
                                  background: 'transparent',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  color: 'var(--text-primary)'
                                }}
                                onMouseEnter={(e) =>
                                  (e.currentTarget.style.backgroundColor =
                                    'rgba(255, 255, 255, 0.035)')
                                }
                                onMouseLeave={(e) =>
                                  (e.currentTarget.style.backgroundColor = 'transparent')
                                }
                              >
                                <span
                                  style={{
                                    fontFamily: 'var(--font-title)',
                                    fontSize: 'var(--fs-2xl)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '60%'
                                  }}
                                >
                                  {title}
                                </span>
                                <span
                                  style={{
                                    flex: 1,
                                    fontSize: 'var(--fs-md)',
                                    color: 'var(--text-muted)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis'
                                  }}
                                >
                                  {folder}
                                </span>
                                <span
                                  style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}
                                >
                                  {ext}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}

                    <div
                      style={{ display: 'flex', gap: '10px', marginTop: '32px', flexWrap: 'wrap' }}
                    >
                      <button
                        onClick={() => handleCreateNote()}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 14px',
                          borderRadius: '4px',
                          border: '1px solid transparent',
                          backgroundColor: 'var(--text-primary)',
                          color: '#1c1c1d',
                          fontSize: 'var(--fs-md)',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Nouvelle note
                        <kbd style={{ color: '#5a5955', borderColor: 'rgba(0, 0, 0, 0.2)' }}>
                          Ctrl+N
                        </kbd>
                      </button>
                      <button
                        className="hv-background-color-element-bg-hover"
                        onClick={() => setIsSearchOpen(true)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 14px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-strong)',
                          backgroundColor: 'transparent',
                          color: 'var(--text-primary)',
                          fontSize: 'var(--fs-md)',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Rechercher
                        <kbd>Ctrl+P</kbd>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Séparateur redimensionnable (affiché si panneau ouvert) */}
            {(isRenderFullscreen ? showAIInFullscreen : showAIWorkspace) &&
              !(selectedFiles.length === 1 && selectedFiles[0] === '__claude_code__') && (
                <div
                  onMouseDown={startResize}
                  style={
                    isRenderFullscreen
                      ? {
                          position: 'fixed',
                          top: 0,
                          bottom: 0,
                          right: `${aiWidth}px`,
                          width: '5px',
                          cursor: 'col-resize',
                          backgroundColor: isResizing ? 'var(--accent-color)' : 'transparent',
                          borderLeft: '1px solid var(--border-color)',
                          zIndex: 100000003,
                          userSelect: 'none'
                        }
                      : {
                          width: '5px',
                          cursor: 'col-resize',
                          backgroundColor: isResizing ? 'var(--accent-color)' : 'transparent',
                          borderLeft: '1px solid var(--border-color)',
                          zIndex: 100,
                          position: 'relative',
                          userSelect: 'none',
                          flexShrink: 0
                        }
                  }
                  onMouseEnter={(e) => {
                    if (!isResizing)
                      e.currentTarget.style.backgroundColor = 'rgba(217, 119, 87, 0.35)'
                  }}
                  onMouseLeave={(e) => {
                    if (!isResizing) e.currentTarget.style.backgroundColor = 'transparent'
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: '-6px',
                      right: '-6px',
                      cursor: 'col-resize',
                      zIndex: 10
                    }}
                  />
                </div>
              )}

            {/* Panneau IA Omniprésent & Persistant (3 instances simultanées, ne recharge JAMAIS) */}
            <div
              // Ses assistants reçoivent eux-mêmes les fichiers déposés (pièces jointes)
              data-own-drop="true"
              style={
                isRenderFullscreen
                  ? {
                      position: 'fixed',
                      top: 0,
                      right: 0,
                      bottom: 0,
                      width: showAIInFullscreen ? `${aiWidth}px` : '0px',
                      maxWidth: 'calc(100% - 220px)',
                      display: 'flex',
                      flexDirection: 'column',
                      backgroundColor: 'var(--app-bg)',
                      zIndex: 100000002,
                      overflow: 'hidden',
                      transition: isResizing ? 'none' : 'width 0.2s ease',
                      flexShrink: 0,
                      visibility: showAIInFullscreen ? 'visible' : 'hidden',
                      pointerEvents: showAIInFullscreen ? 'auto' : 'none',
                      borderLeft: showAIInFullscreen ? '1px solid var(--border-color)' : 'none',
                      boxShadow: showAIInFullscreen ? '-4px 0 25px rgba(0,0,0,0.6)' : 'none'
                    }
                  : {
                      width:
                        selectedFiles.length === 1 && selectedFiles[0] === '__claude_code__'
                          ? '100%'
                          : showAIWorkspace
                            ? `${aiWidth}px`
                            : '0px',
                      maxWidth:
                        selectedFiles.length === 1 && selectedFiles[0] === '__claude_code__'
                          ? '100%'
                          : showAIWorkspace
                            ? 'calc(100% - 180px)'
                            : '0px',
                      display: 'flex',
                      flexDirection: 'column',
                      backgroundColor: 'var(--app-bg)',
                      zIndex: 10,
                      overflow: 'hidden',
                      transition: isResizing ? 'none' : 'width 0.2s ease',
                      flexShrink: 0,
                      visibility:
                        (selectedFiles.length === 1 && selectedFiles[0] === '__claude_code__') ||
                        showAIWorkspace
                          ? 'visible'
                          : 'hidden',
                      pointerEvents:
                        (selectedFiles.length === 1 && selectedFiles[0] === '__claude_code__') ||
                        showAIWorkspace
                          ? 'auto'
                          : 'none'
                    }
              }
            >
              {/* Onglets des assistants (bascule instantanée, les webviews restent chargées) */}
              <div className="ai-tabs" role="tablist" aria-label="Assistant IA">
                {(['claude', 'chatgpt', 'gemini', 'agent'] as AIProvider[]).map((ai) => {
                  const isActive = activeAI === ai
                  const label =
                    ai === 'agent'
                      ? 'Local'
                      : ai === 'chatgpt'
                        ? 'ChatGPT'
                        : ai.charAt(0).toUpperCase() + ai.slice(1)
                  return (
                    <button
                      key={ai}
                      className="ai-tab"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectAI(ai)}
                      title={`${ai === 'agent' ? 'Agent local (Ollama)' : label} (Ctrl+I pour changer)`}
                    >
                      {ai === 'agent' && <SparklesIcon size={14} />}
                      {ai === 'claude' && <ClaudeIcon size={14} />}
                      {ai === 'chatgpt' && <ChatGPTIcon size={14} />}
                      {ai === 'gemini' && <GeminiIcon size={14} />}
                      <span>{label}</span>
                    </button>
                  )
                })}
              </div>

              {/* Site ouvert et outils (seulement pour les assistants web) */}
              <div className="ai-bar">
                <span className="ai-site">
                  {activeAI === 'agent'
                    ? 'Ollama, sur cette machine'
                    : activeAI === 'claude'
                      ? 'claude.ai'
                      : activeAI === 'chatgpt'
                        ? 'chatgpt.com'
                        : 'gemini.google.com'}
                  {spyActive && activeAI !== 'agent' && (
                    <span className="ai-live" title="Suivi de la conversation actif" />
                  )}
                </span>
                {claudeNotification && <span className="ai-toast">{claudeNotification}</span>}
                {activeAI !== 'agent' && (
                  <div className="ai-tools">
                    <button
                      className="ai-icon"
                      aria-label="Page précédente"
                      title="Page précédente"
                      onClick={() => {
                        const wv = getActiveWebview()
                        if (wv) {
                          try {
                            if (typeof wv.canGoBack === 'function' && wv.canGoBack()) {
                              wv.goBack()
                            } else {
                              wv.executeJavaScript('window.history.back()')
                            }
                            showClaudeToast('Retour en arrière')
                          } catch (err) {
                            console.debug('[App]', err)
                            try {
                              wv.executeJavaScript('window.history.back()')
                            } catch (_) {
                              console.debug('[App]', _)
                            }
                          }
                        }
                      }}
                    >
                      <ArrowLeftIcon size={14} />
                    </button>
                    <button
                      className="ai-icon"
                      aria-label="Page suivante"
                      title="Page suivante"
                      onClick={() => {
                        const wv = getActiveWebview()
                        if (wv) {
                          try {
                            if (typeof wv.canGoForward === 'function' && wv.canGoForward()) {
                              wv.goForward()
                            } else {
                              wv.executeJavaScript('window.history.forward()')
                            }
                            showClaudeToast('Page suivante')
                          } catch (err) {
                            console.debug('[App]', err)
                            try {
                              wv.executeJavaScript('window.history.forward()')
                            } catch (_) {
                              console.debug('[App]', _)
                            }
                          }
                        }
                      }}
                    >
                      <ArrowRightIcon size={14} />
                    </button>
                    <button
                      className="ai-icon"
                      aria-label="Recharger"
                      title={`Recharger ${activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'} (F5)`}
                      onClick={() => {
                        if (getActiveWebview()) {
                          try {
                            getActiveWebview().reload()
                            showClaudeToast('Rechargement de la page...')
                          } catch (_) {
                            console.debug('[App]', _)
                          }
                        }
                      }}
                    >
                      <RotateCwIcon size={14} />
                    </button>
                    <button
                      className="ai-icon"
                      aria-label="Accueil"
                      title={`Retour à l'accueil de ${activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'}`}
                      onClick={() => {
                        if (getActiveWebview()) {
                          const url =
                            activeAI === 'claude'
                              ? 'https://claude.ai'
                              : activeAI === 'chatgpt'
                                ? 'https://chatgpt.com'
                                : 'https://gemini.google.com/app'
                          try {
                            getActiveWebview().loadURL(url)
                            showClaudeToast("Retour à l'accueil")
                          } catch (_) {
                            console.debug('[App]', _)
                          }
                        }
                      }}
                    >
                      <HomeIcon size={14} />
                    </button>
                    <span className="ai-sep" aria-hidden="true" />
                    <button
                      className="ai-icon"
                      aria-label="Enregistrer la page hors ligne"
                      title={`Enregistrer la page complète de ${activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'} hors ligne (.html avec styles originaux)`}
                      onClick={saveClaudePageOfflineHtml}
                      disabled={isSavingClaudeOffline}
                    >
                      <OfflineHtmlIcon size={14} />
                    </button>
                    <button
                      className="ai-icon"
                      aria-label="Exporter la discussion en Markdown"
                      title={`Exporter la discussion ${activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'} vers une note Markdown (.md)`}
                      onClick={exportClaudeDiscussion}
                      disabled={isExportingClaude}
                    >
                      <DownloadIcon size={14} />
                    </button>
                    <button
                      className="ai-icon"
                      aria-label="Insérer la dernière réponse dans la note"
                      title={`Insérer la dernière réponse de ${activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'} dans votre note`}
                      onClick={importLastClaudeMessage}
                    >
                      <MessageSquareIcon size={14} />
                    </button>
                    <button
                      className="ai-send"
                      title={`Envoyer la note actuelle à ${activeAI === 'claude' ? 'Claude' : activeAI === 'chatgpt' ? 'ChatGPT' : 'Gemini'}`}
                      onClick={() => sendToClaude(fileContent)}
                      disabled={isSendingToClaude}
                    >
                      <SendIcon size={13} />
                      Envoyer
                    </button>
                  </div>
                )}
              </div>

              {/* Webviews Container: 3 instances permanentes, affichage instantané sans rechargement */}
              <div
                style={{
                  flex: 1,
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  minHeight: 0
                }}
              >
                {isResizing && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      zIndex: 50,
                      cursor: 'col-resize',
                      backgroundColor: 'transparent'
                    }}
                  />
                )}

                {/* Instance Claude.ai */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    visibility: activeAI === 'claude' ? 'visible' : 'hidden',
                    pointerEvents: activeAI === 'claude' ? 'auto' : 'none',
                    zIndex: activeAI === 'claude' ? 2 : 1
                  }}
                >
                  <webview
                    ref={claudeWebviewRef}
                    id="ai-webview-claude"
                    src="https://claude.ai"
                    allowpopups={'true' as any}
                    partition="persist:claude"
                    style={{
                      width: '100%',
                      height: '100%',
                      border: 'none',
                      pointerEvents: isResizing ? 'none' : 'auto'
                    }}
                  />
                </div>

                {/* Instance ChatGPT */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    visibility: activeAI === 'chatgpt' ? 'visible' : 'hidden',
                    pointerEvents: activeAI === 'chatgpt' ? 'auto' : 'none',
                    zIndex: activeAI === 'chatgpt' ? 2 : 1
                  }}
                >
                  <webview
                    ref={chatgptWebviewRef}
                    id="ai-webview-chatgpt"
                    src="https://chatgpt.com"
                    allowpopups={'true' as any}
                    partition="persist:claude"
                    style={{
                      width: '100%',
                      height: '100%',
                      border: 'none',
                      pointerEvents: isResizing ? 'none' : 'auto'
                    }}
                  />
                </div>

                {/* Instance Gemini */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    visibility: activeAI === 'gemini' ? 'visible' : 'hidden',
                    pointerEvents: activeAI === 'gemini' ? 'auto' : 'none',
                    zIndex: activeAI === 'gemini' ? 2 : 1
                  }}
                >
                  <webview
                    ref={geminiWebviewRef}
                    id="ai-webview-gemini"
                    src="https://gemini.google.com/app"
                    allowpopups={'true' as any}
                    partition="persist:claude"
                    style={{
                      width: '100%',
                      height: '100%',
                      border: 'none',
                      pointerEvents: isResizing ? 'none' : 'auto'
                    }}
                  />
                </div>

                {/* Instance Agent IA Autonome */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    visibility: activeAI === 'agent' ? 'visible' : 'hidden',
                    pointerEvents: activeAI === 'agent' ? 'auto' : 'none',
                    zIndex: activeAI === 'agent' ? 3 : 1
                  }}
                >
                  <AutonomousAgentWorkspace
                    claudeWebviewRef={claudeWebviewRef}
                    chatgptWebviewRef={chatgptWebviewRef}
                    geminiWebviewRef={geminiWebviewRef}
                    onRefreshNotesTree={fetchFiles}
                    onOpenNote={(path) => {
                      setSelectedFiles([path])
                      setActiveView('all')
                    }}
                    currentFilePath={currentFile || undefined}
                    currentNoteContent={currentFile ? fileContent : ''}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Settings & Help Modal */}
      {isTourOpen && <WelcomeTour onClose={closeTour} />}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        snippets={snippets}
        shortcuts={shortcuts}
        setShortcuts={setShortcuts}
          defaultShortcuts={DEFAULT_SHORTCUTS}
          actions={SHORTCUT_ACTION_LABELS}
        formatShortcut={formatShortcut}
        activeAI={activeAI}
        onSelectAI={handleSelectAI}
        editorMode={editorMode}
        onChangeEditorMode={setEditorMode}
        zoomLevel={zoomLevel}
        onSetZoomLevel={setZoomLevel}
        notesCount={files.length}
        onEmptyTrash={() => window.api.emptyTrash()}
      />
      <ExtensionsModal isOpen={isExtensionsOpen} onClose={() => setIsExtensionsOpen(false)} />

      {/* Custom Confirm Delete Modal (Pixel-perfect to reference screenshot) */}
      {notesToDelete.length > 0 && (
        <Modal
          label="Confirmer la suppression"
          onClose={() => setNotesToDelete([])}
          panelStyle={{
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            width: '460px',
            maxWidth: '92vw',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.06)',
            color: 'var(--text-strong)',
            padding: '24px 28px'
          }}
        >
          {/* Header: Red Trash Badge + Title */}
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '14px' }}
          >
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                backgroundColor: 'color-mix(in srgb, var(--danger-strong) 12%, transparent)',
                border: '1px solid color-mix(in srgb, var(--danger-strong) 25%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#ef4444"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: 'var(--fs-xl)',
                fontWeight: 600,
                color: 'var(--text-strong)'
              }}
            >
              {notesToDelete.length > 1
                ? `Supprimer les ${notesToDelete.length} notes ?`
                : `Supprimer « ${
                    notesToDelete[0]
                      .split('/')
                      .pop()
                      ?.replace(/\.(html|htm|md|markdown)$/i, '') || notesToDelete[0]
                  } » ?`}
            </h3>
          </div>

          {/* Subtitle text matching exact wording from screenshot */}
          <p
            style={{
              margin: '0 0 24px 0',
              fontSize: 'var(--fs-md)',
              color: 'var(--text-secondary)',
              lineHeight: '1.6'
            }}
          >
            {notesToDelete.length > 1
              ? 'Ces notes et leur contenu seront déplacés dans la corbeille.'
              : notesToDelete[0].endsWith('.md') ||
                  notesToDelete[0].endsWith('.html') ||
                  notesToDelete[0].endsWith('.htm')
                ? 'Cette note sera déplacée dans la corbeille.'
                : 'Ce dossier et son contenu seront déplacés dans la corbeille.'}
            <br />
            Vous pourrez les restaurer plus tard.
          </p>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              className="hv-background-color-border-strong"
              onClick={() => setNotesToDelete([])}
              style={{
                backgroundColor: 'var(--surface-input)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '8px',
                padding: '8px 18px',
                fontSize: 'var(--fs-md)',
                fontWeight: 500,
                cursor: 'pointer',
                outline: 'none',
                transition: 'background-color 0.15s'
              }}
            >
              Annuler
            </button>
            <button
              className="hv-background-color-danger-solid-hover"
              autoFocus
              data-autofocus
              onClick={confirmDeleteNotes}
              style={{
                backgroundColor: 'var(--danger-solid)',
                color: 'var(--text-strong)',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 18px',
                fontSize: 'var(--fs-md)',
                fontWeight: 600,
                cursor: 'pointer',
                outline: 'none',
                transition: 'background-color 0.15s'
              }}
            >
              {notesToDelete.length > 1
                ? 'Supprimer les notes'
                : notesToDelete[0].endsWith('.md')
                  ? 'Supprimer la note'
                  : 'Supprimer le dossier'}
            </button>
          </div>
        </Modal>
      )}

        {/* Coffre actif introuvable : choix d'un coffre avant tout */}
        <VaultPickerScreen />
      <ConfirmHost />

      {/* Modal Claude Save */}
      {codeToSave && (
        <Modal
          label="Enregistrer le code"
          onClose={() => setCodeToSave(null)}
          closeOnBackdrop={false}
          panelStyle={{
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            width: '480px',
            maxWidth: '92vw',
            padding: '24px 28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            color: 'var(--text-strong)'
          }}
        >
          {/* Header: Amber Claude Badge + Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'color-mix(in srgb, var(--accent-amber) 12%, transparent)',
                border: '1px solid color-mix(in srgb, var(--accent-amber) 25%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-amber)',
                flexShrink: 0
              }}
            >
              <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24">
                <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
              </svg>
            </div>
            <h2
              style={{
                margin: 0,
                fontSize: 'var(--fs-xl)',
                fontWeight: 600,
                color: 'var(--text-strong)'
              }}
            >
              Sauvegarder le code depuis Claude
            </h2>
          </div>

          {/* Code Snippet Box */}
          <div
            style={{
              backgroundColor: '#121316',
              padding: '12px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              fontSize: 'var(--fs-md)',
              color: 'var(--text-secondary)',
              maxHeight: '120px',
              overflowY: 'auto'
            }}
          >
            <div
              style={{
                color: 'var(--accent-amber)',
                marginBottom: '6px',
                fontWeight: 600,
                fontSize: 'var(--fs-xs)',
                textTransform: 'uppercase'
              }}
            >
              {codeToSave.language}
            </div>
            <pre
              style={{
                margin: 0,
                whiteSpace: 'pre-wrap',
                fontFamily: 'monospace',
                color: 'var(--text-primary)'
              }}
            >
              {codeToSave.code.length > 200
                ? codeToSave.code.substring(0, 200) + '...'
                : codeToSave.code}
            </pre>
          </div>

          {/* Options */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
                fontSize: 'var(--fs-md)',
                color: 'var(--text-primary)'
              }}
            >
              <input
                type="radio"
                checked={saveActionType === 'new'}
                onChange={() => setSaveActionType('new')}
                style={{ accentColor: 'var(--accent-color)' }}
              />
              Créer une nouvelle note
            </label>
            {saveActionType === 'new' && (
              <input
                type="text"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="Ex: claude-code.md"
                autoFocus
                style={{
                  marginLeft: '26px',
                  background: 'var(--surface-control)',
                  color: 'var(--text-strong)',
                  border: '1px solid var(--border-strong)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  outline: 'none',
                  width: 'calc(100% - 26px)',
                  boxSizing: 'border-box',
                  fontSize: 'var(--fs-md)'
                }}
              />
            )}

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
                fontSize: 'var(--fs-md)',
                color: 'var(--text-primary)'
              }}
            >
              <input
                type="radio"
                checked={saveActionType === 'append'}
                onChange={() => setSaveActionType('append')}
                style={{ accentColor: 'var(--accent-color)' }}
              />
              Ajouter à une note existante
            </label>
            {saveActionType === 'append' && (
              <select
                value={selectedExistingFile}
                onChange={(e) => setSelectedExistingFile(e.target.value)}
                style={{
                  marginLeft: '26px',
                  background: 'var(--surface-control)',
                  color: 'var(--text-strong)',
                  border: '1px solid var(--border-strong)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  outline: 'none',
                  width: 'calc(100% - 26px)',
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  fontSize: 'var(--fs-md)'
                }}
              >
                {files.filter((f) => f !== '__claude_code__').length === 0 && (
                  <option value="" disabled>
                    Aucune note existante
                  </option>
                )}
                {files
                  .filter((f) => f !== '__claude_code__')
                  .map((f) => (
                    <option key={f} value={f}>
                      {f.replace('.md', '')}
                    </option>
                  ))}
              </select>
            )}

            <hr
              style={{
                border: 'none',
                borderTop: '1px solid var(--border-color)',
                margin: '2px 0'
              }}
            />

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
                fontSize: 'var(--fs-md)',
                color: 'var(--text-secondary)'
              }}
            >
              <input
                type="checkbox"
                checked={saveAsCodeBlock}
                onChange={(e) => setSaveAsCodeBlock(e.target.checked)}
                style={{ accentColor: 'var(--accent-color)' }}
              />
              Envelopper le contenu dans un bloc de code (```)
            </label>
          </div>

          {/* Buttons */}
          <div
            style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}
          >
            <button
              className="hv-background-color-border-strong"
              onClick={() => setCodeToSave(null)}
              style={{
                backgroundColor: 'var(--surface-input)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '8px 18px',
                borderRadius: '8px',
                fontSize: 'var(--fs-md)',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'background-color 0.15s'
              }}
            >
              Annuler
            </button>
            <button
              onClick={confirmSaveClaudeCode}
              disabled={
                saveActionType === 'append' &&
                (!selectedExistingFile || files.filter((f) => f !== '__claude_code__').length === 0)
              }
              style={{
                background: 'var(--accent-strong)',
                color: 'var(--text-strong)',
                border: 'none',
                padding: '8px 20px',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: 'var(--fs-md)',
                fontWeight: 600,
                opacity:
                  saveActionType === 'append' &&
                  (!selectedExistingFile ||
                    files.filter((f) => f !== '__claude_code__').length === 0)
                    ? 0.5
                    : 1,
                transition: 'background-color 0.15s'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#3b82f6')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-strong)')}
            >
              Sauvegarder
            </button>
          </div>
        </Modal>
      )}

      {/* Quick Search Modal (VS Code style Ctrl+S / Ctrl+P with sleek dark card) */}
      {isSearchOpen && (
        <Modal
          label="Rechercher"
          onClose={() => {
            setIsSearchOpen(false)
            setSearchFilter('')
          }}
          overlayStyle={{ alignItems: 'flex-start', paddingTop: '80px' }}
          panelStyle={{
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            width: '560px',
            maxWidth: '92vw',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.06)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '14px 18px',
              borderBottom: '1px solid var(--border-color)',
              gap: '10px'
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#9ca3af"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              autoFocus
              placeholder="Rechercher une note ou un dossier..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsSearchOpen(false)
                  setSearchFilter('')
                }
              }}
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: 'var(--text-strong)',
                fontSize: 'var(--fs-lg)'
              }}
            />
            <span
              style={{
                fontSize: 'var(--fs-xs)',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--surface-input)',
                border: '1px solid var(--border-color)',
                padding: '2px 8px',
                borderRadius: '4px',
                fontFamily: 'monospace'
              }}
            >
              ESC
            </span>
          </div>
          <div style={{ maxHeight: '350px', overflowY: 'auto', padding: '8px' }}>
            {files
              .filter(
                (f) =>
                  f !== '__claude_code__' &&
                  !f.startsWith('.snippets') &&
                  !f.startsWith('.trash') &&
                  !f.includes('/.snippets') &&
                  !f.includes('/.trash') &&
                  f.toLowerCase().includes(searchFilter.toLowerCase())
              )
              .map((f) => {
                const clean = f.replace(/\.(html|htm|md|markdown)$/i, '')
                return (
                  <div
                    key={f}
                    onClick={() => {
                      setSelectedFiles([f])
                      setActiveView('all')
                      setIsSearchOpen(false)
                      setSearchFilter('')
                    }}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontSize: 'var(--fs-md)',
                      color: 'var(--text-strong)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      transition: 'background-color 0.12s'
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.06)')
                    }
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {getFileIcon(f, 15)}
                      <span>{clean}</span>
                    </span>
                    <span
                      style={{
                        fontSize: 'var(--fs-xs)',
                        color: 'var(--text-secondary)',
                        backgroundColor: 'rgba(255, 255, 255, 0.04)',
                        padding: '2px 6px',
                        borderRadius: '4px'
                      }}
                    >
                      {f.includes('/') ? f.split('/').slice(0, -1).join('/') : 'Racine'}
                    </span>
                  </div>
                )
              })}
            {files.filter((f) => f.toLowerCase().includes(searchFilter.toLowerCase())).length ===
              0 && (
              <div
                style={{
                  padding: '24px 16px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  fontSize: 'var(--fs-md)'
                }}
              >
                Aucune note trouvée.
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* MODE PLEIN ÉCRAN TOTALEMENT IMMERSIF DU RENDU (PDF, HTML & MARKDOWN) */}
      {isRenderFullscreen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: showAIInFullscreen ? `${aiWidth}px` : 0,
            bottom: 0,
            zIndex: 100000000,
            backgroundColor: isHtml
              ? 'var(--surface-sunken)'
              : isPdf
                ? 'var(--surface-panel)'
                : 'var(--app-bg)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            transition: isResizing ? 'none' : 'right 0.2s ease'
          }}
        >
          {/* Panneau Plan flottant en mode Plein Écran */}
          {isOutlineOpen && !isPdf && (
            <div
              style={{
                position: 'fixed',
                top: '16px',
                bottom: '16px',
                [outlinePosition === 'left' ? 'left' : 'right']: showAIInFullscreen
                  ? `${aiWidth + 16}px`
                  : '16px',
                zIndex: 100000020,
                borderRadius: '8px',
                overflow: 'hidden',
                boxShadow: '0 20px 50px rgba(0, 0, 0, 0.85)',
                border: '1px solid var(--border-strong)'
              }}
            >
              <OutlinePanel
                headings={headings}
                activeHeadingId={activeHeadingId}
                onSelectHeading={handleSelectHeading}
                onClose={() => setIsOutlineOpen(false)}
                position={outlinePosition}
                onChangePosition={handleChangeOutlinePosition}
                isFloating={true}
              />
            </div>
          )}

          {/* Bouton discret pour ouvrir le plan en plein écran si fermé */}
          {!isOutlineOpen && !isPdf && (
            <button
              onClick={handleToggleOutline}
              title="Afficher le plan du document (Ctrl+Shift+O)"
              style={{
                position: 'fixed',
                top: '16px',
                [outlinePosition === 'left' ? 'left' : 'right']: showAIInFullscreen
                  ? `${aiWidth + 16}px`
                  : '16px',
                zIndex: 100000015,
                backgroundColor: 'rgba(24, 24, 27, 0.85)',
                backdropFilter: 'blur(8px)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: 'var(--fs-sm)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
                transition: 'all 0.15s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(39, 39, 42, 0.95)'
                e.currentTarget.style.color = 'var(--accent-color)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(24, 24, 27, 0.85)'
                e.currentTarget.style.color = 'var(--text-primary)'
              }}
            >
              <OutlineIcon size={14} />
              <span>Plan</span>
            </button>
          )}
          {isPdf ? (
            <div
              style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}
            >
              <PdfViewer
                currentFilePath={currentFile}
                fileSize={findNode(treeNodes, currentFile)?.size}
                modifiedAt={timeAgo(findNode(treeNodes, currentFile)?.mtime)}
                onDelete={() => handleDeleteNotes([currentFile])}
                showAIWorkspace={showAIInFullscreen}
                onToggleAIWorkspace={() => setShowAIInFullscreen(!showAIInFullscreen)}
                activeAI={activeAI}
                isFullscreen={true}
                onToggleFullscreen={handleToggleRenderFullscreen}
                isResizing={isResizing}
                initialPageNumber={targetPdfPage}
                lastActiveNote={lastActiveNote}
                allNotes={files}
                onShowToast={showClaudeToast}
              />
            </div>
          ) : noteLoadError && noteLoadError.file === currentFile ? (
            <UnreadableNotePanel
              filePath={currentFile}
              errorMessage={noteLoadError.message}
              isRetrying={isRetryingNoteLoad}
              onRetry={() => void retryLoadOpenNote()}
            />
          ) : isHtml ? (
            <>
            <InsertFrame
              open={insertBar.fullscreenOpen}
              layout={insertBar.layout}
              getFrame={() => fullscreenHtmlIframeRef.current}
              onHide={() => setInsertBarFullscreen(false)}
              snippets={snippets}
              notes={files}
              currentFile={currentFile || ''}
              currentContent={fileContent}
            >
            <iframe
              ref={fullscreenHtmlIframeRef}
              {...{ [PREVIEW_FRAME_ATTR]: currentFile ?? '' }}
              title="Fullscreen HTML Preview"
              srcDoc={fullscreenHtmlSrcDoc}
              onLoad={() => {
                try {
                  const saved = localStorage.getItem('html_scroll_' + currentFile)
                  if (saved && fullscreenHtmlIframeRef.current?.contentWindow) {
                    const { ratio, scrollY } = JSON.parse(saved)
                    fullscreenHtmlIframeRef.current.contentWindow.postMessage(
                      {
                        type: 'SET_SCROLL',
                        ratio,
                        scrollY,
                        preferRatio: true
                      },
                      '*'
                    )
                  }
                  fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
                    previewThemeMessage(),
                    '*'
                  )
                    fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
                      { type: 'SET_SHORTCUTS', combos: shortcutCombos },
                      '*'
                    )
                  if (fullscreenHtmlIframeRef.current?.contentWindow && zoomLevel) {
                    fullscreenHtmlIframeRef.current.contentWindow.postMessage(
                      {
                        type: 'SET_HTML_ZOOM',
                        zoom: zoomLevel
                      },
                      '*'
                    )
                  }
                  if (fullscreenHtmlIframeRef.current?.contentWindow && snippets.length > 0) {
                    fullscreenHtmlIframeRef.current.contentWindow.postMessage(
                      {
                        type: 'UPDATE_PREVIEW_SNIPPETS',
                        snippets
                      },
                      '*'
                    )
                  }
                } catch (err) {
                  console.debug('[App]', err)
                }
              }}
              // Sans allow-same-origin : le JS de la note n'atteint ni l'app ni les fichiers (chantier 3b-2)
              sandbox="allow-scripts allow-modals allow-forms"
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                backgroundColor: 'transparent',
                pointerEvents: isResizing ? 'none' : 'auto'
              }}
            />
            </InsertFrame>
            <ChartBuilderModal
              isOpen={fullscreenChartModal.open}
              initialSpec={fullscreenChartModal.initialSpec}
              noteHtml={fileContent}
              isEditing={!!fullscreenChartModal.editId}
              onClose={() => setFullscreenChartModal({ open: false })}
              onSubmit={(html) => {
                const editId = fullscreenChartModal.editId
                setFullscreenChartModal({ open: false })
                fullscreenHtmlIframeRef.current?.contentWindow?.postMessage(
                  { type: 'NF_INSERT_CHART', html, editId },
                  '*'
                )
              }}
            />
            </>
          ) : (
            <div
              ref={fullscreenMarkdownRef}
              onKeyDownCapture={handleEditorKeyDown}
              onKeyUp={handleKeyUp}
              onClick={handleClick}
              style={{
                flex: 1,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: 'var(--app-bg)'
              }}
            >
              {editorMode === 'preview' ? (
                <div
                  onScroll={(e) => {
                    const el = e.currentTarget
                    const max = el.scrollHeight - el.clientHeight
                    const ratio = max > 0 ? el.scrollTop / max : 0
                    if (currentFile) {
                      try {
                        localStorage.setItem(
                          'markdown_scroll_' + currentFile,
                          JSON.stringify({ ratio, scrollTop: el.scrollTop })
                        )
                      } catch (err) {
                        console.debug('[App]', err)
                      }
                    }
                    if (fullscreenMarkdownRef.current) {
                      const domHeadings =
                        fullscreenMarkdownRef.current.querySelectorAll('h1, h2, h3, h4, h5, h6')
                      let activeId: string | null = null
                      for (let i = 0; i < domHeadings.length; i++) {
                        const rect = domHeadings[i].getBoundingClientRect()
                        if (rect.top <= 140) {
                          const text = domHeadings[i].textContent || ''
                          activeId = slugifyHeading(text)
                        } else {
                          break
                        }
                      }
                      if (activeId) {
                        setActiveHeadingId(activeId)
                      }
                    }
                  }}
                  style={{
                    flex: 1,
                    height: '100%',
                    overflowY: 'auto',
                    padding: '36px 48px 96px 48px',
                    boxSizing: 'border-box'
                  }}
                >
                  <div
                    className="wmde-markdown"
                    style={{
                      maxWidth: '1100px',
                      width: '100%',
                      margin: '0 auto',
                      zoom: `${zoomLevel}%`,
                      transition: 'zoom 0.18s cubic-bezier(0.16, 1, 0.3, 1)'
                    }}
                  >
                    <MDEditor.Markdown
                      source={fileContent}
                      style={{ background: 'transparent' }}
                      rehypePlugins={[[rehypeSanitize, defaultSchema]]}
                    />
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    flex: 1,
                    height: '100%',
                    overflow: 'hidden',
                    padding: '16px 48px 24px 48px'
                  }}
                >
                  <MDEditor
                    value={fileContent}
                    onChange={handleContentChange}
                    height="100%"
                    style={{
                      height: '100%',
                      borderRadius: 0,
                      border: 'none',
                      background: 'transparent'
                    }}
                    preview={editorMode === 'edit' ? 'edit' : 'live'}
                    commands={modernCommands}
                    extraCommands={[]}
                    hideToolbar={true}
                    previewOptions={{
                      remarkPlugins: [wikiLinkPlugin],
                      rehypePlugins: [
                        [
                          rehypeSanitize,
                          {
                            ...defaultSchema,
                            attributes: {
                              ...defaultSchema.attributes,
                              span: [
                                ...(defaultSchema.attributes?.span || []),
                                'style',
                                'className'
                              ],
                              div: [...(defaultSchema.attributes?.div || []), 'style', 'className'],
                              p: [...(defaultSchema.attributes?.p || []), 'style', 'className']
                            }
                          }
                        ]
                      ]
                    }}
                  />
                </div>
              )}

              <SnippetPalette
                isOpen={isSnippetPaletteOpen}
                onClose={() => setIsSnippetPaletteOpen(false)}
                scope="markdown"
                snippets={markdownPaletteSnippets}
                initialQuery={snippetQuery}
                selectedIndex={snippetSelectedIndex}
                position={snippetPalettePos}
                onSelectSnippet={handleSelectMarkdownSnippet}
              />
            </div>
          )}
        </div>
      )}

      {/* Indicateur flottant universel de zoom (actif dans tous les modes et plein écran) */}
      {showZoomIndicator && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '28px',
            backgroundColor: 'rgba(24, 24, 27, 0.94)',
            color: 'var(--text-strong)',
            padding: '8px 18px',
            borderRadius: '24px',
            fontSize: 'var(--fs-md)',
            fontWeight: 600,
            zIndex: 100000005,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 24px rgba(0,0,0,0.6)',
            border: '1px solid var(--border-strong)',
            backdropFilter: 'blur(10px)',
            transition: 'opacity 0.2s ease'
          }}
        >
          <ZoomInIcon size={14} color="#38bdf8" />
          <span>Zoom : {zoomLevel}%</span>
        </div>
      )}

      {/* Floating Zen Mode exit button */}
      {isZenMode && (
        <button
          className="hv-background-color-surface-input"
          onClick={() => setIsZenMode(false)}
          style={{
            position: 'fixed',
            top: 14,
            right: 18,
            zIndex: 9999999,
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid rgba(168, 85, 247, 0.4)',
            color: '#c084fc',
            borderRadius: '20px',
            padding: '5px 14px',
            fontSize: 'var(--fs-sm)',
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.15s ease'
          }}
        >
            <span>
              <MoonIcon size={13} style={{ verticalAlign: '-2px', marginRight: '6px' }} />
              Mode zen actif
            </span>
          <kbd
            style={{
              fontSize: 'var(--fs-xs)',
              opacity: 0.8,
              background: 'var(--surface-input)',
              padding: '1px 5px',
              borderRadius: '4px'
            }}
          >
            Échap
          </kbd>
        </button>
      )}

      {/* History Time Travel Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        currentFilePath={currentFile}
        currentContent={fileContent}
        onBeforeRestore={async () => {
          // Conflit en cours : la saisie n'est pas sur le disque et ne peut pas y aller sans choix
          if (
            noteConflictRef.current &&
            noteConflictRef.current.file === activeLoadedFileRef.current
          ) {
            notifyApiError(
              'Restauration',
              new Error('résous d’abord le conflit avec la version du disque (barre en haut).')
            )
            return false
          }
          // La saisie en attente est écrite d'abord : l'instantané forcé du main la contiendra
          return flushPendingSave()
        }}
        onRestore={(restored) => {
          // Le main vient d'écrire cette version : c'est la nouvelle base, rien à réécrire
          if (
            activeLoadedFileRef.current &&
            savedContentRef.current.file === activeLoadedFileRef.current
          ) {
            savedContentRef.current = { file: activeLoadedFileRef.current, content: restored }
          }
          showNoteConflict(null)
          handleContentChange(restored)
        }}
      />

      {/* Export Modal (PDF, Word docx, HTML) */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        noteTitle={getNoteTitle()}
        content={fileContent}
        htmlRendered={isHtml ? fileContent : undefined}
        currentFilePath={currentFile}
      />

      {/* Safe Link Refactoring Preview Modal */}
      <LinkRenameModal
        isOpen={isRenameModalOpen}
        plan={pendingRenamePlan}
        isSubmitting={isApplyingRename}
        onApply={handleApplyRenamePlan}
        onCancel={() => {
          setIsRenameModalOpen(false)
          setPendingRenamePlan(null)
        }}
      />

      {/* New Course Session Modal */}
      {isNewSessionModalOpen && newSessionSuggestion && (
        <NewSessionModal
          key={`${newSessionTargetFolder}:${newSessionSuggestion.nextSessionNumber}`}
          isOpen={isNewSessionModalOpen}
          targetFolder={newSessionTargetFolder}
          suggestion={newSessionSuggestion}
          templates={availableTemplates}
          isSubmitting={isSubmittingNewSession}
          onSubmit={handleSubmitNewSession}
          onCancel={() => setIsNewSessionModalOpen(false)}
        />
      )}

      {/* Conflit avec le disque : position fixe, visible aussi en plein écran */}
      {noteConflict && noteConflict.file === currentFile && (
        <ExternalChangeBar
          message={noteConflict.message}
          reason={noteConflict.reason}
          isBusy={isResolvingConflict}
          onReload={() => void handleConflictReload()}
          onKeepMine={() => void handleConflictKeepMine()}
          onSaveCopy={() => void handleConflictSaveCopy()}
        />
      )}

      {/* Undo Rename / Move Toast Notification */}
      {undoRenameBanner && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 10000,
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid var(--accent-color)',
            borderRadius: '8px',
            padding: '12px 18px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            color: 'var(--text-strong)',
            fontSize: 'var(--fs-md)'
          }}
        >
          <span>{undoRenameBanner.message}</span>
          <button
            onClick={() => handleUndoRename(undoRenameBanner.operationId)}
            style={{
              backgroundColor: 'var(--accent-strong)',
              color: 'var(--text-strong)',
              border: 'none',
              borderRadius: '5px',
              padding: '6px 14px',
              fontSize: 'var(--fs-md)',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Annuler le renommage
          </button>
          <button
            onClick={() => setUndoRenameBanner(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: 'var(--fs-xl)',
              lineHeight: 1
            }}
            title="Ignorer"
          >
            ×
          </button>
        </div>
      )}
      </div>
      {/* Boutons de la fenêtre : en dernier dans le document. Electron applique les zones « déplacer »
          et « cliquable » dans l'ordre du document ; placés avant les en-têtes (zones de déplacement),
          ils étaient recouverts par elles et le clic déplaçait la fenêtre au lieu d'agir */}
      {!isRenderFullscreen && (
        <TitleBar
          onShowSidebar={isSidebarCollapsed ? () => setIsSidebarCollapsed(false) : undefined}
        />
      )}
    </div>
  )
}

export default App
