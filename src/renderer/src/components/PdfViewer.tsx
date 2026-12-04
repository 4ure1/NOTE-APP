import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useId,
  type ReactNode
} from 'react'
import Modal from './Modal'
import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import { describeApiError, notifyApiError, ensureSuccess } from '../utils/apiError'
import { anchoredScroll, stepPdfScale } from '../utils/zoomAnchor'
import { LocalCMapReaderFactory } from '../utils/pdfCMaps'
import {
  PdfIcon,
  ExternalLinkIcon,
  TrashIcon,
  ClaudeIcon,
  ChatGPTIcon,
  GeminiIcon,
  ZoomInIcon,
  ZoomOutIcon,
  RotateCwIcon,
  MoonIcon,
  FolderIcon,
  SparklesIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  PinIcon,
  SearchIcon,
  XIcon
} from './Icons'
import {
  PdfAnnotation,
  HighlightColor,
  HighlightRect,
  HIGHLIGHT_COLORS,
  formatPdfQuoteBlock,
  insertQuoteIntoNoteContent,
  upsertAnnotation,
  removeAnnotation,
  findAnnotationAt
} from '../utils/pdfAnnotations'
import {
  buildPdfHits,
  findTextMatches,
  firstHitFromPage,
  pageTextFromItems,
  pieceAt,
  stepHit,
  type PdfSearchHit
} from '../utils/pdfSearch'

// Configurer le worker PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker

export interface PdfViewerProps {
  currentFilePath: string
  fileSize?: number
  modifiedAt?: string
  initialPageNumber?: number
  lastActiveNote?: string | null
  allNotes?: string[]
  onDelete?: () => void
  showAIWorkspace?: boolean
  onToggleAIWorkspace?: () => void
  activeAI?: 'agent' | 'claude' | 'chatgpt' | 'gemini'
  isFullscreen?: boolean
  onToggleFullscreen?: () => void
  isResizing?: boolean
  isSideBySide?: boolean
  onOpenSideBySide?: () => void
  onShowToast?: (message: string) => void
  /**
   * Note de destination ouverte dans l'éditeur : l'extrait y est inséré par l'éditeur (renvoie true).
   * Écrit directement sur le disque, il était écrasé par la sauvegarde suivante de l'éditeur.
   */
  onInsertIntoNote?: (notePath: string, block: string, isHtml: boolean) => boolean
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes === 0) return ''
  const k = 1024
  const sizes = ['o', 'Ko', 'Mo', 'Go']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

/** Où ouvrir le menu d'un surlignage (coordonnées d'écran de son premier rectangle). */
interface HighlightAnchor {
  left: number
  top: number
  width: number
}

function createAnnotationId(): string {
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

// Composant de rendu pour une page individuelle
function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  scale,
  rotation,
  darkMode,
  annotations,
  onVisible,
  onHighlightClick,
  onTextLayerReady
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy
  pageNumber: number
  scale: number
  rotation: number
  darkMode: boolean
  annotations: PdfAnnotation[]
  onVisible?: (pageNumber: number) => void
  onHighlightClick: (ann: PdfAnnotation, anchor: HighlightAnchor) => void
  /** Couche de texte (re)dessinée : la recherche y repose ses repères. */
  onTextLayerReady?: (pageNumber: number, layer: HTMLElement) => void
}): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 600,
    height: 800
  })
  const [isRendered, setIsRendered] = useState(false)
  const [isInView, setIsInView] = useState(false)
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null)
  const textLayerTaskRef = useRef<pdfjsLib.TextLayer | null>(null)
  const onTextLayerReadyRef = useRef(onTextLayerReady)
  useEffect(() => {
    onTextLayerReadyRef.current = onTextLayerReady
  }, [onTextLayerReady])

  // Observer pour détecter quand la page est proche de l'écran (rendu lazy)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry.isIntersecting) {
          setIsInView(true)
          onVisible?.(pageNumber)
        }
      },
      { rootMargin: '600px 0px' }
    )
    observer.observe(el)
    return (): void => observer.disconnect()
  }, [pageNumber, onVisible])

  // Obtenir les dimensions initiales de la page
  useEffect(() => {
    let active = true
    pdfDoc.getPage(pageNumber).then((page) => {
      if (!active) return
      const vp = page.getViewport({ scale: 1, rotation })
      setDimensions({ width: vp.width, height: vp.height })
    })
    return (): void => {
      active = false
    }
  }, [pdfDoc, pageNumber, rotation])

  // Rendu ultra-net haute résolution de la page sur canvas + Couche de texte
  useEffect(() => {
    if (!isInView) return
    let active = true

    // Pendant un zoom continu (molette, pincement), l'ancienne image est seulement étirée par le CSS :
    // la page n'est redessinée qu'une fois le geste posé (sinon un rendu complet par cran, saccadé)
    const timer = setTimeout(async (): Promise<void> => {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (!active || !canvasRef.current) return

        const canvas = canvasRef.current
        // Rendu hors écran, puis recopié d'un coup : la page ne passe jamais par un blanc
        const off = document.createElement('canvas')
        const ctx = off.getContext('2d', { alpha: false }) || off.getContext('2d')
        if (!ctx) return

        // Annuler le rendu précédent s'il était en cours
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel()
          } catch {
            /* ignore */
          }
        }

        // Multiplicateur Haute Définition : minimum 2x ou DPR système pour éliminer tout flou
        const dpr = Math.max(window.devicePixelRatio || 1, 2)
        const viewport = page.getViewport({ scale, rotation })

        // Dimensions physiques en pixels pour le bitmap (ultra-haute résolution)
        off.width = Math.floor(viewport.width * dpr)
        off.height = Math.floor(viewport.height * dpr)

        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'

        const renderContext = {
          canvasContext: ctx,
          transform: [dpr, 0, 0, dpr, 0, 0],
          viewport
        }

        const task = page.render(renderContext)
        renderTaskRef.current = task
        await task.promise
        if (active) {
          canvas.width = off.width
          canvas.height = off.height
          const visible = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d')
          visible?.drawImage(off, 0, 0)
          setIsRendered(true)

          // Rendu de la couche de texte PDF.js pour permettre la sélection de texte
          if (textLayerRef.current) {
            textLayerRef.current.innerHTML = ''
            try {
              if (textLayerTaskRef.current) {
                try {
                  textLayerTaskRef.current.cancel()
                } catch {
                  /* ignore */
                }
              }
              const textContent = await page.getTextContent()
              if (active && textContent.items.length > 0 && textLayerRef.current) {
                const textLayer = new pdfjsLib.TextLayer({
                  textContentSource: textContent,
                  container: textLayerRef.current,
                  viewport
                })
                textLayerTaskRef.current = textLayer
                await textLayer.render()
                if (active && textLayerRef.current) {
                  onTextLayerReadyRef.current?.(pageNumber, textLayerRef.current)
                }
              }
            } catch (textErr: unknown) {
              const errName = (textErr as { name?: string })?.name
              if (errName !== 'RenderingCancelledException') {
                console.warn(`[textLayer] page ${pageNumber}:`, textErr)
              }
            }
          }
        }
      } catch (err: unknown) {
        const errName = (err as { name?: string })?.name
        if (errName !== 'RenderingCancelledException') {
          console.warn(`Erreur rendu page ${pageNumber}:`, err)
        }
      }
    }, 140)

    return (): void => {
      active = false
      clearTimeout(timer)
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel()
        } catch {
          /* ignore */
        }
      }
      if (textLayerTaskRef.current) {
        try {
          textLayerTaskRef.current.cancel()
        } catch {
          /* ignore */
        }
      }
    }
  }, [pdfDoc, pageNumber, scale, rotation, isInView])

  const scaledWidth = Math.floor(dimensions.width * scale)
  const scaledHeight = Math.floor(dimensions.height * scale)
  const pageAnnotations = annotations.filter((a) => a.pageNumber === pageNumber)

  // La couche de texte est au-dessus des surlignages (sélection) : un point de la page est rapporté
  // au surlignage qu'il touche
  const annotationAtPoint = (clientX: number, clientY: number): PdfAnnotation | null => {
    const el = containerRef.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return null
    return findAnnotationAt(
      annotations,
      pageNumber,
      (clientX - r.left) / r.width,
      (clientY - r.top) / r.height
    )
  }
  const openAnnotation = (ann: PdfAnnotation): void => {
    const el = containerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const first = ann.rects[0]
    onHighlightClick(ann, {
      left: r.left + (first ? first.x : 0) * r.width,
      top: r.top + (first ? first.y : 0) * r.height,
      width: (first ? first.width : 0) * r.width
    })
  }

  return (
    <div
      ref={containerRef}
      data-page-number={pageNumber}
      style={{
        width: `${scaledWidth}px`,
        height: `${scaledHeight}px`,
        margin: '16px auto',
        backgroundColor: '#ffffff',
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.3)',
        borderRadius: '3px',
        position: 'relative',
        filter: darkMode ? 'invert(0.92) hue-rotate(180deg)' : 'none',
        transition: 'filter 0.2s ease',
        overflow: 'hidden'
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: `${scaledWidth}px`,
          height: `${scaledHeight}px`,
          display: isRendered ? 'block' : 'none',
          imageRendering: 'auto'
        }}
      />

      {/* Couche de surlignages / Annotations */}
      <div
        className="pdf-highlights-layer"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: 2
        }}
      >
        {pageAnnotations.map((ann) => (
          <div key={ann.id}>
            {ann.rects.map((rect, idx) => (
              <div
                key={`${ann.id}-${idx}`}
                onClick={(e): void => {
                  e.stopPropagation()
                  openAnnotation(ann)
                }}
                title={`Surligné (${HIGHLIGHT_COLORS[ann.color]?.name || ann.color}) — Cliquer pour options`}
                style={{
                  position: 'absolute',
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.width * 100}%`,
                  height: `${rect.height * 100}%`,
                  backgroundColor: HIGHLIGHT_COLORS[ann.color]?.bg || HIGHLIGHT_COLORS.yellow.bg,
                  borderBottom: `2px solid ${HIGHLIGHT_COLORS[ann.color]?.border || HIGHLIGHT_COLORS.yellow.border}`,
                  borderRadius: '2px',
                  mixBlendMode: 'multiply',
                  pointerEvents: 'auto',
                  cursor: 'pointer'
                }}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Couche de texte PDF.js (sélection native alignée au canvas) */}
      <div
        ref={textLayerRef}
        className="textLayer"
        onClick={(e): void => {
          // Clic simple (pas la fin d'une sélection) sur un surlignage : ses options
          const sel = window.getSelection()
          if (sel && !sel.isCollapsed) return
          const ann = annotationAtPoint(e.clientX, e.clientY)
          if (ann) openAnnotation(ann)
        }}
        onMouseMove={(e): void => {
          if (pageAnnotations.length === 0 || e.buttons !== 0) return
          const over = !!annotationAtPoint(e.clientX, e.clientY)
          const el = e.currentTarget
          const cursor = over ? 'pointer' : ''
          if (el.style.cursor !== cursor) el.style.cursor = cursor
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: `${scaledWidth}px`,
          height: `${scaledHeight}px`,
          overflow: 'hidden',
          opacity: 1,
          lineHeight: 1,
          transformOrigin: '0 0',
          pointerEvents: 'auto',
          userSelect: 'text',
          zIndex: 3
        }}
      />

      {!isRendered && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-secondary)',
            fontSize: 'var(--fs-sm)',
            fontFamily: 'sans-serif'
          }}
        >
          Page {pageNumber}
        </div>
      )}
    </div>
  )
}

// Lecteur PDF visé par Ctrl + / Ctrl − / Ctrl+0 (événement 'nf-pdf-zoom' de l'app) : le dernier cliqué,
// sinon le lecteur principal (pas celui du panneau côte à côte)
let activePdfViewerId = ''
// Lecteur sous la souris : prioritaire pour Ctrl + / Ctrl − (côte à côte, on vise ce qu'on regarde)
let hoveredPdfViewerId = ''

function isTargetViewer(viewerId: string, isSideBySide: boolean): boolean {
  if (hoveredPdfViewerId) return hoveredPdfViewerId === viewerId
  if (activePdfViewerId) return activePdfViewerId === viewerId
  return !isSideBySide
}

const NO_FIND_HITS: PdfSearchHit[] = []

// Fenêtre « Envoyer l'extrait vers une note » : couleurs du thème, tons neutres (pas de halo ni de
// fond bleuté), l'accent seulement pour le choix actif et le bouton principal
const SEND_TO_NOTE_CSS = `
.nf-sq{display:flex;flex-direction:column;gap:14px;padding:18px 18px 16px;color:var(--text-primary);font-size:var(--fs-sm);}
.nf-sq-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
.nf-sq-head h3{margin:0;font-size:var(--fs-lg);font-weight:600;color:var(--text-strong);}
.nf-sq-head p{margin:3px 0 0;color:var(--text-muted);font-size:var(--fs-xs);}
.nf-sq-x{display:grid;place-items:center;width:28px;height:28px;border-radius:7px;border:0;background:transparent;color:var(--text-muted);cursor:pointer;}
.nf-sq-x:hover{background:var(--element-bg-hover);color:var(--text-strong);}
.nf-sq-quote{margin:0;max-height:120px;overflow:auto;padding:10px 12px;border-radius:8px;background:var(--surface-sunken);border:1px solid var(--border-subtle);color:var(--text-secondary);font-style:italic;line-height:1.55;white-space:pre-wrap;}
.nf-sq-field{display:flex;flex-direction:column;gap:6px;}
.nf-sq-label{color:var(--text-muted);font-size:var(--fs-xs);font-weight:600;letter-spacing:.03em;text-transform:uppercase;}
.nf-sq-choice{display:flex;align-items:flex-start;gap:10px;padding:9px 11px;border-radius:9px;border:1px solid var(--border-subtle);background:var(--surface-control);cursor:pointer;}
.nf-sq-choice:hover{border-color:var(--border-strong);}
.nf-sq-choice.on{border-color:var(--text-muted);background:var(--element-active);}
.nf-sq-choice input[type=radio]{margin:2px 0 0;accent-color:var(--accent-color);}
.nf-sq-choice-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;color:var(--text-strong);}
.nf-sq-choice-main small{color:var(--text-muted);font-size:var(--fs-xs);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nf-sq-input{width:100%;box-sizing:border-box;padding:7px 10px;border-radius:7px;border:1px solid var(--border-input);background:var(--surface-input);color:var(--text-primary);font:inherit;outline:none;}
.nf-sq-input:focus{border-color:var(--text-muted);}
.nf-sq-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:2px;}
.nf-sq-hint{color:var(--text-muted);font-size:var(--fs-xs);}
.nf-sq-hint kbd{font-family:var(--font-mono);font-size:10.5px;padding:1px 5px;border-radius:4px;background:var(--surface-control);border:1px solid var(--border-subtle);}
.nf-sq-actions{display:flex;gap:8px;}
.nf-sq-ghost{padding:7px 14px;border-radius:8px;border:1px solid var(--border-subtle);background:transparent;color:var(--text-secondary);font:inherit;cursor:pointer;}
.nf-sq-ghost:hover{color:var(--text-strong);border-color:var(--border-strong);}
.nf-sq-primary{padding:7px 18px;border-radius:8px;border:0;background:var(--accent-color);color:#fff;font:inherit;font-weight:600;cursor:pointer;}
.nf-sq-primary:hover{background:var(--accent-color-hover);}
`

export default function PdfViewer({
  currentFilePath,
  fileSize,
  modifiedAt,
  initialPageNumber,
  lastActiveNote,
  allNotes = [],
  onDelete,
  showAIWorkspace = false,
  onToggleAIWorkspace,
  activeAI = 'claude',
  isResizing = false,
  isSideBySide = false,
  onShowToast,
  onInsertIntoNote
}: PdfViewerProps): ReactNode {
  const viewerId = useId()
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [scale, setScale] = useState<number>(1.0)
  const [rotation, setRotation] = useState<number>(0)
  const [darkMode, setDarkMode] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isScannedPdf, setIsScannedPdf] = useState<boolean>(false)

  // Annotations
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([])

  // Popover de sélection flottante
  const [selectionPopover, setSelectionPopover] = useState<{
    text: string
    pageNumber: number
    rects: HighlightRect[]
    x: number
    y: number
  } | null>(null)

  // Popover de surlignage existant
  const [activeHighlight, setActiveHighlight] = useState<{
    ann: PdfAnnotation
    x: number
    y: number
  } | null>(null)

  // Modale "Envoyer vers la note"
  const [sendToNoteTarget, setSendToNoteTarget] = useState<{
    text: string
    pageNumber: number
    rects?: HighlightRect[]
  } | null>(null)
  const [selectedDestNote, setSelectedDestNote] = useState<string>('')
  const [isCreatingNewNote, setIsCreatingNewNote] = useState<boolean>(false)
  const [newNoteName, setNewNoteName] = useState<string>('')
  const [quoteComment, setQuoteComment] = useState<string>('')
  // Destination de l'extrait : note ouverte, autre note existante ou nouvelle note
  const [destMode, setDestMode] = useState<'open' | 'other' | 'new'>('open')

  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRootRef = useRef<HTMLDivElement>(null)
  // Échelle à jour pour la molette (plusieurs crans avant un rendu) et défilement à recaler après rendu
  const scaleRef = useRef(scale)
  useEffect(() => {
    scaleRef.current = scale
  }, [scale])
  const zoomAnchorRef = useRef<{
    left: number
    top: number
    mx: number
    my: number
    ratio: number
  } | null>(null)
  useLayoutEffect(() => {
    const a = zoomAnchorRef.current
    const container = containerRef.current
    zoomAnchorRef.current = null
    if (!a || !container) return
    const pos = anchoredScroll(a.left, a.top, a.mx, a.my, a.ratio)
    container.scrollLeft = pos.left
    container.scrollTop = pos.top
  }, [scale])

  // Ctrl + / Ctrl − / Ctrl+0 de l'app : pour ce lecteur s'il est le dernier cliqué (ou le principal)
  useEffect(() => {
    const onZoom = (e: Event): void => {
      if (!isTargetViewer(viewerId, isSideBySide)) return
      e.preventDefault()
      const dir = (e as CustomEvent<'in' | 'out' | 'reset'>).detail
      setScale((prev) => stepPdfScale(prev, dir))
    }
    // Clic ailleurs (note, barre latérale) : ce lecteur n'est plus visé
    const onPointerElsewhere = (e: PointerEvent): void => {
      const root = viewerRootRef.current
      if (activePdfViewerId === viewerId && root && !root.contains(e.target as Node)) {
        activePdfViewerId = ''
      }
    }
    window.addEventListener('nf-pdf-zoom', onZoom)
    window.addEventListener('pointerdown', onPointerElsewhere, true)
    return () => {
      window.removeEventListener('nf-pdf-zoom', onZoom)
      window.removeEventListener('pointerdown', onPointerElsewhere, true)
      if (activePdfViewerId === viewerId) activePdfViewerId = ''
      if (hoveredPdfViewerId === viewerId) hoveredPdfViewerId = ''
    }
  }, [viewerId, isSideBySide])
  const touchStartDistRef = useRef<number | null>(null)
  const initialTouchScaleRef = useRef<number>(1.0)
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleContainerScroll = useCallback((): void => {
    const el = containerRef.current
    if (!el) return
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current)
    scrollTimeoutRef.current = setTimeout((): void => {
      const max = el.scrollHeight - el.clientHeight
      const ratio = max > 0 ? el.scrollTop / max : 0
      try {
        localStorage.setItem(
          'pdf_scroll_' + currentFilePath,
          JSON.stringify({ scrollTop: el.scrollTop, ratio })
        )
      } catch {
        /* ignore */
      }
    }, 50)
  }, [currentFilePath])

  // Extraire le nom de fichier
  const fileName = currentFilePath.includes('/')
    ? currentFilePath.substring(currentFilePath.lastIndexOf('/') + 1)
    : currentFilePath

  // Charger les annotations existantes pour ce PDF
  useEffect(() => {
    let isMounted = true
    if (window.api?.getPdfAnnotations) {
      window.api
        .getPdfAnnotations(currentFilePath)
        .then((anns) => {
          if (isMounted && Array.isArray(anns)) {
            setAnnotations(anns)
          }
        })
        .catch((err) => notifyApiError('Chargement des annotations', err))
    }
    return (): void => {
      isMounted = false
    }
  }, [currentFilePath])

  // Sauvegarder les annotations
  const persistAnnotations = useCallback(
    async (newAnns: PdfAnnotation[]): Promise<void> => {
      setAnnotations(newAnns)
      if (window.api?.savePdfAnnotations) {
        try {
          await window.api.savePdfAnnotations(currentFilePath, newAnns)
        } catch (err) {
          notifyApiError('Sauvegarde des annotations', err)
        }
      }
    },
    [currentFilePath]
  )

  // Charger le document PDF via PDF.js
  useEffect(() => {
    let isMounted = true

    const loadDoc = async (): Promise<void> => {
      setLoading(true)
      setLoadError(null)
      setIsScannedPdf(false)

      try {
        let uint8Array: Uint8Array | null = null

        // Lecture en binaire direct via preload
        if (window.api?.readBinaryFile) {
          const base64 = await window.api.readBinaryFile(currentFilePath)
          if (base64) {
            const binaryString = atob(base64)
            const len = binaryString.length
            const bytes = new Uint8Array(len)
            for (let i = 0; i < len; i++) {
              bytes[i] = binaryString.charCodeAt(i)
            }
            uint8Array = bytes
          }
        }

        if (!uint8Array || uint8Array.length === 0) {
          throw new Error('Fichier PDF introuvable ou vide')
        }

        const loadingTask = pdfjsLib.getDocument({
          data: uint8Array,
          CMapReaderFactory: LocalCMapReaderFactory,
          isEvalSupported: false
        })

        const doc = await loadingTask.promise
        if (isMounted) {
          setPdfDoc(doc)
          setNumPages(doc.numPages)

          // Vérifier si le document PDF est un scan sans couche de texte
          try {
            let foundText = false
            const checkPages = Math.min(doc.numPages, 3)
            for (let p = 1; p <= checkPages; p++) {
              const testPage = await doc.getPage(p)
              const tc = await testPage.getTextContent()
              if (tc.items.length > 0) {
                foundText = true
                break
              }
            }
            if (isMounted) {
              setIsScannedPdf(!foundText)
            }
          } catch {
            /* ignore */
          }

          let initialPage = initialPageNumber || 1
          let savedScrollTop: number | null = null
          let savedRatio: number | null = null
          try {
            if (!initialPageNumber) {
              const savedPageStr = localStorage.getItem('pdf_page_' + currentFilePath)
              if (savedPageStr) {
                const p = parseInt(savedPageStr, 10)
                if (p >= 1 && p <= doc.numPages) initialPage = p
              }
            }
            const savedScrollStr = localStorage.getItem('pdf_scroll_' + currentFilePath)
            if (savedScrollStr && !initialPageNumber) {
              const parsed = JSON.parse(savedScrollStr)
              if (typeof parsed.scrollTop === 'number') savedScrollTop = parsed.scrollTop
              if (typeof parsed.ratio === 'number') savedRatio = parsed.ratio
            }
          } catch {
            /* ignore */
          }

          setCurrentPage(initialPage)
          setLoading(false)

          const restorePdfScroll = (): void => {
            if (!isMounted || !containerRef.current) return
            if (initialPage > 1) {
              const pageEl = containerRef.current.querySelector(
                `[data-page-number="${initialPage}"]`
              )
              if (pageEl) {
                pageEl.scrollIntoView({ behavior: 'auto', block: 'start' })
                return
              }
            }
            if (savedScrollTop !== null && savedScrollTop > 0) {
              containerRef.current.scrollTop = savedScrollTop
            } else if (savedRatio !== null && savedRatio > 0) {
              const max = containerRef.current.scrollHeight - containerRef.current.clientHeight
              if (max > 0) containerRef.current.scrollTop = savedRatio * max
            }
          }

          setTimeout(restorePdfScroll, 100)
          setTimeout(restorePdfScroll, 350)
          setTimeout(restorePdfScroll, 700)

          // Calculer le zoom initial adapté à la largeur de l'écran
          doc.getPage(1).then((firstPage) => {
            if (!isMounted || !containerRef.current) return
            const vp = firstPage.getViewport({ scale: 1 })
            const containerWidth = containerRef.current.clientWidth - 64
            if (containerWidth > 0 && vp.width > 0) {
              const fitScale = Math.min(Math.max(containerWidth / vp.width, 0.6), 1.5)
              setScale(parseFloat(fitScale.toFixed(2)))
            }
          })
        }
      } catch (err: unknown) {
        console.error('Erreur chargement PDF.js:', err)
        if (isMounted) {
          const msg = err instanceof Error ? err.message : 'Erreur inconnue'
          setLoadError(msg)
          setLoading(false)
        }
      }
    }

    loadDoc()

    return (): void => {
      isMounted = false
    }
  }, [currentFilePath, initialPageNumber])

  // Déplacement direct si initialPageNumber change
  useEffect(() => {
    if (initialPageNumber && initialPageNumber >= 1 && numPages > 0) {
      const clamped = Math.min(Math.max(initialPageNumber, 1), numPages)
      const pageEl = containerRef.current?.querySelector(`[data-page-number="${clamped}"]`)
      if (pageEl) {
        pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      const timer = window.setTimeout(() => {
        setCurrentPage(clamped)
      }, 0)
      return (): void => {
        window.clearTimeout(timer)
      }
    }
    return undefined
  }, [initialPageNumber, numPages])

  // ── GESTION PINCH-TO-ZOOM (Touchpad / Trackpad Ctrl+Wheel) ─────────────
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Ctrl+molette prise sur la fenêtre, en capture, d'après la position de la souris : rien de ce qui
    // est posé entre la souris et les pages (panneau, calque, autre écouteur) ne peut l'intercepter
    const handleWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey) return
      const root = viewerRootRef.current
      if (!root || root.offsetParent === null) return
      const box = container.getBoundingClientRect()
      const inside =
        e.clientX >= box.left &&
        e.clientX <= box.right &&
        e.clientY >= box.top &&
        e.clientY <= box.bottom
      if (!inside) return
      e.preventDefault()
      // Seul le PDF zoome : sans ça, le zoom des notes de l'app changeait aussi (double zoom)
      e.stopPropagation()
      activePdfViewerId = viewerId
      // Un cran de molette (deltaY ≈ 100) ne fait que ±12 % ; le pincement (petits deltas) reste continu
      const delta = Math.max(-36, Math.min(36, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY))
      const factor = Math.exp(-delta * 0.0035)
      const prev = scaleRef.current
      const next = parseFloat(Math.min(Math.max(prev * factor, 0.25), 4.5).toFixed(2))
      if (next === prev) return
      // Zoom centré sur la souris : appliqué après le rendu à la nouvelle échelle
      zoomAnchorRef.current = {
        left: container.scrollLeft,
        top: container.scrollTop,
        mx: e.clientX - box.left,
        my: e.clientY - box.top,
        ratio: next / prev
      }
      scaleRef.current = next
      setScale(next)
    }

    const handleTouchStart = (e: TouchEvent): void => {
      if (e.touches.length === 2) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        )
        touchStartDistRef.current = dist
        initialTouchScaleRef.current = scale
      }
    }

    const handleTouchMove = (e: TouchEvent): void => {
      if (e.touches.length === 2 && touchStartDistRef.current) {
        e.preventDefault()
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        )
        const factor = dist / touchStartDistRef.current
        const next = Math.min(Math.max(initialTouchScaleRef.current * factor, 0.25), 4.5)
        setScale(parseFloat(next.toFixed(2)))
      }
    }

    const handleTouchEnd = (): void => {
      touchStartDistRef.current = null
    }

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true })
    container.addEventListener('touchstart', handleTouchStart, { passive: false })
    container.addEventListener('touchmove', handleTouchMove, { passive: false })
    container.addEventListener('touchend', handleTouchEnd)

    return (): void => {
      window.removeEventListener('wheel', handleWheel, { capture: true })
      container.removeEventListener('touchstart', handleTouchStart)
      container.removeEventListener('touchmove', handleTouchMove)
      container.removeEventListener('touchend', handleTouchEnd)
    }
  }, [scale, viewerId])

  // Ajuster le zoom à la largeur du conteneur
  const handleFitWidth = useCallback((): void => {
    if (!pdfDoc || !containerRef.current) return
    pdfDoc.getPage(currentPage).then((page) => {
      if (!containerRef.current) return
      const vp = page.getViewport({ scale: 1, rotation })
      const containerWidth = containerRef.current.clientWidth - 80
      if (containerWidth > 0 && vp.width > 0) {
        setScale(parseFloat((containerWidth / vp.width).toFixed(2)))
      }
    })
  }, [pdfDoc, currentPage, rotation])

  // Zoomer vers une page spécifique
  const scrollToPage = (pageNum: number): void => {
    const clamped = Math.min(Math.max(pageNum, 1), numPages)
    setCurrentPage(clamped)
    const pageEl = containerRef.current?.querySelector(`[data-page-number="${clamped}"]`)
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  // Ouvrir dans le lecteur système
  const handleOpenExternal = (): void => {
    if (window.api?.openInBrowser) {
      window.api
        .openInBrowser(currentFilePath)
        .catch((err) => notifyApiError('Ouverture externe', err))
    }
  }

  const handleShowInFolder = (): void => {
    if (window.api?.showItemInFolder) {
      window.api
        .showItemInFolder(currentFilePath)
        .catch((err) => notifyApiError("Affichage dans l'Explorateur", err))
    }
  }

  const handleRotate = (): void => {
    setRotation((prev) => (prev + 90) % 360)
  }

  // ── GESTION DES ANNOTATIONS & SÉLECTION DE TEXTE ─────────────────────

  const handleMouseUp = useCallback((): void => {
    setTimeout((): void => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) return
      const text = sel.toString().trim()
      if (!text || text.length === 0) return

      try {
        const range = sel.getRangeAt(0)
        const clientRects = Array.from(range.getClientRects()).filter(
          (r) => r.width > 2 && r.height > 2
        )
        if (clientRects.length === 0) return

        const anchor = sel.anchorNode
        const el = (
          anchor?.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor?.parentElement
        )?.closest('[data-page-number]') as HTMLElement | null
        if (!el) return

        const pageNum = parseInt(el.getAttribute('data-page-number') || '1', 10)
        const pageRect = el.getBoundingClientRect()

        const normRects: HighlightRect[] = clientRects.map((r) => ({
          x: Math.max(0, Math.min(1, (r.left - pageRect.left) / pageRect.width)),
          y: Math.max(0, Math.min(1, (r.top - pageRect.top) / pageRect.height)),
          width: Math.min(1, r.width / pageRect.width),
          height: Math.min(1, r.height / pageRect.height)
        }))

        const bounding = range.getBoundingClientRect()
        setActiveHighlight(null)
        setSelectionPopover({
          text,
          pageNumber: pageNum,
          rects: normRects,
          x: Math.min(
            window.innerWidth - 340,
            Math.max(16, bounding.left + bounding.width / 2 - 130)
          ),
          y: Math.max(16, bounding.top - 52)
        })
      } catch (err) {
        console.warn('Erreur détection sélection PDF:', err)
      }
    }, 20)
  }, [])

  // Création d'un surlignage
  const handleCreateHighlight = (color: HighlightColor): void => {
    if (!selectionPopover) return
    const newAnn: PdfAnnotation = {
      id: createAnnotationId(),
      pageNumber: selectionPopover.pageNumber,
      text: selectionPopover.text,
      color,
      rects: selectionPopover.rects,
      createdAt: new Date().toISOString()
    }
    const next = upsertAnnotation(annotations, newAnn)
    persistAnnotations(next)
    window.getSelection()?.removeAllRanges()
    setSelectionPopover(null)
    onShowToast?.(`Passage surligné en ${HIGHLIGHT_COLORS[color].name} !`)
  }

  // Clic sur un surlignage existant
  const handleHighlightClick = useCallback((ann: PdfAnnotation, rect: HighlightAnchor): void => {
    setSelectionPopover(null)
    setActiveHighlight({
      ann,
      x: Math.min(window.innerWidth - 300, Math.max(16, rect.left + rect.width / 2 - 120)),
      y: Math.max(16, rect.top - 48)
    })
  }, [])

  const handleChangeHighlightColor = (id: string, color: HighlightColor): void => {
    const target = annotations.find((a) => a.id === id)
    if (target) {
      const updated = { ...target, color }
      const next = upsertAnnotation(annotations, updated)
      persistAnnotations(next)
      setActiveHighlight({
        ann: updated,
        x: activeHighlight?.x || 100,
        y: activeHighlight?.y || 100
      })
      onShowToast?.(`Couleur modifiée en ${HIGHLIGHT_COLORS[color].name}`)
    }
  }

  const handleDeleteHighlight = (id: string): void => {
    const next = removeAnnotation(annotations, id)
    persistAnnotations(next)
    setActiveHighlight(null)
    onShowToast?.('Surlignage supprimé')
  }

  // Copier la citation avec lien de retour
  const handleCopyQuote = (quoteText: string, pageNum: number): void => {
    const isHtml = lastActiveNote ? lastActiveNote.endsWith('.html') : false
    const quoteBlock = formatPdfQuoteBlock({
      quoteText,
      pdfRelativePath: currentFilePath,
      targetNotePath: lastActiveNote || 'note.md',
      pageNumber: pageNum,
      isHtml
    })
    navigator.clipboard
      .writeText(quoteBlock)
      .then(() => {
        onShowToast?.('Citation copiée dans le presse-papier !')
      })
      .catch(() => {
        navigator.clipboard.writeText(quoteText)
        onShowToast?.('Texte copié !')
      })
    setSelectionPopover(null)
    setActiveHighlight(null)
  }

  // Ouvrir la modale d'envoi vers une note
  const handleOpenSendToNote = (): void => {
    if (!selectionPopover) return
    setSendToNoteTarget({
      text: selectionPopover.text,
      pageNumber: selectionPopover.pageNumber,
      rects: selectionPopover.rects
    })
    setSelectedDestNote(lastActiveNote || '')
    setDestMode(lastActiveNote ? 'open' : 'other')
    setIsCreatingNewNote(false)
    setSelectionPopover(null)
  }

  const chooseDestMode = (mode: 'open' | 'other' | 'new'): void => {
    setDestMode(mode)
    setIsCreatingNewNote(mode === 'new')
    if (mode === 'other' && selectedDestNote === lastActiveNote) setSelectedDestNote('')
  }

  // Bouton « Insérer » et Entrée : selon la destination choisie
  const submitSendToNote = (): Promise<void> => {
    if (destMode === 'open' && lastActiveNote) return handleExecuteSend(lastActiveNote)
    if (destMode === 'other') {
      if (!selectedDestNote) {
        onShowToast?.('Choisissez la note de destination.')
        return Promise.resolve()
      }
      return handleExecuteSend(selectedDestNote)
    }
    return handleExecuteSend()
  }

  // Exécuter l'insertion de l'extrait dans la note
  const handleExecuteSend = async (targetOverride?: string): Promise<void> => {
    if (!sendToNoteTarget) return
    const destNote = isCreatingNewNote
      ? newNoteName.trim()
      : targetOverride || selectedDestNote || lastActiveNote

    if (!destNote) {
      onShowToast?.('Veuillez sélectionner ou nommer une note de destination.')
      return
    }

    const isHtml =
      destNote.toLowerCase().endsWith('.html') || destNote.toLowerCase().endsWith('.htm')
    const quoteBlock = formatPdfQuoteBlock({
      quoteText: sendToNoteTarget.text,
      pdfRelativePath: currentFilePath,
      targetNotePath: destNote,
      pageNumber: sendToNoteTarget.pageNumber,
      isHtml,
      comment: quoteComment.trim() || undefined
    })

    try {
      if (isCreatingNewNote) {
        if (window.api?.createNoteWithContent) {
          await window.api.createNoteWithContent(destNote, quoteBlock)
        }
      } else if (onInsertIntoNote && onInsertIntoNote(destNote, quoteBlock, isHtml)) {
        // Note ouverte : insérée par l'éditeur (enregistrée par lui)
      } else {
        // Lecture obligatoire : écrire sans elle remplacerait toute la note par la seule citation
        const existingContent = await window.api.readNote(destNote)

        const updated = insertQuoteIntoNoteContent(existingContent, quoteBlock, isHtml)
        if (window.api?.writeNote) {
          ensureSuccess(await window.api.writeNote(destNote, updated))
        }
      }

      // Créer également le surlignage sur le PDF s'il n'existe pas encore
      if (sendToNoteTarget.rects && sendToNoteTarget.rects.length > 0) {
        const newAnn: PdfAnnotation = {
          id: createAnnotationId(),
          pageNumber: sendToNoteTarget.pageNumber,
          text: sendToNoteTarget.text,
          color: 'yellow',
          rects: sendToNoteTarget.rects,
          createdAt: new Date().toISOString(),
          comment: quoteComment.trim() || undefined
        }
        const updatedList = upsertAnnotation(annotations, newAnn)
        persistAnnotations(updatedList)
      }

      onShowToast?.(`Extrait inséré dans « ${destNote.split('/').pop()} »`)
      window.getSelection()?.removeAllRanges()
      setSendToNoteTarget(null)
      setQuoteComment('')
      setIsCreatingNewNote(false)
      setNewNoteName('')
    } catch (err: unknown) {
      console.error('Erreur insertion citation:', err)
      onShowToast?.(`Erreur lors de l’insertion de l’extrait : ${describeApiError(err)}`)
    }
  }

  // Suppr / Retour arrière : supprimer le surlignage dont le menu est ouvert ; Échap : fermer le menu
  useEffect(() => {
    if (!activeHighlight) return
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.nodeName)) return
      // Clic ailleurs depuis (note de gauche, code) : la touche est pour là-bas
      if (activePdfViewerId !== viewerId) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        handleDeleteHighlight(activeHighlight.ann.id)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setActiveHighlight(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  // ── RECHERCHE (Ctrl+F) ─────────────────────────────────────────────
  // Texte des pages lu par pdf.js (toutes les pages, pas seulement celles affichées) pour compter les
  // occurrences ; repères posés par l'API CSS Custom Highlight sur les couches de texte affichées,
  // sans toucher au document.
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [rawFindHits, setFindHits] = useState<PdfSearchHit[]>([])
  const [findIndex, setFindIndex] = useState(-1)
  const [findBusy, setFindBusy] = useState(false)
  const findInputRef = useRef<HTMLInputElement>(null)
  const pageTextsRef = useRef<Map<number, string>>(new Map())
  const textLayersRef = useRef<Map<number, HTMLElement>>(new Map())
  const revealPendingRef = useRef(false)
  const currentPageRef = useRef(currentPage)
  useEffect(() => {
    currentPageRef.current = currentPage
  }, [currentPage])
  const highlightName = 'nf-pdf-find-' + viewerId.replace(/[^a-zA-Z0-9_-]/g, '')

  // Nouveau document : textes et couches oubliés
  useEffect(() => {
    pageTextsRef.current = new Map()
    textLayersRef.current = new Map()
  }, [pdfDoc])

  // Couleurs des repères (une feuille par lecteur : les noms de surlignage sont globaux)
  useEffect(() => {
    const style = document.createElement('style')
    style.textContent =
      `::highlight(${highlightName}){background-color:rgba(250,204,21,0.45);}` +
      `::highlight(${highlightName}-cur){background-color:rgba(249,115,22,0.75);}`
    document.head.appendChild(style)
    return () => {
      style.remove()
      const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      reg?.delete(highlightName)
      reg?.delete(highlightName + '-cur')
    }
  }, [highlightName])

  // Occurrences dans tout le document (après une courte pause de frappe)
  // Recherche fermée ou vide : aucune occurrence (sans remettre l'état à zéro dans un effet)
  const findActive = findOpen && !!pdfDoc && !!findQuery.trim()
  const findHits = findActive ? rawFindHits : NO_FIND_HITS
  useEffect(() => {
    if (!findOpen || !pdfDoc || !findQuery.trim()) return
    let cancelled = false
    const timer = setTimeout(async () => {
      setFindBusy(true)
      const texts: Array<string | undefined> = []
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        let text = pageTextsRef.current.get(p)
        if (text === undefined) {
          try {
            const page = await pdfDoc.getPage(p)
            const content = await page.getTextContent()
            text = pageTextFromItems(content.items as Array<{ str?: string; hasEOL?: boolean }>)
          } catch (err) {
            console.error('[PdfFind]', err)
            text = ''
          }
          if (cancelled) return
          pageTextsRef.current.set(p, text)
        }
        texts.push(text)
      }
      if (cancelled) return
      const hits = buildPdfHits(texts, findQuery)
      setFindHits(hits)
      revealPendingRef.current = true
      setFindIndex(firstHitFromPage(hits, currentPageRef.current))
      setFindBusy(false)
    }, 160)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [findOpen, findQuery, pdfDoc])

  // Plages d'une couche de texte : les <br> de fin de ligne comptent pour une espace (comme le texte lu)
  const rangesInLayer = (layer: HTMLElement): Range[] => {
    const pieces: Array<{ node: Text | null; len: number }> = []
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    let text = ''
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) {
        const t = (n as Text).data
        pieces.push({ node: n as Text, len: t.length })
        text += t
      } else if ((n as Element).nodeName === 'BR') {
        pieces.push({ node: null, len: 1 })
        text += ' '
      }
    }
    const lengths = pieces.map((p) => p.len)
    const ranges: Range[] = []
    for (const m of findTextMatches(text, findQuery)) {
      const a = pieceAt(lengths, m.start)
      const b = pieceAt(lengths, m.end, true)
      if (!a || !b) continue
      // Une limite sur un <br> se reporte sur le texte voisin
      let ai = a.piece
      let ao = a.offset
      while (ai < pieces.length && !pieces[ai].node) {
        ai++
        ao = 0
      }
      let bi = b.piece
      let bo = b.offset
      while (bi >= 0 && !pieces[bi].node) {
        bi--
        bo = bi >= 0 ? pieces[bi].len : 0
      }
      if (ai >= pieces.length || bi < 0 || ai > bi) {
        ranges.push(document.createRange()) // garde le rang des occurrences (plage vide, invisible)
        continue
      }
      const r = document.createRange()
      r.setStart(pieces[ai].node as Text, ao)
      r.setEnd(pieces[bi].node as Text, bo)
      ranges.push(r)
    }
    return ranges
  }

  const paintFind = useCallback((): void => {
    const HighlightCtor = (window as unknown as { Highlight?: new (...r: Range[]) => unknown })
      .Highlight
    const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
    if (!HighlightCtor || !reg) return
    if (!findOpen || !findQuery.trim() || findHits.length === 0) {
      reg.delete(highlightName)
      reg.delete(highlightName + '-cur')
      return
    }
    const current = findIndex >= 0 ? findHits[findIndex] : null
    const all: Range[] = []
    let currentRange: Range | null = null
    textLayersRef.current.forEach((layer, page) => {
      if (!layer.isConnected) return
      const ranges = rangesInLayer(layer)
      all.push(...ranges)
      if (current && current.page === page) currentRange = ranges[current.index] || null
    })
    reg.set(highlightName, new HighlightCtor(...all))
    reg.set(highlightName + '-cur', new HighlightCtor(...(currentRange ? [currentRange] : [])))

    if (!revealPendingRef.current || !current) return
    const container = containerRef.current
    if (!container) return
    const rect = (currentRange as Range | null)?.getBoundingClientRect()
    if (rect && (rect.width > 0 || rect.height > 0)) {
      // Occurrence centrée dans le lecteur
      revealPendingRef.current = false
      const box = container.getBoundingClientRect()
      container.scrollTop += rect.top - box.top - container.clientHeight / 2 + rect.height / 2
      const dx = rect.left - box.left
      if (dx < 0 || dx > container.clientWidth - 40) {
        container.scrollLeft += dx - container.clientWidth / 2
      }
    } else {
      // Page pas encore dessinée : on y va, le repère suivra quand sa couche de texte sera prête
      const pageEl = container.querySelector(`[data-page-number="${current.page}"]`)
      pageEl?.scrollIntoView({ block: 'start' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rangesInLayer ne dépend que de findQuery
  }, [findOpen, findQuery, findHits, findIndex, highlightName])
  const paintFindRef = useRef(paintFind)
  useEffect(() => {
    paintFindRef.current = paintFind
    paintFind()
  }, [paintFind])

  const handleTextLayerReady = useCallback((page: number, layer: HTMLElement): void => {
    textLayersRef.current.set(page, layer)
    paintFindRef.current()
  }, [])

  const stepFind = (delta: number): void => {
    if (findHits.length === 0) return
    revealPendingRef.current = true
    setFindIndex((i) => stepHit(i, findHits.length, delta))
  }

  const openFind = useCallback((): void => {
    setFindOpen(true)
    // Texte sélectionné dans le PDF : cherché directement
    const sel = window.getSelection()?.toString().trim()
    if (sel && sel.length <= 80 && !sel.includes('\n')) setFindQuery(sel)
    requestAnimationFrame(() => {
      findInputRef.current?.focus()
      findInputRef.current?.select()
    })
  }, [])

  const closeFind = (): void => {
    setFindOpen(false)
    containerRef.current?.focus({ preventScroll: true })
  }

  // Ctrl+F : recherche de ce lecteur s'il est visé (dernier cliqué, sinon le principal) et affiché
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
      const root = viewerRootRef.current
      if (!root || root.offsetParent === null) return
      if (!isTargetViewer(viewerId, isSideBySide)) return
      e.preventDefault()
      // Avant les autres Ctrl+F de l'app (aperçu, Monaco)
      e.stopPropagation()
      openFind()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [viewerId, isSideBySide, openFind])

  // Fermer les popovers au clic en dehors
  const handlePointerDownContainer = (e: React.PointerEvent): void => {
    const target = e.target as HTMLElement
    if (!target.closest('.pdf-popover') && !target.closest('.pdf-modal')) {
      if (selectionPopover) setSelectionPopover(null)
      if (activeHighlight) setActiveHighlight(null)
    }
  }

  // Branding dynamique IA
  const aiData = {
    agent: { name: 'Agent IA', color: '#10b981', icon: <SparklesIcon size={14} /> },
    claude: { name: 'Claude', color: '#D97757', icon: <ClaudeIcon size={14} /> },
    chatgpt: {
      name: 'ChatGPT',
      color: '#ffffff',
      icon: <ChatGPTIcon size={14} />
    },
    gemini: {
      name: 'Gemini',
      color: '#4285f4',
      icon: <GeminiIcon size={14} />
    }
  }[activeAI] || {
    name: 'Agent IA',
    color: '#10b981',
    icon: <SparklesIcon size={14} color="#10b981" />
  }

  return (
    <div
      ref={viewerRootRef}
      data-pdf-viewer="true"
      onPointerEnter={(): void => {
        hoveredPdfViewerId = viewerId
      }}
      onPointerLeave={(): void => {
        if (hoveredPdfViewerId === viewerId) hoveredPdfViewerId = ''
      }}
      onPointerDown={(e) => {
        activePdfViewerId = viewerId
        handlePointerDownContainer(e)
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--editor-bg)',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* ── BARRE D'OUTILS DU LECTEUR PDF : nom, pages, zoom, actions ── */}
      <div className="eh-bar pv-bar">
        <div className="pv-title">
          <PdfIcon size={15} />
          <span className="eh-file" title={fileName}>
            {fileName}
          </span>
          <span className="pv-meta">
            {[
              fileSize ? formatBytes(fileSize) : null,
              numPages > 0 ? `${numPages} page${numPages > 1 ? 's' : ''}` : null,
              annotations.length > 0
                ? `${annotations.length} surlignage${annotations.length > 1 ? 's' : ''}`
                : null,
              modifiedAt ? `modifié ${modifiedAt}` : null
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
        </div>

        <div className="eh-actions">
          {numPages > 0 && (
            <div className="pv-pages">
              <button
                className="eh-icon"
                onClick={(): void => scrollToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                title="Page précédente"
                aria-label="Page précédente"
              >
                <ArrowLeftIcon size={14} />
              </button>
              <span className="pv-count">
                {currentPage} / {numPages}
              </span>
              <button
                className="eh-icon"
                onClick={(): void => scrollToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                title="Page suivante"
                aria-label="Page suivante"
              >
                <ArrowRightIcon size={14} />
              </button>
            </div>
          )}
          <button
            className="eh-icon"
            aria-pressed={findOpen}
            onClick={(): void => (findOpen ? closeFind() : openFind())}
            title="Rechercher dans le PDF (Ctrl+F)"
            aria-label="Rechercher dans le PDF"
          >
            <SearchIcon size={14} />
          </button>
          <span className="pv-sep" aria-hidden="true" />
          <button
            className="eh-icon"
            onClick={(): void =>
              setScale((prev) => Math.max(parseFloat((prev - 0.15).toFixed(2)), 0.25))
            }
            title="Zoom arrière (ou pincez vers l’intérieur)"
            aria-label="Zoom arrière"
          >
            <ZoomOutIcon size={14} />
          </button>
          <button
            className="eh-btn pv-zoom"
            onClick={handleFitWidth}
            title="Ajuster à la largeur"
          >
            {Math.round(scale * 100)} %
          </button>
          <button
            className="eh-icon"
            onClick={(): void =>
              setScale((prev) => Math.min(parseFloat((prev + 0.15).toFixed(2)), 4.5))
            }
            title="Zoom avant (ou pincez vers l’extérieur)"
            aria-label="Zoom avant"
          >
            <ZoomInIcon size={14} />
          </button>
          <button
            className="eh-icon"
            onClick={handleRotate}
            title="Pivoter de 90°"
            aria-label="Pivoter de 90°"
          >
            <RotateCwIcon size={14} />
          </button>
          <button
            className="eh-icon"
            aria-pressed={darkMode}
            onClick={(): void => setDarkMode((prev) => !prev)}
            title={
              darkMode
                ? 'Désactiver le mode sombre du PDF'
                : 'Mode sombre du PDF (couleurs inversées)'
            }
            aria-label="Mode sombre du PDF"
          >
            <MoonIcon size={14} />
          </button>
          <span className="pv-sep" aria-hidden="true" />
          <button
            className="eh-btn"
            onClick={handleOpenExternal}
            title="Ouvrir dans l’application système (Adobe, Edge…)"
          >
            <ExternalLinkIcon size={14} />
            Ouvrir
          </button>
          <button
            className="eh-icon"
            onClick={handleShowInFolder}
            title="Afficher dans l’explorateur Windows"
            aria-label="Afficher dans l’explorateur"
          >
            <FolderIcon size={14} />
          </button>
          {onDelete && (
            <button
              className="eh-icon pv-danger"
              onClick={onDelete}
              title="Mettre ce PDF à la corbeille"
              aria-label="Mettre ce PDF à la corbeille"
            >
              <TrashIcon size={14} />
            </button>
          )}
          {onToggleAIWorkspace && (
            <button
              className="eh-btn eh-assistant"
              aria-pressed={!!showAIWorkspace}
              onClick={onToggleAIWorkspace}
              title={`Afficher ou masquer ${aiData.name}`}
            >
              {aiData.icon}
              Assistant
            </button>
          )}
        </div>
      </div>

      {/* Bannière d'alerte pour les PDF scannés sans couche de texte */}
      {isScannedPdf && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '6px 14px',
            backgroundColor: 'rgba(234, 179, 8, 0.1)',
            borderBottom: '1px solid rgba(234, 179, 8, 0.25)',
            color: '#facc15',
            fontSize: 'var(--fs-sm)',
            flexShrink: 0
          }}
        >
          <span>
            ℹ️ Document scanné : aucune couche de texte sélectionnable n&apos;a été trouvée dans ce
            PDF.
          </span>
        </div>
      )}

      {/* ── RECHERCHE : barre posée sur le haut des pages ── */}
      {findOpen && (
        <div style={{ position: 'relative', height: 0, zIndex: 30 }}>
          <div className="pv-find" role="search">
            <SearchIcon size={13} />
            <input
              ref={findInputRef}
              value={findQuery}
              onChange={(e): void => setFindQuery(e.target.value)}
              onKeyDown={(e): void => {
                if (e.key === 'Enter' || e.key === 'F3') {
                  e.preventDefault()
                  stepFind(e.shiftKey ? -1 : 1)
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  e.stopPropagation()
                  closeFind()
                }
              }}
              placeholder="Rechercher dans le PDF"
              aria-label="Rechercher dans le PDF"
              spellCheck={false}
            />
            <span className="pv-find-count" aria-live="polite">
              {!findQuery.trim()
                ? ''
                : findBusy
                  ? '…'
                  : findHits.length === 0
                    ? 'Aucun'
                    : `${findIndex + 1} / ${findHits.length}`}
            </span>
            <button
              type="button"
              className="eh-icon"
              onClick={(): void => stepFind(-1)}
              disabled={findHits.length === 0}
              title="Précédent (Maj+Entrée)"
              aria-label="Occurrence précédente"
            >
              <ArrowLeftIcon size={13} />
            </button>
            <button
              type="button"
              className="eh-icon"
              onClick={(): void => stepFind(1)}
              disabled={findHits.length === 0}
              title="Suivant (Entrée)"
              aria-label="Occurrence suivante"
            >
              <ArrowRightIcon size={13} />
            </button>
            <button
              type="button"
              className="eh-icon"
              onClick={closeFind}
              title="Fermer (Échap)"
              aria-label="Fermer la recherche"
            >
              <XIcon size={13} />
            </button>
          </div>
        </div>
      )}

      {/* ── ZONE DE CONTENU / PAGES PDF SCROLLABLE AVEC PINCH-TO-ZOOM ── */}
      <div
        ref={containerRef}
        onScroll={handleContainerScroll}
        onMouseUp={handleMouseUp}
        style={{
          flex: 1,
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'auto',
          backgroundColor: 'var(--surface-panel)',
          pointerEvents: isResizing ? 'none' : 'auto',
          touchAction: 'none'
        }}
      >
        {/* Indicateur de chargement */}
        {loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'var(--surface-panel)',
              color: 'var(--text-secondary)',
              gap: '12px',
              zIndex: 10
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                border: '3px solid var(--border-strong)',
                borderTopColor: 'var(--danger-strong)',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite'
              }}
            />
            <span style={{ fontSize: 'var(--fs-md)' }}>Chargement du document PDF...</span>
          </div>
        )}

        {/* Message d'erreur */}
        {loadError && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'var(--surface-panel)',
              color: 'var(--text-secondary)',
              gap: '12px',
              padding: '20px',
              textAlign: 'center',
              zIndex: 10
            }}
          >
            <PdfIcon size={36} />
            <span
              style={{ fontSize: 'var(--fs-lg)', fontWeight: 600, color: 'var(--text-primary)' }}
            >
              Impossible de charger le document PDF
            </span>
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              {loadError}
            </span>
            <button
              onClick={handleOpenExternal}
              style={{
                marginTop: '10px',
                padding: '8px 16px',
                backgroundColor: 'var(--danger-solid)',
                color: 'var(--text-strong)',
                border: 'none',
                borderRadius: '6px',
                fontSize: 'var(--fs-md)',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Ouvrir avec le lecteur système
            </button>
          </div>
        )}

        {/* ── RENDU DE TOUTES LES PAGES AVEC LAZY LOADING & PINCH ZOOM ── */}
        {pdfDoc && numPages > 0 && (
          <div
            style={{
              padding: '24px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              minWidth: 'fit-content'
            }}
          >
            {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
              <PdfPageCanvas
                key={`${pageNum}-${rotation}`}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                scale={scale}
                rotation={rotation}
                darkMode={darkMode}
                annotations={annotations}
                onHighlightClick={handleHighlightClick}
                onTextLayerReady={handleTextLayerReady}
                onVisible={(page): void => {
                  setCurrentPage(page)
                  try {
                    localStorage.setItem('pdf_page_' + currentFilePath, String(page))
                  } catch {
                    /* ignore */
                  }
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── POPOVER FLOTTANT DE SÉLECTION DE TEXTE ── */}
      {selectionPopover && (
        <div
          className="pdf-popover"
          style={{
            position: 'fixed',
            left: `${selectionPopover.x}px`,
            top: `${selectionPopover.y}px`,
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.75), 0 2px 6px rgba(0, 0, 0, 0.4)',
            backdropFilter: 'blur(10px)',
            borderRadius: '8px',
            padding: '6px 10px'
          }}
        >
          {/* Pastilles de couleur pour surligner */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {(['yellow', 'green', 'pink', 'cyan', 'purple'] as HighlightColor[]).map((col) => (
              <button
                key={col}
                onClick={(): void => handleCreateHighlight(col)}
                title={`Surligner en ${HIGHLIGHT_COLORS[col].name}`}
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: HIGHLIGHT_COLORS[col].dot,
                  border: '2px solid rgba(255, 255, 255, 0.2)',
                  cursor: 'pointer',
                  padding: 0,
                  transition: 'transform 0.15s ease'
                }}
                onMouseEnter={(e): void => {
                  e.currentTarget.style.transform = 'scale(1.25)'
                }}
                onMouseLeave={(e): void => {
                  e.currentTarget.style.transform = 'scale(1)'
                }}
              />
            ))}
          </div>

          <div
            style={{ width: '1px', height: '18px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
          />

          {/* Bouton Envoyer vers la note */}
          <button
            onClick={handleOpenSendToNote}
            title="Insérer cette citation dans une note active ou choisie"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              backgroundColor: 'color-mix(in srgb, var(--accent-color) 12%, transparent)',
              border: '1px solid color-mix(in srgb, var(--accent-color) 35%, transparent)',
              color: 'var(--accent-color)',
              borderRadius: '5px',
              padding: '3px 8px',
              fontSize: 'var(--fs-sm)',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            onMouseEnter={(e): void => {
              e.currentTarget.style.backgroundColor =
                'color-mix(in srgb, var(--accent-color) 22%, transparent)'
            }}
            onMouseLeave={(e): void => {
              e.currentTarget.style.backgroundColor =
                'color-mix(in srgb, var(--accent-color) 12%, transparent)'
            }}
          >
            <PinIcon size={13} />
            <span>Envoyer vers la note</span>
          </button>

          {/* Bouton Copier la citation */}
          <button
            onClick={(): void =>
              handleCopyQuote(selectionPopover.text, selectionPopover.pageNumber)
            }
            title="Copier la citation formatée avec le lien retour vers cette page"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'transparent',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-secondary)',
              borderRadius: '5px',
              padding: '3px 7px',
              fontSize: 'var(--fs-sm)',
              cursor: 'pointer'
            }}
            onMouseEnter={(e): void => {
              e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)'
              e.currentTarget.style.color = 'var(--text-strong)'
            }}
            onMouseLeave={(e): void => {
              e.currentTarget.style.backgroundColor = 'transparent'
              e.currentTarget.style.color = 'var(--text-secondary)'
            }}
          >
            <span>Copier</span>
          </button>
        </div>
      )}

      {/* ── POPOVER D'ACTION SUR SURLIGNAGE EXISTANT ── */}
      {activeHighlight && (
        <div
          className="pdf-popover"
          style={{
            position: 'fixed',
            left: `${activeHighlight.x}px`,
            top: `${activeHighlight.y}px`,
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'var(--surface-raised)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(10px)',
            borderRadius: '8px',
            padding: '6px 10px'
          }}
        >
          {/* Changer de couleur */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {(['yellow', 'green', 'pink', 'cyan', 'purple'] as HighlightColor[]).map((col) => (
              <button
                key={col}
                onClick={(): void => handleChangeHighlightColor(activeHighlight.ann.id, col)}
                title={`Changer pour ${HIGHLIGHT_COLORS[col].name}`}
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  backgroundColor: HIGHLIGHT_COLORS[col].dot,
                  border:
                    activeHighlight.ann.color === col
                      ? '2px solid var(--text-strong)'
                      : '2px solid transparent',
                  cursor: 'pointer',
                  padding: 0
                }}
              />
            ))}
          </div>

          <div
            style={{ width: '1px', height: '16px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
          />

          {/* Envoyer vers la note */}
          <button
            onClick={(): void => {
              setSendToNoteTarget({
                text: activeHighlight.ann.text,
                pageNumber: activeHighlight.ann.pageNumber,
                rects: activeHighlight.ann.rects
              })
              setSelectedDestNote(lastActiveNote || '')
              setActiveHighlight(null)
            }}
            title="Envoyer cet extrait vers une note"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'transparent',
              border: 'none',
              color: 'var(--accent-color)',
              fontSize: 'var(--fs-xs)',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '2px 6px'
            }}
          >
            <PinIcon size={13} />
            <span>Note</span>
          </button>

          {/* Copier */}
          <button
            onClick={(): void =>
              handleCopyQuote(activeHighlight.ann.text, activeHighlight.ann.pageNumber)
            }
            title="Copier la citation"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: 'var(--fs-xs)',
              cursor: 'pointer',
              padding: '2px 6px'
            }}
          >
            <span>Copier</span>
          </button>

          {/* Supprimer le surlignage */}
          <button
            onClick={(): void => handleDeleteHighlight(activeHighlight.ann.id)}
            title="Supprimer ce surlignage"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '22px',
              height: '22px',
              backgroundColor: 'color-mix(in srgb, var(--danger-strong) 15%, transparent)',
              border: '1px solid color-mix(in srgb, var(--danger-strong) 30%, transparent)',
              borderRadius: '4px',
              color: 'var(--danger-color)',
              cursor: 'pointer',
              padding: 0
            }}
          >
            <TrashIcon size={12} />
          </button>
        </div>
      )}

      {/* ── MODALE "ENVOYER VERS LA NOTE" ── */}
      {sendToNoteTarget && (
        <Modal
          labelledBy="nf-sq-title"
          onClose={() => setSendToNoteTarget(null)}
          closeOnBackdrop={false}
          overlayStyle={{ zIndex: 9999999 }}
          panelStyle={{ width: '480px', maxWidth: '92vw' }}
          onKeyDown={(e) => {
            // Entrée valide (sauf dans la liste déroulante, où elle choisit)
            const inSelect = (e.target as HTMLElement).nodeName === 'SELECT'
            if (e.key === 'Enter' && !e.shiftKey && !inSelect) {
              e.preventDefault()
              void submitSendToNote()
            }
          }}
        >
          <style>{SEND_TO_NOTE_CSS}</style>
          <div className="nf-sq">
            <div className="nf-sq-head">
              <div>
                <h3 id="nf-sq-title">Envoyer l’extrait vers une note</h3>
                <p>
                  {currentFilePath.split('/').pop()} · page {sendToNoteTarget.pageNumber}
                </p>
              </div>
              <button
                type="button"
                className="nf-sq-x"
                onClick={(): void => setSendToNoteTarget(null)}
                aria-label="Fermer"
              >
                <XIcon size={14} />
              </button>
            </div>

            <blockquote className="nf-sq-quote">{sendToNoteTarget.text}</blockquote>

            <div className="nf-sq-field" role="radiogroup" aria-label="Note de destination">
              <span className="nf-sq-label">Destination</span>
              {lastActiveNote && (
                <label className={'nf-sq-choice' + (destMode === 'open' ? ' on' : '')}>
                  <input
                    type="radio"
                    name="nf-sq-dest"
                    checked={destMode === 'open'}
                    onChange={() => chooseDestMode('open')}
                  />
                  <span className="nf-sq-choice-main">
                    <span>Note ouverte</span>
                    <small>{lastActiveNote.split('/').pop()}</small>
                  </span>
                </label>
              )}
              <label className={'nf-sq-choice' + (destMode === 'other' ? ' on' : '')}>
                <input
                  type="radio"
                  name="nf-sq-dest"
                  checked={destMode === 'other'}
                  onChange={() => chooseDestMode('other')}
                />
                <span className="nf-sq-choice-main">
                  <span>Autre note</span>
                  {destMode === 'other' && (
                    <select
                      className="nf-sq-input"
                      value={selectedDestNote}
                      onChange={(e): void => setSelectedDestNote(e.target.value)}
                      aria-label="Note existante"
                    >
                      <option value="">Choisir une note…</option>
                      {allNotes
                        ?.filter((n) => !n.toLowerCase().endsWith('.pdf'))
                        .map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                    </select>
                  )}
                </span>
              </label>
              <label className={'nf-sq-choice' + (destMode === 'new' ? ' on' : '')}>
                <input
                  type="radio"
                  name="nf-sq-dest"
                  checked={destMode === 'new'}
                  onChange={() => chooseDestMode('new')}
                />
                <span className="nf-sq-choice-main">
                  <span>Nouvelle note</span>
                  {destMode === 'new' && (
                    <input
                      type="text"
                      className="nf-sq-input"
                      placeholder="Nom (ex. seance-01.html ou resume.md)"
                      value={newNoteName}
                      onChange={(e): void => setNewNoteName(e.target.value)}
                      aria-label="Nom de la nouvelle note"
                    />
                  )}
                </span>
              </label>
            </div>

            <label className="nf-sq-field">
              <span className="nf-sq-label">Remarque (facultatif)</span>
              <input
                type="text"
                className="nf-sq-input"
                placeholder="Ex. formule à retenir, sujet d’examen…"
                value={quoteComment}
                onChange={(e): void => setQuoteComment(e.target.value)}
              />
            </label>

            <div className="nf-sq-foot">
              <span className="nf-sq-hint">
                <kbd>Entrée</kbd> pour insérer
              </span>
              <div className="nf-sq-actions">
                <button
                  type="button"
                  className="nf-sq-ghost"
                  onClick={(): void => setSendToNoteTarget(null)}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  className="nf-sq-primary"
                  onClick={(): void => void submitSendToNote()}
                >
                  Insérer
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
