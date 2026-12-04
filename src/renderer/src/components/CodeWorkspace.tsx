/*! NOTE-APP — © 2026 4URE1 — https://github.com/4ure1 — Licence MIT. */
import { useState, useEffect, useRef, useMemo, useId } from 'react'
import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import themeCss from '@renderer/assets/theme.css?raw'
import defaultSnippetsJson from '@renderer/assets/snippets.default.json'
import { Snippet } from '../types/snippets'
import {
  registerEnhancedCompletions,
  registerInlineCopilot,
  registerVscodeExtensionContributions
} from '../utils/monacoCompletions'
import { highlightAllCodeBlocksInHtml } from '../utils/codeHighlighter'
import { normalizeHtml } from '../utils/normalizeHtml'
import { OutlineHeading } from '../utils/outlineExtractor'
import { parsePdfHref } from '../utils/pdfLink'
import { cleanPreviewDocument } from '../utils/previewClean'
import {
  APP_THEME_EVENT,
  MONACO_THEME,
  monacoThemeData,
  previewThemeMessage
} from '../utils/appTheme'
import { previewRefreshDelay } from '../utils/previewDelay'
import { decidePreviewSync } from '../utils/previewSync'
// MathJax local, en SVG : ce paquet n'a pas besoin de fichiers de polices à part (hors ligne)
import mathJaxSource from 'mathjax/es5/tex-svg-full.js?raw'
import { renderSingleTexToSvg } from '../utils/exportMath'
import { createMathAst } from '../utils/mathAst'
import { MATH_CATALOG, searchMathItems, type MathCatalogItem } from '../utils/mathCatalog'
import { createMathEditor } from '../utils/mathEditor'
import { MathPalette } from './MathPalette'
import { ChartBuilderModal } from './ChartBuilderModal'
import { inferChartSpecFromTableHtml, renderChartFigureHtml, type ChartSpec } from '../utils/statsChart'
import { isCodePointerActive, isUserScrollIntent } from '../utils/scrollIntent'
import { buildSnippetFragment } from '../utils/snippetFields'
import { generateDynamicSnippets } from '../utils/dynamicSnippets'
import { createPreviewEditing } from '../utils/previewEditing'
import { createAutoPairs } from '../utils/autoPairs'
import { createCanvasGeometry } from '../utils/canvasGeometry'
import { installCanvasEditor } from '../utils/canvasEditor'
import { createShapeKit } from '../utils/shapeKit'
import { createInkKit } from '../utils/inkKit'
import { installInkTool } from '../utils/inkTool'
import { createIconPicker } from '../utils/iconPicker'
import { installBlockDrag } from '../utils/blockDrag'
import { createUndoHistory } from '../utils/undoHistory'
import { createPreviewSuggest } from '../utils/previewSuggest'
import { createPreviewFind } from '../utils/previewFind'
import { answerPreviewInlineRequest } from '../utils/previewInlineAnswer'
import { installTableTools } from '../utils/tableTools'
import { installFormatToolbar } from '../utils/formatToolbar'
import { createNoteStyle } from '../utils/noteStyle'
import { createSnapping } from '../utils/snapping'
import { InsertFrame } from './InsertBar'
import { setInsertBarOpen, useInsertBar } from '../utils/insertBar'
import { findInsertSnippet, type InsertItem } from '../utils/insertItems'
import { getSnippetBodyText } from '../utils/snippetEngine'
import { createPreviewInsert } from '../utils/previewInsert'
import { ICON_COLORS, ICON_SIZES, NOTE_ICONS, noteIconSnippets } from '../utils/noteIcons'
import { createCodeColors } from '../utils/codeColors'
import { CODE_LANGUAGES } from '../utils/codeLanguages'
import { sanitizePastedHtml } from '../utils/pasteSanitize'
import { rankSnippets } from '../utils/snippetRanking'
import { enterJumpsToNextListField } from '../utils/listFieldEnter'
import { notesThemeHref, resolveNotesThemeVariable } from '../utils/notesTheme'
import { previewMatchesNote } from '../utils/noteSaveGuard'
import { notifyApiError } from '../utils/apiError'
import {
  frameShowsFile,
  DEFAULT_PREVIEW_SLOT,
  issuePreviewToken,
  PREVIEW_FRAME_ATTR,
  receivePreviewMessage
} from '../utils/previewMessages'
import { readAppMessage } from '../utils/previewProtocol'
import { insertAtDocumentStart, installMemoryStorage } from '../utils/previewStorage'
import { installPreviewSender } from '../utils/previewSender'

loader.config({ monaco })

interface CodeWorkspaceProps {
  /** Raccourcis utilisables depuis l'aperçu (remoteCombos, src/shared/shortcuts.ts). */
  shortcutCombos?: {
    actionId: string
    key: string
    ctrlKey: boolean
    shiftKey: boolean
    altKey: boolean
  }[]
  value: string
  onChange: (val: string) => void
  currentFilePath: string
  editorMode: 'preview' | 'live' | 'edit' // edit = Code only, live = Split, preview = Live preview only
  onChangeEditorMode?: (mode: 'preview' | 'live' | 'edit') => void
  /** Mode lecture : aperçu non modifiable, sans barre d'insertion. */
  readerMode?: boolean
  onOpenInBrowser?: () => void
  // Note dont `value` est issu (lecture terminée) ; null pendant le chargement d'une autre note
  contentFilePath?: string | null
  isHtmlFullscreen?: boolean
  /** Notes et PDF du dossier (barre d'insertion). */
  allNotes?: string[]
  zoomLevel?: number
  isZenMode?: boolean
  isTypewriterMode?: boolean
  isCopilotEnabled?: boolean
  copilotModel?: string
  onHighlightCode?: () => void
  snippets?: Snippet[]
  targetHeading?: OutlineHeading | null
  headings?: OutlineHeading[]
  onActiveHeadingChange?: (id: string | null) => void
}

// Découpage et marquage des balises de bloc HTML avec leur numéro de ligne source d'origine
const injectSourceLines = (html: string): string => {
  const lines = html.split('\n')
  let inScript = false
  let inStyle = false
  const hasBodyTag = html.toLowerCase().includes('<body')
  let inBody = !hasBodyTag
  const blockTags = new Set([
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'div',
    'section',
    'article',
    'main',
    'header',
    'footer',
    'nav',
    'aside',
    'table',
    'tr',
    'pre',
    'blockquote',
    'ul',
    'ol',
    'li',
    'figure',
    'details',
    'hr',
    'form'
  ])

  const output = lines.map((line, idx) => {
    const lineNum = idx + 1
    const lower = line.toLowerCase()
    if (lower.includes('<body')) inBody = true
    if (lower.includes('</body>')) inBody = false
    if (lower.includes('<script')) inScript = true
    if (lower.includes('</script>')) inScript = false
    if (lower.includes('<style')) inStyle = true
    if (lower.includes('</style>')) inStyle = false

    if (!inBody || inScript || inStyle) return line

    return line.replace(/<([a-zA-Z0-9]+)(\s|>)/, (match, tag, rest) => {
      if (blockTags.has(tag.toLowerCase())) {
        return `<${tag} data-source-line="${lineNum}"${rest}`
      }
      return match
    })
  })

  return output.join('\n')
}

// Aperçu neutre pendant le chargement d'une note : aucun script, rien à éditer ni à enregistrer
export const PREVIEW_LOADING_SRCDOC =
  '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="margin:0;background:#09090b"></body></html>'

// Aperçu isolé (origine opaque) : un script file:// y est refusé, MathJax est donc écrit dans le document
const MATHJAX_INLINE = mathJaxSource.replace(/<\/script/gi, '<\\/script')
// Premier script du document, avant ceux de la note : stockage en mémoire et émetteur des messages vers l'app
// (jeton du rendu, geste réel ; src/shared/previewSender.ts). Il se retire aussitôt : le jeton ne reste
// que dans sa fermeture.
const previewShim = (token: string): string =>
  `<script data-injected-preview-helpers="true">(${installMemoryStorage.toString()})(window);` +
  `(${installPreviewSender.toString()})(window, ${JSON.stringify(token)}, 2000);` +
  `document.currentScript && document.currentScript.remove();</script>`

// Helper exportable pour préparer le document HTML avec MathJax conditionnel, écouteur Esc/Ctrl+J, édition directe et moteur de snippets Obsidian
export const prepareHtmlPreview = (
  rawCode: string,
  initialScrollRatio?: number,
  initialScrollY?: number,
  snippets?: Snippet[],
  isEditable: boolean = true,
  // Chemin de la note (relatif au dossier de notes) : sert à ${NOTES_THEME} dans les snippets
  notePath: string = '',
  // Aperçu qui affichera ce rendu : ses jetons sont gardés à part (issuePreviewToken)
  tokenSlot: string = DEFAULT_PREVIEW_SLOT
) => {
  const effectiveCode = rawCode.trim() === '' ? '<div class="container"><p><br></p></div>' : rawCode
  const taggedCode = injectSourceLines(effectiveCode)
  const hasMath =
    taggedCode.includes('$') || taggedCode.includes('\\(') || taggedCode.includes('\\[')
  const mathJaxScript = hasMath
    ? `
      <script data-injected-preview-helpers="true">
        window.MathJax = window.MathJax || {
          tex: {
            inlineMath: [['$', '$'], ['\\\\(', '\\\\)']],
            displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']]
          },
          svg: { fontCache: 'global' },
          startup: {
            // Chaque formule dessinée garde son texte d'origine (délimiteurs compris) : cleanPreviewDocument
            // le remet à sa place à l'enregistrement, jamais le dessin
            pageReady: function() {
              return MathJax.startup.defaultPageReady().then(function() { window.__nfTagMath(); });
            }
          }
        };
        // Repère sur chaque dessin son texte d'origine ; aussi après une mise à jour sur place (NF_SYNC_BODY)
        window.__nfTagMath = function() {
              {
                Array.from(MathJax.startup.document.math).forEach(function(item) {
                  var box = item.typesetRoot;
                  if (!box || !box.setAttribute || !item.start || !item.end) return;
                  box.setAttribute('data-nf-tex', (item.start.delim || '') + item.math + (item.end.delim || ''));
                  box.setAttribute('contenteditable', 'false');
                  if (box.parentNode) {
                    if (!box.previousSibling || box.previousSibling.nodeType !== 3) {
                      box.parentNode.insertBefore(document.createTextNode('\\u200B'), box);
                    }
                    if (!box.nextSibling || box.nextSibling.nodeType !== 3) {
                      box.parentNode.insertBefore(document.createTextNode('\\u200B'), box.nextSibling);
                    }
                  }
                });
                if (document.head && !document.getElementById('nf-mjx-select-style')) {
                  var ms = document.createElement('style');
                  ms.id = 'nf-mjx-select-style';
                  ms.setAttribute('data-injected-preview-helpers', 'true');
                  ms.textContent = 'mjx-container[data-nf-tex]{display:inline-block;vertical-align:middle;user-select:text;-webkit-user-select:text;cursor:pointer;}mjx-container[data-nf-tex]>svg{pointer-events:none;vertical-align:middle;}mjx-container[data-nf-tex].nf-mjx-sel{background:rgba(56,189,248,0.28)!important;outline:1.5px solid rgba(56,189,248,0.8);border-radius:3px;}';
                  document.head.appendChild(ms);
                }
              }
        };
      </script>
      <script data-injected-preview-helpers="true">${MATHJAX_INLINE}</script>
    `
    : ''

  const safeRatio =
    typeof initialScrollRatio === 'number' && !isNaN(initialScrollRatio) ? initialScrollRatio : 0
  const safeScrollY =
    typeof initialScrollY === 'number' && !isNaN(initialScrollY) ? initialScrollY : 0

  const effectiveSnippets =
    snippets && snippets.length > 0 ? snippets : (defaultSnippetsJson.snippets as Snippet[]) || []

  const safeSnippetsJson = JSON.stringify(
    effectiveSnippets.map((s) => ({
      prefix: s.prefix,
      name: s.name,
      description: s.description || '',
      category: s.category || 'Général',
      scope: s.scope || 'all',
      body: s.body
    }))
  ).replace(/</g, '\\u003c')

  const hasHtmlTag = rawCode.toLowerCase().includes('<html')
  const hasDoctype = rawCode.toLowerCase().includes('<!doctype')

  const enhancementBundle = `
    <style data-injected-theme="snippets">
      ${themeCss}
    </style>
    <style data-injected-preview-helpers="true">
      /* Éviter les barres horizontales parasites tout en conservant le centrage naturel */
      html {
        width: 100%;
        height: 100%;
        overflow-x: hidden !important;
      }
      body {
        width: 100%;
        min-height: 100%;
        margin: 0 auto !important;
        overflow-x: hidden !important;
        overflow-y: auto !important;
        transition: zoom 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }
      /* Mode Édition directe Obsidian Live */
      body[contenteditable="true"],
      body {
        outline: none !important;
        caret-color: #38bdf8 !important;
        cursor: text !important;
        min-height: 100vh;
        -webkit-user-select: text !important;
        user-select: text !important;
      }
      body[contenteditable="true"] *,
      body * {
        cursor: text;
        -webkit-user-select: text;
        user-select: text;
      }
      body[contenteditable="true"] a,
      body[contenteditable="true"] button,
      body[contenteditable="true"] input[type="checkbox"] {
        cursor: pointer;
      }
      body[contenteditable="true"] pre,
      body[contenteditable="true"] code {
        cursor: text !important;
        font-family: Consolas, 'Courier New', monospace;
      }
      body[contenteditable="true"] pre {
        position: relative;
        outline: none;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      body[contenteditable="true"] pre:focus-within {
        border-color: #38bdf8;
        box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.25);
      }
      body[contenteditable="true"] .step:hover,
      body[contenteditable="true"] .card:hover,
      body[contenteditable="true"] .qcm:hover,
      body[contenteditable="true"] .callout:hover,
      body[contenteditable="true"] .result:hover,
      body[contenteditable="true"] .duo:hover {
        outline: 1px dashed rgba(56, 189, 248, 0.35);
        outline-offset: 3px;
        border-radius: 4px;
      }

      /* Menu « / » des snippets */
      #preview-snippet-menu {
        position: fixed !important;
        z-index: 9999999 !important;
        width: 400px;
        max-width: calc(100vw - 20px);
        background: rgba(24, 24, 27, 0.98);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(0, 0, 0, 0.35);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        font-family: 'Segoe UI', system-ui, sans-serif;
        color: #e4e4e7;
        user-select: none;
        animation: snippetMenuFadeIn 0.08s ease-out;
      }
      @keyframes snippetMenuFadeIn {
        from { opacity: 0; transform: translateY(-3px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .psm-list {
        position: relative;
        overflow-y: auto;
        max-height: 300px;
        padding: 4px;
      }
      .psm-list::-webkit-scrollbar { width: 4px; }
      .psm-list::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.18); border-radius: 4px; }
      .psm-item {
        display: grid;
        grid-template-columns: minmax(72px, auto) 1fr auto;
        column-gap: 10px;
        align-items: center;
        padding: 6px 10px;
        border-radius: 6px;
        cursor: pointer;
      }
      .psm-item.active {
        background: rgba(56, 189, 248, 0.14);
        box-shadow: inset 2px 0 0 #38bdf8;
      }
      .psm-prefix {
        font: 12px Consolas, 'Courier New', monospace;
        color: #7dd3fc;
        white-space: nowrap;
      }
      .psm-prefix mark { background: none; color: #ffffff; font-weight: 700; }
      .psm-name {
        font-size: 13px;
        color: #f4f4f5;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .psm-cat { font-size: 10.5px; color: #71717a; white-space: nowrap; }
      .psm-desc {
        display: none;
        grid-column: 2 / 4;
        margin-top: 2px;
        font-size: 11.5px;
        color: #a1a1aa;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .psm-item.active .psm-desc { display: block; }
      .psm-footer {
        display: flex;
        gap: 14px;
        padding: 6px 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.07);
        font-size: 11px;
        color: #71717a;
      }
      .psm-footer span:first-child { flex: 1; }
      .psm-footer kbd {
        font: 10.5px Consolas, monospace;
        color: #d4d4d8;
        background: rgba(255, 255, 255, 0.08);
        border-radius: 3px;
        padding: 0 4px;
        margin-right: 2px;
      }

      /* Barre de défilement ultra-fine, discrète et élégante */
      ::-webkit-scrollbar {
        width: 5px !important;
        height: 5px !important;
        background: transparent !important;
      }
      ::-webkit-scrollbar-track {
        background: transparent !important;
      }
      ::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2) !important;
        border-radius: 9999px !important;
        border: none !important;
        transition: background 0.2s ease !important;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: rgba(255, 255, 255, 0.45) !important;
      }
      ::-webkit-scrollbar-button {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      ::-webkit-scrollbar-corner {
        background: transparent !important;
      }
      * {
        scrollbar-width: thin !important;
        scrollbar-color: rgba(255, 255, 255, 0.2) transparent !important;
        box-sizing: border-box;
      }
      /* Empêcher tout débordement horizontal des médias et blocs sans briser le centrage */
      img, svg, video, canvas {
        max-width: 100%;
      }
      .duo, .grid, [class*="duo"], [class*="grid"] {
        max-width: 100% !important;
      }
      .duo > *, .grid > *, [class*="duo"] > *, [class*="grid"] > * {
        min-width: 0 !important;
        max-width: 100% !important;
      }
      pre {
        max-width: 100% !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
      }
      @media (max-width: 800px) {
        .duo, [class*="duo"] {
          grid-template-columns: 1fr !important;
        }
      }
      /* Champs d'un snippet en cours de saisie (jamais enregistrés : voir previewClean.ts).
         Fond transparent pour laisser la vraie couleur du texte visible, en conservant les bordures. */
      [data-nf-field] {
        outline: 1px dashed rgba(79, 193, 255, 0.85);
        outline-offset: 1px;
        background: transparent;
        border-radius: 3px;
      }
      [data-nf-field].nf-active {
        outline-style: solid;
        background: transparent;
      }
      [data-nf-field].nf-empty::before {
        content: attr(data-nf-hint);
        opacity: 0.5;
        font-style: italic;
      }
      [data-nf-field][data-nf-final] {
        outline: none;
        background: none;
      }
      /* Balise de couleur en cours d'édition (jamais enregistrée : retirée par cleanPreviewDocument).
         Bordure fine en tirets bleus et fond transparent pour garder la couleur du texte intacte. */
      [data-nf-editing-color] {
        outline: 1px dashed rgba(79, 193, 255, 0.55);
        outline-offset: 2px;
        background: transparent;
        border-radius: 3px;
        transition: outline 0.12s ease;
      }
      #nf-choice-menu {
        position: fixed;
        z-index: 9999999;
        min-width: 170px;
        padding: 4px;
        background: #18181b;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 8px;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.7);
        font-family: 'Segoe UI', sans-serif;
        font-size: 13px;
        color: #e4e4e7;
        user-select: none;
      }
      #nf-choice-menu .nf-choice-hint {
        padding: 4px 10px 6px;
        font-size: 11px;
        color: #a1a1aa;
      }
      #nf-choice-menu .nf-choice {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 5px 10px;
        border-radius: 5px;
        cursor: pointer;
      }
      #nf-choice-menu .nf-choice.active {
        background: rgba(79, 193, 255, 0.18);
      }
      #nf-choice-menu .nf-swatch {
        width: 12px;
        height: 12px;
        border-radius: 3px;
        flex: none;
      }
    </style>
    <script data-injected-preview-helpers="true">
      (function() {
        var isLiveEditEnabled = ${isEditable ? 'true' : 'false'};
        var snippetsData = ${safeSnippetsJson};
        var originalHadHtml = ${hasHtmlTag ? 'true' : 'false'};
        var originalHadDoctype = ${hasDoctype ? 'true' : 'false'};
        // Détection des liens PDF : source de src/shared/pdfLink.ts (fonction autonome)
        var parsePdfHref = ${parsePdfHref.toString()};
        // Snippets « à nombre » : source de src/shared/dynamicSnippets.ts (fonction autonome)
        var generateDynamicSnippets = ${generateDynamicSnippets.toString()};
        // Tri du menu « / » : source de src/shared/snippetRanking.ts (fonction autonome)
        var rankSnippets = ${rankSnippets.toString()};
        // Entrée dans un snippet de liste : source de src/shared/listFieldEnter.ts (fonction autonome)
        var enterJumpsToNextListField = ${enterJumpsToNextListField.toString()};
        // Saisie (Entrée, sortie des colorations) et canvas : src/shared/previewEditing.ts,
        // canvasGeometry.ts et canvasEditor.ts (fonctions autonomes)
        var createPreviewEditing = ${createPreviewEditing.toString()};
        // Fermeture auto des parenthèses et guillemets : src/shared/autoPairs.ts (fonction autonome)
        var createAutoPairs = ${createAutoPairs.toString()};
        var autoPairs = createAutoPairs();
        var pendingPair = '';
        var createCanvasGeometry = ${createCanvasGeometry.toString()};
        var installCanvasEditor = ${installCanvasEditor.toString()};
        // Formes d'un canvas : src/shared/shapeKit.ts (fonction autonome)
        var createShapeKit = ${createShapeKit.toString()};
        // Dessin à main levée : src/shared/inkKit.ts et inkTool.ts ; choix d'une icône : iconPicker.ts
        var createInkKit = ${createInkKit.toString()};
        var installInkTool = ${installInkTool.toString()};
        var createIconPicker = ${createIconPicker.toString()};
        // Accroche aux voisins, rangement : src/shared/snapping.ts (fonction autonome)
        var createSnapping = ${createSnapping.toString()};
        var snapping = createSnapping();
        // Glisser-déposer des tableaux et blocs : src/shared/blockDrag.ts (fonction autonome)
        var installBlockDrag = ${installBlockDrag.toString()};
        // Annuler / rétablir dans l'aperçu : src/shared/undoHistory.ts (fonction autonome)
        var createUndoHistory = ${createUndoHistory.toString()};
        // Suggestion en ligne (texte fantôme, Tab) : src/shared/previewSuggest.ts (fonction autonome)
        var createPreviewSuggest = ${createPreviewSuggest.toString()};
        // Recherche dans l'aperçu (Ctrl+F, surlignage affiché seulement) : src/shared/previewFind.ts
        var createPreviewFind = ${createPreviewFind.toString()};
        // Tableaux (sélection de cases, clic droit : fond, lignes, colonnes) et couleur des cartes :
        // src/shared/tableTools.ts (fonction autonome)
        var installTableTools = ${installTableTools.toString()};
        var installFormatToolbar = ${installFormatToolbar.toString()};
        // Alignement et bordures (barre de mise en forme, blocs, clic droit) : src/shared/noteStyle.ts
        var createNoteStyle = ${createNoteStyle.toString()};
        var noteStyle = createNoteStyle(document);
        // Couleurs du code à la frappe, affichées seulement : src/shared/codeColors.ts (analyse côté app)
        var createCodeColors = ${createCodeColors.toString()};
        // Insertion depuis la barre de l'app (clic, glisser) : src/shared/previewInsert.ts
        var createPreviewInsert = ${createPreviewInsert.toString()};
        var noteIcons = ${JSON.stringify(NOTE_ICONS)};
        // Icônes par le menu « / » : /ico-serveur…
        var iconSnippets = ${JSON.stringify(noteIconSnippets())};
        var noteIconOptions = ${JSON.stringify({ sizes: ICON_SIZES, colors: ICON_COLORS })};
        var codeLanguages = ${JSON.stringify(CODE_LANGUAGES)};
        // Collage riche nettoyé : src/shared/pasteSanitize.ts (fonction autonome)
        var sanitizePastedHtml = ${sanitizePastedHtml.toString()};
        var createMathAst = ${createMathAst.toString()};
        var mathCatalogData = ${JSON.stringify(MATH_CATALOG).replace(/</g, '\\u003c')};
        var searchMathItems = ${searchMathItems.toString()};
        var createMathEditor = ${createMathEditor.toString()};
        // Défilement voulu par l'utilisateur : source de src/shared/scrollIntent.ts (fonction autonome)
        var isUserScrollIntent = ${isUserScrollIntent.toString()};
        // Messages de l'app relus : source de src/shared/previewProtocol.ts (fonction autonome)
        var readAppMessage = ${readAppMessage.toString()};
        var lastScrollGestureAt = 0;
        ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function(type) {
          document.addEventListener(type, function(e) {
            if (e.isTrusted) lastScrollGestureAt = Date.now();
          }, { capture: true, passive: true });
        });

        // Nettoyage avant enregistrement : source de src/shared/previewClean.ts (fonction autonome)
        var cleanPreviewDocument = ${cleanPreviewDocument.toString()};
        // Attribut style du <body> tel qu'écrit dans la note, relevé avant toute intervention de l'aperçu
        var originalBodyStyle;
        function captureOriginalBodyStyle() {
          if (originalBodyStyle === undefined && document.body) {
            originalBodyStyle = document.body.getAttribute('style');
          }
        }
        captureOriginalBodyStyle();

        // HTML de la note sans rien de ce que l'aperçu a ajouté
        function getCleanHtml() {
          captureOriginalBodyStyle();
          return cleanPreviewDocument(document, {
            hadHtmlTag: originalHadHtml,
            hadDoctype: originalHadDoctype,
            originalBodyStyle: originalBodyStyle === undefined ? null : originalBodyStyle
          });
        }

        var emitTimer = null;
        var lastPreviewTypeAt = 0;
        function flushDocChange() {
          if (emitTimer) {
            clearTimeout(emitTimer);
            emitTimer = null;
          }
          var html = getCleanHtml();
          __nfSend({
            type: 'PREVIEW_DOC_MUTATED',
            html: html
          });
        }
        function emitDocChange() {
          lastPreviewTypeAt = Date.now();
          clearTimeout(emitTimer);
          emitTimer = setTimeout(flushDocChange, 80);
        }
        window.addEventListener('blur', function() {
          if (emitTimer) flushDocChange();
        });
        window.addEventListener('pagehide', function() {
          if (emitTimer) flushDocChange();
        });
        document.addEventListener('visibilitychange', function() {
          if (document.hidden && emitTimer) flushDocChange();
        });

        var previewEditing = createPreviewEditing();
        // Historique propre à l'aperçu : l'annulation du navigateur ne suit pas les modifications faites
        // par script (Entrée, snippets, canvas, glisser-déposer) et se vide dès que le DOM change hors d'elle.
        // Un instantané est pris AVANT chaque modification (recordUndo).
        var undoHistory = createUndoHistory(document);
        // Insertion depuis la barre : une seule étape d'annulation, prise avant
        var undoPaused = false;
        function recordUndo(kind, data) {
          if (isLiveEditEnabled && !undoPaused) undoHistory.record(kind || 'edit', data);
        }
        window.addEventListener('keydown', function(e) {
          if (e.target && e.target.closest && e.target.closest('.nf-m-ed, .nf-math-menu')) return;
          if (!isLiveEditEnabled || e.altKey || !(e.ctrlKey || e.metaKey)) {
            if (e.key && e.key.indexOf('Arrow') === 0) undoHistory.breakGroup();
            return;
          }
          var k = (e.key || '').toLowerCase();
          var isUndo = k === 'z' && !e.shiftKey;
          var isRedo = k === 'y' || (k === 'z' && e.shiftKey);
          if (!isUndo && !isRedo) return;
          // Champ de l'interface (texte d'une flèche, recherche d'icône) : il a sa propre annulation
          if (e.target && e.target.nodeName === 'INPUT' && e.target.closest('[data-injected-preview-helpers]')) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (snippetSession) endSnippetSession(false);
          closeSnippetMenu();
          if (isUndo ? undoHistory.undo() : undoHistory.redo()) { inkTool.refresh(); emitDocChange(); }
        }, true);
        window.addEventListener('pointerdown', function() { undoHistory.breakGroup(); }, true);
        // Recherche (Ctrl+F) : installée tôt, comme la suggestion ; Échap ne quitte pas le plein écran
        var previewFind = createPreviewFind(document, {
          onState: function(open) { setPreviewBusy('find', open); }
        });
        var findRefreshTimer = null;
        document.addEventListener('input', function(e) {
          // Saisie dans la note seulement (pas dans le champ de recherche lui-même)
          var t = e.target;
          if (!previewFind.isOpen() || (t && t.closest && t.closest('[data-injected-preview-helpers]'))) return;
          clearTimeout(findRefreshTimer);
          findRefreshTimer = setTimeout(function() { previewFind.refresh(); }, 250);
        }, true);
        // Suggestion en ligne : installée tôt pour que Tab et Échap l'atteignent avant les autres outils
        var previewSuggest = createPreviewSuggest(document, {
          send: function(id, prefix, suffix) {
            __nfSend({ type: 'NF_INLINE_REQUEST', id: id, prefix: prefix, suffix: suffix });
          },
          isEnabled: function() { return isLiveEditEnabled; },
          isBusy: function() {
            // Le menu « / » est créé une fois puis seulement caché : occupé s'il est affiché
            var menuShown = !!snippetMenuEl && snippetMenuEl.style.display !== 'none';
            return menuShown || !!snippetSession || mathEditor.isEditing() || mathEditor.isPaletteOpen();
          },
          beforeChange: function() { recordUndo('edit'); },
          onChange: emitDocChange,
          // Formules d'une suggestion acceptée : dessinées comme celles d'un collage
          renderMath: function() { refreshPastedMath(); }
        });
        // Position du curseur quand Flèche droite a armé la sortie d'une coloration
        var exitArmedAt = null;
        function undoNow() {
          if (undoHistory.undo()) { inkTool.refresh(); emitDocChange(); }
        }
        // Échap est d'abord pour le dessin, les icônes et l'éditeur math : l'app ne quitte pas le plein écran
        var previewBusy = { ink: false, icons: false, math: false, find: false };
        function setPreviewBusy(key, on) {
          if (previewBusy[key] === on) return;
          previewBusy[key] = on;
          __nfSend({ type: 'NF_BUSY', busy: previewBusy.ink || previewBusy.icons || previewBusy.math || previewBusy.find });
        }
        var pendingMathRenders = {};
        var mathReqSeq = 0;
        var mathEditor = createMathEditor(document, {
          ast: createMathAst(),
          catalog: mathCatalogData,
          search: searchMathItems,
          isEnabled: function() { return isLiveEditEnabled; },
          beforeChange: function() { recordUndo('edit'); },
          onChange: emitDocChange,
          renderMath: function(tex, display, container) {
            var id = 'm' + (++mathReqSeq);
            pendingMathRenders[id] = container;
            __nfSend({ type: 'NF_RENDER_MATH', id: id, tex: tex, display: !!display });
          },
          onState: function(busy) { setPreviewBusy('math', busy); }
        });
        var iconPicker = createIconPicker(document, {
          icons: noteIcons, sizes: noteIconOptions.sizes, colors: noteIconOptions.colors,
          onState: function(open) { setPreviewBusy('icons', open); }
        });
        function pickIconFor(target, x, y, size) {
          iconPicker.open(x, y, function(html) {
            if (!target.isConnected) return;
            recordUndo('edit');
            undoPaused = true;
            try { previewInsert.putIcon(target, html); } finally { undoPaused = false; }
            ensureChartResizers();
            emitDocChange();
          }, size);
        }
        // Dessin : installé avant les autres outils, dont il arrête les événements quand il est actif
        var inkTool = installInkTool(document, {
          kit: createInkKit(),
          isEnabled: function() { return isLiveEditEnabled; },
          beforeChange: function() { recordUndo('edit'); },
          onChange: emitDocChange,
          undo: undoNow,
          addShape: function(canvas, spec) { canvasEditor.addShape(canvas, spec); },
          grow: function(canvas) { canvasEditor.grow(canvas); },
          onSaveShape: function(shape) { __nfSend({ type: 'NF_SAVE_SHAPE', shape: shape }); },
          hasCards: function() { return canvasEditor.selected().length > 0; },
          deleteCards: function() { canvasEditor.removeSelected(); },
          inChosenCard: function(target) { return canvasEditor.selected().some(function(c) { return c.contains(target); }); },
          cards: {
            start: function(canvas) { canvasEditor.startGroup(canvas); },
            move: function(dx, dy) { canvasEditor.moveGroupBy(dx, dy); },
            clear: function() { canvasEditor.select([]); }
          },
          onState: function(busy) { setPreviewBusy('ink', busy); }
        });
        // Cartes et flèches des .canvas : écouteurs posés avant ceux de l'aperçu (Suppr sur une flèche)
        var canvasEditor = installCanvasEditor(document, {
          geometry: createCanvasGeometry(),
          snapping: snapping,
          shapes: createShapeKit(),
          onPickIcon: function(node, x, y) { pickIconFor(node, x, y, node.classList.contains('shape') ? 'l' : ''); },
          strokes: {
            start: function(canvas) { inkTool.startMove(canvas); },
            move: function(dx, dy) { inkTool.moveBy(dx, dy); }
          },
          onMarquee: function(canvas, area, additive) { inkTool.selectIn(canvas, area, additive); },
          onSaveShape: function(shape) { __nfSend({ type: 'NF_SAVE_SHAPE', shape: shape }); },
          onChange: emitDocChange,
          beforeChange: function() { recordUndo('edit'); },
          isEnabled: function() { return isLiveEditEnabled; }
        });
        // Barre de mise en forme au-dessus d'un texte sélectionné (src/shared/formatToolbar.ts)
        installFormatToolbar(document, {
          onChange: function() { updateEditingColorOutline(); emitDocChange(); },
          style: noteStyle,
          math: {
            onWrap: function(kind, text) { mathEditor.wrapSelection(kind, text); },
            onInsertSymbol: function(tex, label) { mathEditor.insertSymbol(tex, label); },
            onOpenPalette: function(anchor) { mathEditor.openPalette(anchor); }
          },
          beforeChange: function() { recordUndo('edit'); },
          isEnabled: function() { return isLiveEditEnabled; }
        });
        var tableTools = installTableTools(document, {
          icons: noteIconOptions,
          onAddIcon: function(target, x, y) { pickIconFor(target, x, y, ''); },
          onCreateChart: function(table) {
            __nfSend({ type: 'NF_OPEN_CHART', tableHtml: table.outerHTML });
          },
          style: noteStyle,
          onChange: emitDocChange,
          beforeChange: function() { recordUndo('edit'); },
          isEnabled: function() { return isLiveEditEnabled; }
        });
        var blockDrag = installBlockDrag(document, {
          snapping: snapping,
          style: noteStyle,
          onChange: emitDocChange,
          beforeChange: function() { recordUndo('edit'); },
          isEnabled: function() { return isLiveEditEnabled; }
        });

        var codeColors = createCodeColors(document, {
          send: function(blocks) { __nfSend({ type: 'NF_CODE_HIGHLIGHT', blocks: blocks }); },
          onChange: emitDocChange,
          beforeChange: function() { recordUndo('edit'); },
          isEnabled: function() { return isLiveEditEnabled; },
          languages: codeLanguages
        });
        codeColors.refresh();
        window.addEventListener('load', function() { codeColors.refresh(); });
        var previewInsert = createPreviewInsert(document, {
          isEnabled: function() { return isLiveEditEnabled; },
          beforeChange: function() { if (snippetSession) endSnippetSession(false); recordUndo('edit'); },
          onChange: emitDocChange,
          resolve: function(prefix) {
            var own = snippetsData.filter(function(s) { return s && s.prefix === prefix && s.scope !== 'markdown'; })[0];
            return own || generateDynamicSnippets(prefix).filter(function(s) { return s.prefix === prefix && s.scope !== 'markdown'; })[0] || null;
          },
          preview: function(snip) { return buildSnippetFragment(document, snip.body, '', new Date(), snippetVariables).fragment; },
          insertSnippet: function(snip) { currentTriggerRange = null; insertSnippet(snip); },
          insertFragment: function(fragment) { previewEditing.insertFragment(document, fragment); },
          insertMath: function(mathId) {
            var found = mathCatalogData.filter(function(m) { return m.id === mathId; })[0];
            if (found) mathEditor.openItem(found, '');
          },
          quietly: function(run) { undoPaused = true; try { run(); } finally { undoPaused = false; } },
          drop: blockDrag,
          dropInCanvas: function(canvas, at, content) { canvasEditor.dropNode(canvas, at, content); },
          currentCanvas: function() { return canvasEditor.current(); },
          enterCanvas: function(canvas) { canvasEditor.enter(canvas); },
          selectedCards: function() { return canvasEditor.selected(); },
          cardChanged: function(node) { canvasEditor.changed(node); }
        });

        // Pas d'envoi au blur : quitter l'aperçu ne doit jamais enregistrer la note.
        // Seules les saisies (input, Entrée, snippets, collage…) appellent emitDocChange.

        // Activer contenteditable sur le body pour l'édition directe Obsidian Live.
        // Rien n'est transformé à l'ouverture : une balise tapée en texte n'est convertie qu'au moment
        // de la saisie (checkForHtmlTagTransform).
        function makeEditable() {
          try {
            if (document.body) {
              captureOriginalBodyStyle();
              document.body.contentEditable = isLiveEditEnabled ? 'true' : 'false';
              document.body.spellcheck = false;
            }
          } catch(e) {}
        }

        makeEditable();
        window.addEventListener('load', makeEditable);
        window.addEventListener('DOMContentLoaded', makeEditable);
        setTimeout(makeEditable, 30);
        setTimeout(makeEditable, 150);

        // --- GESTION DU MENU DE SNIPPETS FLOTTANT ---
        var snippetMenuEl = null;
        var currentTriggerRange = null;
        var currentFilteredSnippets = [];
        var currentSelectedIndex = 0;
        var lastSnippetQuery = '';
        var lastSnippetRect = null;

        function ensureSnippetMenu() {
          if (!snippetMenuEl) {
            snippetMenuEl = document.createElement('div');
            snippetMenuEl.id = 'preview-snippet-menu';
            snippetMenuEl.style.display = 'none';
            snippetMenuEl.setAttribute('data-injected-preview-helpers', 'true');
            snippetMenuEl.setAttribute('contenteditable', 'false');
            // Un seul écouteur pour toute la liste (elle est reconstruite à chaque frappe)
            snippetMenuEl.addEventListener('mousedown', function(e) {
              e.preventDefault();
              e.stopPropagation();
              var item = e.target && e.target.closest ? e.target.closest('.psm-item') : null;
              if (!item) return;
              var idx = parseInt(item.getAttribute('data-index'), 10);
              if (!isNaN(idx) && currentFilteredSnippets[idx]) insertSnippet(currentFilteredSnippets[idx]);
            });
            snippetMenuEl.addEventListener('mousemove', function(e) {
              var item = e.target && e.target.closest ? e.target.closest('.psm-item') : null;
              if (!item) return;
              var idx = parseInt(item.getAttribute('data-index'), 10);
              if (!isNaN(idx) && idx !== currentSelectedIndex) setActiveSnippet(idx, false);
            });
            // Sur <html> : le <body> est zoomé, un menu en position fixe y serait décalé
            document.documentElement.appendChild(snippetMenuEl);
          }
          return snippetMenuEl;
        }

        function closeSnippetMenu() {
          if (snippetMenuEl) {
            snippetMenuEl.style.display = 'none';
            snippetMenuEl.innerHTML = '';
          }
          currentTriggerRange = null;
          currentFilteredSnippets = [];
          currentSelectedIndex = 0;
          renderedMenuQuery = null;
        }

        function escapeHtml(str) {
          if (!str) return '';
          return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        }

        // Saisie affichée par le menu : la même saisie ne reconstruit pas la liste (input, keyup et
        // selectionchange appellent tous checkForSnippetTrigger)
        var renderedMenuQuery = null;

        function snippetsForQuery(q) {
          // Snippets « à nombre » (/table-3-2, /cards-4…) générés d'après la saisie ; un snippet
          // existant de même nom garde la priorité
          var knownPrefixes = {};
          snippetsData.forEach(function(s) { knownPrefixes[String(s.prefix).toLowerCase()] = true; });
          var generated = generateDynamicSnippets(q).filter(function(s) {
            return s.scope === 'html' && !knownPrefixes[s.prefix];
          });
          var usable = snippetsData.filter(function(s) {
            return !s.scope || s.scope === 'all' || s.scope === 'html';
          });
          // Les icônes n'encombrent pas le menu tant qu'on n'a pas tapé quelques lettres
          var icons = String(q || '').length >= 3 ? iconSnippets.filter(function(s) { return !knownPrefixes[s.prefix]; }) : [];
          return rankSnippets(generated.concat(usable, icons), q);
        }

        function highlightMatch(text, q) {
          var s = String(text || '');
          var i = q ? s.toLowerCase().indexOf(q) : -1;
          if (i === -1) return escapeHtml(s);
          return escapeHtml(s.slice(0, i)) + '<mark>' + escapeHtml(s.slice(i, i + q.length)) + '</mark>' +
            escapeHtml(s.slice(i + q.length));
        }

        function positionSnippetMenu(menu, rect) {
          var width = menu.offsetWidth || 400;
          var height = menu.offsetHeight || 320;
          var spaceBelow = window.innerHeight - rect.bottom;
          var top = (spaceBelow >= height + 10 || spaceBelow >= rect.top)
            ? (rect.bottom + 6)
            : Math.max(8, rect.top - height - 6);
          var left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 12));
          menu.style.top = top + 'px';
          menu.style.left = left + 'px';
        }

        // Change l'élément actif sans reconstruire la liste ; fait défiler la liste (pas la page)
        function setActiveSnippet(idx, scroll) {
          var n = currentFilteredSnippets.length;
          if (!snippetMenuEl || !n) return;
          currentSelectedIndex = ((idx % n) + n) % n;
          var items = snippetMenuEl.querySelectorAll('.psm-item');
          for (var i = 0; i < items.length; i++) {
            items[i].classList.toggle('active', i === currentSelectedIndex);
          }
          var list = snippetMenuEl.querySelector('.psm-list');
          var el = items[currentSelectedIndex];
          if (scroll && list && el) {
            if (el.offsetTop < list.scrollTop + 4) {
              list.scrollTop = Math.max(0, el.offsetTop - 4);
            } else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight - 4) {
              list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight + 4;
            }
          }
        }

        function renderSnippetMenu(query, rect) {
          var menu = ensureSnippetMenu();
          var q = (query || '').toLowerCase().trim();
          if (q === renderedMenuQuery && menu.style.display !== 'none') {
            positionSnippetMenu(menu, rect);
            return;
          }

          currentFilteredSnippets = snippetsForQuery(q);
          if (currentFilteredSnippets.length === 0) {
            closeSnippetMenu();
            return;
          }
          if (q !== renderedMenuQuery) currentSelectedIndex = 0;
          renderedMenuQuery = q;

          var html = '<div class="psm-list">';
          currentFilteredSnippets.forEach(function(snip, idx) {
            html += '<div class="psm-item" data-index="' + idx + '">' +
                    '<span class="psm-prefix">/' + highlightMatch(snip.prefix, q) + '</span>' +
                    '<span class="psm-name">' + escapeHtml(snip.name) + '</span>' +
                    '<span class="psm-cat">' + escapeHtml(snip.category) + '</span>' +
                    (snip.description ? '<span class="psm-desc">' + escapeHtml(snip.description) + '</span>' : '') +
                    '</div>';
          });
          var count = currentFilteredSnippets.length;
          html += '</div><div class="psm-footer">' +
                  '<span>' + count + (count > 1 ? ' snippets' : ' snippet') + '</span>' +
                  '<span><kbd>↑</kbd><kbd>↓</kbd>choisir</span>' +
                  '<span><kbd>Entrée</kbd>insérer</span>' +
                  '<span><kbd>Échap</kbd>fermer</span>' +
                  '</div>';
          menu.innerHTML = html;
          menu.style.position = 'fixed';
          menu.style.display = 'flex';
          setActiveSnippet(currentSelectedIndex, true);
          positionSnippetMenu(menu, rect);
        }

        function insertSnippet(snip) {
          if (!snip) return;
          recordUndo('edit');
          var sel = window.getSelection();
          var selectedText = sel ? sel.toString() : '';
          var bodyText = Array.isArray(snip.body) ? snip.body.join(' ') : String(snip.body || '');
          // Champs gardés (et non aplatis) pour pouvoir les remplir dans le rendu
          var built = buildSnippetFragment(document, snip.body, selectedText, new Date(), snippetVariables);

          // Snippet en ligne tapé dans un champ : la saisie en cours est suspendue et reprendra après
          var nested = !!snippetSession && !!sel && fieldPositionOf(sel.anchorNode) !== -1 &&
            !fragmentHasBlock(built.fragment);
          if (nested) {
            outerSessions.push(snippetSession);
            snippetSession = null;
          }

          if (currentTriggerRange) {
            sel.removeAllRanges();
            sel.addRange(currentTriggerRange);
            currentTriggerRange.deleteContents();
          }

          // Après le retrait du déclencheur : fermer la saisie déplace le texte des champs, ce qui
          // faisait perdre sa position (le « /… » restait dans la note)
          if (snippetSession) endSnippetSession(false);

          if (sel && sel.rangeCount > 0) {
            var range = sel.getRangeAt(0);
            var fragment = built.fragment;
            var firstNode = fragment.firstChild;

            // Bloc tapé dans un paragraphe : le paragraphe est coupé autour (jamais de <div>, <ul>,
            // <table>… dans un <p>, que le navigateur casserait au rechargement en <p></p> vides) ;
            // un paragraphe qui ne contenait que le déclencheur « /… » disparaît.
            previewEditing.insertFragment(document, fragment);

            if (built.groups.length > 0) {
              // Champs à remplir : surlignés, Tab / Maj+Tab pour passer de l'un à l'autre
              startSnippetSession(built);
            } else if (built.finalMarker && built.finalMarker.parentNode) {
              placeCaretAtFinal(built.finalMarker);
            } else if (firstNode) {
              var focusTarget = (firstNode.nodeType === 1)
                ? (firstNode.querySelector('.label, pre code, h1, h2, h3, p, div') || firstNode)
                : firstNode;
              var newRange = document.createRange();
              newRange.selectNodeContents(focusTarget);
              newRange.collapse(false);
              sel.removeAllRanges();
              sel.addRange(newRange);
            }
          }

          closeSnippetMenu();
          // Snippet sans champ : la saisie suspendue reprend tout de suite
          if (nested && !snippetSession) resumeOuterSession();
          emitDocChange();
        }

        // --- Session de champs d'un snippet inséré dans l'aperçu ---
        // Tab / Maj+Tab : champ suivant / précédent ; Échap ou clic ailleurs : fin (le texte reste) ;
        // un choix (couleur…) s'ouvre en menu, les flèches l'appliquent en direct.
        var buildSnippetFragment = ${buildSnippetFragment.toString()};
        var ZERO_WIDTH = String.fromCharCode(8203);
        // Choix de couleur : nom affiché et pastille, pour les noms de variables du thème (purple…)
        // comme pour les classes à une lettre (p, b, o…)
        var CHOICE_LABELS = {
          blue: ['Bleu', 'var(--blue)'], purple: ['Violet', 'var(--purple)'],
          orange: ['Orange', 'var(--orange)'], green: ['Vert', 'var(--green)'],
          yellow: ['Jaune', 'var(--yellow)'], red: ['Rouge', 'var(--red)'],
          b: ['Bleu', '#569cd6'], t: ['Turquoise', '#4ec9b0'], y: ['Jaune', 'var(--yellow)'],
          o: ['Orange', 'var(--orange)'], l: ['Vert clair', '#b5cea8'], g: ['Vert', 'var(--green)'],
          p: ['Violet', 'var(--purple)'], a: ['Bleu clair', '#9cdcfe'], r: ['Rouge', 'var(--red)']
        };
        // Variables des snippets calculées par l'app pour cette note (ex. chemin du thème partagé)
        var snippetVariables = ${JSON.stringify({ NOTES_THEME: notesThemeHref(notePath) })};
        var BLOCK_NAMES = ['DIV', 'P', 'PRE', 'TABLE', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
          'DETAILS', 'FIGURE', 'BLOCKQUOTE', 'SECTION', 'FOOTER'];
        var INLINE_WRAPPERS = ['SPAN', 'STRONG', 'EM', 'B', 'I', 'CODE', 'MARK'];
        var snippetSession = null;
        // Saisies suspendues par un snippet tapé dans un de leurs champs (la plus récente à la fin)
        var outerSessions = [];
        var choiceMenuEl = null;
        var choiceOccurrence = null;
        var choiceIndex = 0;
        // Suivi et surlignage de la balise de couleur en cours d'édition
        var activeColoredEl = null;
        // Espace insécable posée en bout de ligne à la sortie d'une coloration : redevient une espace
        // ordinaire dès qu'un caractère est tapé après elle (sinon « &nbsp; » resterait dans le code)
        var pendingExitNbsp = null;
        var COLOR_CLASSES = ['b', 't', 'y', 'o', 'l', 'g', 'p', 'a', 'r', 'base', 'k', 'f', 's', 'n', 'c', 'keyword', 'kw',
          'hl-yellow', 'hl-green', 'hl-blue', 'hl-pink', 'hl-orange', 'ff-serif', 'ff-sans', 'ff-mono',
          'fs-small', 'fs-large', 'fs-xlarge', 'bd'];
        [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72].forEach(function(n) { COLOR_CLASSES.push('fs-' + n); });
        var CODE_CLASSES = ['k', 't', 'f', 's', 'n', 'c', 'keyword', 'kw'];
        // Éléments en ligne qui portent une couleur ou une mise en forme (/h…, /g…, /couleur, /hblank)
        var INLINE_FORMAT_NAMES = ['SPAN', 'MARK', 'CODE', 'FONT', 'STRONG', 'EM', 'B', 'I', 'U'];

        function findColoredAncestor(node) {
          if (!node || node === document.body) return null;
          var el = node.nodeType === 1 ? node : node.parentElement;
          while (el && el !== document.body) {
            if (INLINE_FORMAT_NAMES.indexOf(el.nodeName) !== -1) {
              // Bloc de code : seulement les couleurs posées à la main, pas la coloration du code
              var inPre = !!(el.closest && el.closest('pre'));
              if (inPre && el.nodeName === 'CODE') return null;
              if (!el.hasAttribute('data-nf-field') && !el.classList.contains('tag')) {
                for (var i = 0; i < COLOR_CLASSES.length; i++) {
                  if (inPre && CODE_CLASSES.indexOf(COLOR_CLASSES[i]) !== -1) continue;
                  if (el.classList.contains(COLOR_CLASSES[i])) return el;
                }
                if (inPre) { el = el.parentElement; continue; }
                var styleAttr = el.getAttribute('style') || '';
                if (styleAttr.indexOf('color') !== -1) return el;
              }
            }
            if (['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'PRE', 'DIV', 'SECTION'].indexOf(el.nodeName) !== -1) {
              break;
            }
            el = el.parentElement;
          }
          return null;
        }

        function updateEditingColorOutline() {
          if (snippetSession) {
            if (activeColoredEl) {
              activeColoredEl.removeAttribute('data-nf-editing-color');
              activeColoredEl = null;
            }
            return;
          }
          var sel = window.getSelection();
          var found = null;
          if (sel && sel.rangeCount > 0 && isLiveEditEnabled) {
            found = findColoredAncestor(sel.anchorNode);
          }
          if (found !== activeColoredEl) {
            if (activeColoredEl) {
              activeColoredEl.removeAttribute('data-nf-editing-color');
            }
            activeColoredEl = found;
            if (activeColoredEl) {
              activeColoredEl.setAttribute('data-nf-editing-color', '');
            }
          }
        }

        function exitColoredElement(coloredEl, toStart) {
          if (!coloredEl || !coloredEl.parentNode) return;
          if (activeColoredEl) {
            activeColoredEl.removeAttribute('data-nf-editing-color');
            activeColoredEl = null;
          }
          coloredEl.removeAttribute('data-nf-editing-color');
          var parent = coloredEl.parentNode;
          var sel = window.getSelection();
          var r = document.createRange();

          if (toStart) {
            var prev = coloredEl.previousSibling;
            var prevNode = null;
            var prevOffset = 0;
            if (prev && prev.nodeType === 3) {
              var pVal = prev.nodeValue || '';
              if (/[\\s\u00A0]$/.test(pVal)) {
                prevNode = prev;
                prevOffset = pVal.length;
              } else {
                // Au milieu du texte, une espace ordinaire suffit (pas de &nbsp; dans le code)
                prev.nodeValue = pVal + ' ';
                prevNode = prev;
                prevOffset = prev.nodeValue.length;
              }
            } else {
              prevNode = document.createTextNode('\u00A0');
              parent.insertBefore(prevNode, coloredEl);
              prevOffset = 0;
            }
            r.setStart(prevNode, prevOffset);
          } else {
            // Sortir après le span en insérant un espace hors de la balise de couleur
            var next = coloredEl.nextSibling;
            var targetNode = null;
            var targetOffset = 1;

            if (next && next.nodeType === 3) {
              var val = next.nodeValue || '';
              if (/^[\\s\u00A0]/.test(val)) {
                targetNode = next;
                targetOffset = 1;
              } else {
                // Du texte suit : une espace ordinaire, qui reste visible entre deux mots
                next.nodeValue = ' ' + val;
                targetNode = next;
                targetOffset = 1;
              }
            } else {
              // Bout de ligne : une espace insécable (une espace ordinaire n'y serait pas visible),
              // redevenue ordinaire dès qu'on tape après elle (pendingExitNbsp)
              targetNode = document.createTextNode('\u00A0');
              parent.insertBefore(targetNode, next || null);
              targetOffset = 1;
              pendingExitNbsp = targetNode;
            }

            r.setStart(targetNode, targetOffset);
          }

          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);

          if (typeof previewEditing !== 'undefined' && previewEditing.disarm) {
            previewEditing.disarm();
          }
          exitArmedAt = null;
          emitDocChange();
        }

        function fieldText(el) {
          return (el.textContent || '').split(ZERO_WIDTH).join('');
        }

        function setCaret(range) {
          var s = window.getSelection();
          s.removeAllRanges();
          s.addRange(range);
        }

        // Champ vide : indication grisée + espace de largeur nulle pour y garder le curseur
        function refreshField(el) {
          if (!el || el.hasAttribute('data-nf-final')) return;
          if (fieldText(el) === '') {
            el.classList.add('nf-empty');
            if (el.textContent !== ZERO_WIDTH) el.textContent = ZERO_WIDTH;
            return;
          }
          el.classList.remove('nf-empty');
          if ((el.textContent || '').indexOf(ZERO_WIDTH) !== -1) {
            var walker = document.createTreeWalker(el, 4);
            for (var t = walker.nextNode(); t; t = walker.nextNode()) {
              t.nodeValue = t.nodeValue.split(ZERO_WIDTH).join('');
            }
            var r = document.createRange();
            r.selectNodeContents(el);
            r.collapse(false);
            setCaret(r);
          }
        }

        function startSnippetSession(built) {
          if (activeColoredEl) {
            activeColoredEl.removeAttribute('data-nf-editing-color');
            activeColoredEl = null;
          }
          snippetSession = { groups: built.groups, finalMarker: built.finalMarker, current: -1 };
          built.groups.forEach(function(g) {
            g.occurrences.forEach(function(o) {
              if (o.kind === 'text') {
                refreshField(o.element);
                // Texte d'origine : Entrée saute au champ suivant d'une liste tant qu'il n'a pas changé
                o.initialText = fieldText(o.element);
              }
            });
          });
          activateField(0);
        }

        // Entrée dans un snippet de liste : aller à l'élément suivant encore intact (voir listFieldEnter.ts)
        function enterGoesToNextListField() {
          var s = snippetSession;
          if (!s || s.current < 0 || !s.groups[s.current + 1]) return false;
          var cur = s.groups[s.current].occurrences[0];
          var nxt = s.groups[s.current + 1].occurrences[0];
          if (!cur || !nxt || cur.kind !== 'text' || nxt.kind !== 'text') return false;
          return enterJumpsToNextListField(cur.element, nxt.element, nxt.initialText, fieldText(nxt.element));
        }

        function activateField(position) {
          var s = snippetSession;
          if (!s || !s.groups[position]) return;
          closeChoiceMenu();
          s.groups.forEach(function(g) {
            g.occurrences.forEach(function(o) { if (o.kind === 'text') o.element.classList.remove('nf-active'); });
          });
          s.current = position;
          var occ = s.groups[position].occurrences[0];
          if (occ.kind === 'text') {
            occ.element.classList.add('nf-active');
            refreshField(occ.element);
            var r = document.createRange();
            r.selectNodeContents(occ.element);
            // Valeur par défaut sélectionnée : on tape pour la remplacer ; champ vide : curseur dedans
            if (fieldText(occ.element) === '') r.collapse(false);
            setCaret(r);
          }
          if (occ.choices && occ.choices.length > 1) openChoiceMenu(occ);
        }

        function moveField(step) {
          var s = snippetSession;
          if (!s) return;
          var next = s.current + step;
          if (next < 0) next = 0;
          if (next >= s.groups.length) endSnippetSession(true);
          else activateField(next);
        }

        function openChoiceMenu(occ) {
          closeChoiceMenu();
          choiceOccurrence = occ;
          choiceIndex = Math.max(0, occ.choices.indexOf(occ.getValue()));
          var menu = document.createElement('div');
          menu.id = 'nf-choice-menu';
          menu.setAttribute('data-injected-preview-helpers', 'true');
          menu.setAttribute('contenteditable', 'false');
          document.documentElement.appendChild(menu);
          choiceMenuEl = menu;
          renderChoiceMenu();
          var rect = occ.element.getBoundingClientRect();
          menu.style.top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - menu.offsetHeight - 8)) + 'px';
          menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
        }

        function renderChoiceMenu() {
          if (!choiceMenuEl || !choiceOccurrence) return;
          var html = '<div class="nf-choice-hint">↑ ↓ pour choisir · Entrée pour valider</div>';
          choiceOccurrence.choices.forEach(function(choice, i) {
            var known = CHOICE_LABELS[choice];
            var label = known ? known[0] : choice;
            var swatch = known
              ? '<span class="nf-swatch" style="background: ' + known[1] + '"></span>'
              : '';
            html += '<div class="nf-choice' + (i === choiceIndex ? ' active' : '') + '" data-choice="' + i + '">' +
              swatch + '<span>' + label + '</span></div>';
          });
          choiceMenuEl.innerHTML = html;
          choiceMenuEl.querySelectorAll('.nf-choice').forEach(function(item) {
            item.addEventListener('pointerdown', function(ev) {
              ev.preventDefault();
              ev.stopPropagation();
              applyChoice(parseInt(item.getAttribute('data-choice'), 10));
              moveField(1);
            });
          });
        }

        // Appliqué tout de suite : on voit la couleur changer pendant qu'on parcourt la liste
        function applyChoice(i) {
          if (!choiceOccurrence) return;
          var count = choiceOccurrence.choices.length;
          choiceIndex = ((i % count) + count) % count;
          choiceOccurrence.setValue(choiceOccurrence.choices[choiceIndex]);
          if (choiceOccurrence.kind === 'text') refreshField(choiceOccurrence.element);
          renderChoiceMenu();
          emitDocChange();
        }

        function closeChoiceMenu() {
          if (choiceMenuEl && choiceMenuEl.parentNode) choiceMenuEl.parentNode.removeChild(choiceMenuEl);
          choiceMenuEl = null;
          choiceOccurrence = null;
        }

        // Fin de champ : le texte reste, le marqueur part ; vide, il disparaît avec sa balise en ligne
        function unwrapField(el) {
          var parent = el.parentNode;
          if (!parent) return;
          if (fieldText(el) === '') {
            parent.removeChild(el);
            if (parent.nodeType === 1 && INLINE_WRAPPERS.indexOf(parent.nodeName) !== -1 &&
                fieldText(parent) === '' && !parent.querySelector('*') && parent.parentNode) {
              parent.parentNode.removeChild(parent);
            }
            return;
          }
          var walker = document.createTreeWalker(el, 4);
          for (var t = walker.nextNode(); t; t = walker.nextNode()) {
            t.nodeValue = t.nodeValue.split(ZERO_WIDTH).join('');
          }
          while (el.firstChild) parent.insertBefore(el.firstChild, el);
          parent.removeChild(el);
        }

        // $0 : curseur à la fin du snippet ; entre deux blocs, un paragraphe provisoire l'accueille
        function placeCaretAtFinal(marker) {
          var parent = marker.parentNode;
          if (!parent) return;
          var prev = marker.previousElementSibling;
          var r = document.createRange();
          if (prev && BLOCK_NAMES.indexOf(prev.nodeName) !== -1) {
            var p = document.createElement('p');
            p.setAttribute('data-nf-pending', '');
            p.innerHTML = '<br>';
            parent.replaceChild(p, marker);
            r.setStart(p, 0);
          } else if (prev && INLINE_FORMAT_NAMES.indexOf(prev.nodeName) !== -1) {
            var next = marker.nextSibling;
            var targetNode = null;
            if (next && next.nodeType === 3) {
              var val = next.nodeValue || '';
              if (/^[\\s\u00A0]/.test(val)) {
                targetNode = next;
              } else {
                next.nodeValue = ' ' + val;
                targetNode = next;
              }
            } else {
              targetNode = document.createTextNode('\u00A0');
              parent.insertBefore(targetNode, marker);
              pendingExitNbsp = targetNode;
            }
            parent.removeChild(marker);
            r.setStart(targetNode, 1);
          } else {
            r.setStartBefore(marker);
            parent.removeChild(marker);
          }
          r.collapse(true);
          setCaret(r);
        }

        // Le snippet en cours finit-il juste après un élément en ligne (couleur, gras) ?
        function sessionEndsAfterInline() {
          var marker = snippetSession && snippetSession.finalMarker;
          var prev = marker && marker.previousElementSibling;
          return !!prev && INLINE_FORMAT_NAMES.indexOf(prev.nodeName) !== -1;
        }

        function caretAtEndOfActiveField() {
          var s = snippetSession;
          var sel = window.getSelection();
          if (!s || !s.groups[s.current] || !sel || !sel.rangeCount || !sel.isCollapsed) return false;
          var occ = s.groups[s.current].occurrences[0];
          if (occ.kind !== 'text' || !occ.element.contains(sel.anchorNode)) return false;
          var range = sel.getRangeAt(0);
          var rest = document.createRange();
          rest.setStart(range.endContainer, range.endOffset);
          rest.setEnd(occ.element, occ.element.childNodes.length);
          return rest.toString().split(ZERO_WIDTH).join('') === '';
        }

        function fragmentHasBlock(fragment) {
          var all = fragment.querySelectorAll('*');
          for (var i = 0; i < all.length; i++) {
            if (BLOCK_NAMES.indexOf(all[i].nodeName) !== -1) return true;
          }
          return false;
        }

        function resumeOuterSession() {
          var s = outerSessions.pop();
          if (!s) return;
          snippetSession = s;
          var group = s.groups[s.current];
          var occ = group ? group.occurrences[0] : null;
          if (!occ || occ.kind !== 'text') return;
          occ.element.classList.add('nf-active');
          // Le champ a pu se vider (snippet imbriqué laissé vide) : il retrouve son indication
          if (fieldText(occ.element) === '') activateField(s.current);
          else occ.element.classList.remove('nf-empty');
        }

        // resumeOuter : le snippet englobant suspendu reprend ; sinon il se termine avec celui-ci
        function endSnippetSession(goToFinal, resumeOuter) {
          var s = snippetSession;
          if (!s) return;
          snippetSession = null;
          closeChoiceMenu();
          // Champs répétés : ils reçoivent la valeur du premier
          s.groups.forEach(function(g) {
            var value = g.occurrences[0].getValue().split(ZERO_WIDTH).join('');
            for (var i = 1; i < g.occurrences.length; i++) g.occurrences[i].setValue(value);
          });
          s.groups.forEach(function(g) {
            g.occurrences.forEach(function(o) { if (o.kind === 'text') unwrapField(o.element); });
          });
          if (s.finalMarker && s.finalMarker.parentNode) {
            if (goToFinal) placeCaretAtFinal(s.finalMarker);
            else s.finalMarker.parentNode.removeChild(s.finalMarker);
          }
          if (outerSessions.length) {
            if (goToFinal || resumeOuter) {
              resumeOuterSession();
              ensureChartResizers();
            emitDocChange();
            } else {
              snippetSession = outerSessions.pop();
              endSnippetSession(false);
            }
            return;
          }
          // Copies d'encadrés créées par le navigateur (Entrée au milieu d'un champ) : retirées aussi
          sweepStrayFields();
          emitDocChange();
        }

        // Colle du texte brut dans le champ qui contient le curseur ; false si le curseur n'y est pas
        function pasteIntoField(text) {
          var sel = window.getSelection();
          if (!sel || sel.rangeCount === 0) return false;
          var position = fieldPositionOf(sel.anchorNode);
          if (position === -1) return false;
          var field = snippetSession.groups[position].occurrences[0].element;
          var range = sel.getRangeAt(0);
          var insideOnly = field.contains(range.startContainer) && field.contains(range.endContainer);
          var covered = document.createRange();
          covered.selectNodeContents(field);
          var wholeField = fieldText(field) === '' || !insideOnly ||
            (range.compareBoundaryPoints(Range.START_TO_START, covered) <= 0 &&
             range.compareBoundaryPoints(Range.END_TO_END, covered) >= 0);
          var node = document.createTextNode(text);
          if (wholeField) {
            field.textContent = '';
            field.appendChild(node);
          } else {
            range.deleteContents();
            range.insertNode(node);
          }
          refreshField(field);
          var after = document.createRange();
          after.setStartAfter(node);
          after.collapse(true);
          setCaret(after);
          emitDocChange();
          return true;
        }

        // Encadrés de champ que la session ne suit plus (Entrée qui coupe un champ et le duplique,
        // session terminée) : on garde leur texte, on retire l'encadré
        function sweepStrayFields() {
          var stray = document.querySelectorAll('[data-nf-field]');
          for (var i = 0; i < stray.length; i++) {
            if (stray[i].hasAttribute('data-nf-final')) {
              if (stray[i].parentNode) stray[i].parentNode.removeChild(stray[i]);
            } else {
              unwrapField(stray[i]);
            }
          }
        }

        // Le curseur a quitté tous les champs (flèches, frappe après le champ) : la saisie est finie
        function endSessionIfCaretLeft() {
          if (!snippetSession || choiceMenuEl) return;
          var sel = window.getSelection();
          if (!sel || sel.rangeCount === 0) return;
          if (fieldPositionOf(sel.anchorNode) === -1 && fieldPositionOf(sel.focusNode) === -1) {
            endSnippetSession(false, inOuterField(sel.anchorNode));
          }
        }

        function fieldPositionOf(node) {
          return fieldPositionIn(snippetSession, node);
        }

        // Le nœud est-il dans un champ du snippet englobant suspendu ?
        function inOuterField(node) {
          return fieldPositionIn(outerSessions[outerSessions.length - 1], node) !== -1;
        }

        function fieldPositionIn(s, node) {
          if (!s || !node) return -1;
          for (var i = 0; i < s.groups.length; i++) {
            var occ = s.groups[i].occurrences[0];
            if (occ.kind === 'text' && (occ.element === node || occ.element.contains(node))) return i;
          }
          return -1;
        }

        // Navigation clavier pour les snippets, blocs de code, titres et protection des structures Obsidian
        window.addEventListener('keydown', function(e) {
          if (e.target && e.target.closest && e.target.closest('.nf-m-ed, .nf-math-menu')) return;
          if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && isLiveEditEnabled) {
            var aSel = window.getSelection();
            if (aSel && aSel.rangeCount && aSel.isCollapsed) {
              var ar = aSel.getRangeAt(0);
              if (ar.startContainer && ar.startContainer.nodeType === 3 && ar.startContainer.nodeValue === '\\u200B') {
                if (e.key === 'ArrowLeft' && ar.startOffset === 1) {
                  ar.setStart(ar.startContainer, 0);
                  ar.collapse(true);
                  aSel.removeAllRanges();
                  aSel.addRange(ar);
                } else if (e.key === 'ArrowRight' && ar.startOffset === 0) {
                  ar.setStart(ar.startContainer, 1);
                  ar.collapse(true);
                  aSel.removeAllRanges();
                  aSel.addRange(ar);
                }
              }
            }
          }
          if (!e.ctrlKey && !e.metaKey && !e.altKey && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mathEditor.isEditing() && !mathEditor.isPaletteOpen()) {
            var sSel = window.getSelection();
            if (sSel && sSel.rangeCount && sSel.focusNode) {
              var fn = sSel.focusNode;
              var fo = sSel.focusOffset;
              var findAdjMjx = function(node, offset, dir) {
                if (node.nodeType === 3) {
                  var txt = node.nodeValue || '';
                  if (dir === 'next' && txt.slice(offset).replace(/\\u200B/g, '').length === 0) {
                    var nx = node.nextSibling;
                    while (nx && nx.nodeType === 3 && (nx.nodeValue || '').replace(/\\u200B/g, '') === '') nx = nx.nextSibling;
                    if (nx && nx.nodeType === 1 && nx.nodeName.toUpperCase() === 'MJX-CONTAINER' && nx.hasAttribute('data-nf-tex')) return nx;
                  }
                  if (dir === 'prev' && txt.slice(0, offset).replace(/\\u200B/g, '').length === 0) {
                    var pv = node.previousSibling;
                    while (pv && pv.nodeType === 3 && (pv.nodeValue || '').replace(/\\u200B/g, '') === '') pv = pv.previousSibling;
                    if (pv && pv.nodeType === 1 && pv.nodeName.toUpperCase() === 'MJX-CONTAINER' && pv.hasAttribute('data-nf-tex')) return pv;
                  }
                } else if (node.nodeType === 1) {
                  var ch = dir === 'next' ? node.childNodes[offset] : node.childNodes[offset - 1];
                  while (ch && ch.nodeType === 3 && (ch.nodeValue || '').replace(/\\u200B/g, '') === '') {
                    ch = dir === 'next' ? ch.nextSibling : ch.previousSibling;
                  }
                  if (ch && ch.nodeType === 1 && ch.nodeName.toUpperCase() === 'MJX-CONTAINER' && ch.hasAttribute('data-nf-tex')) return ch;
                }
                return null;
              };
              var adjM = findAdjMjx(fn, fo, e.key === 'ArrowRight' ? 'next' : 'prev');
              if (adjM && adjM.parentNode) {
                e.preventDefault();
                e.stopPropagation();
                var pIdx = Array.prototype.indexOf.call(adjM.parentNode.childNodes, adjM);
                var targetOffset = e.key === 'ArrowRight' ? pIdx + 1 : pIdx;
                if (sSel.extend) {
                  sSel.extend(adjM.parentNode, targetOffset);
                } else {
                  var nr = document.createRange();
                  nr.setStart(sSel.anchorNode, sSel.anchorOffset);
                  if (e.key === 'ArrowRight') nr.setEnd(adjM.parentNode, targetOffset);
                  else nr.setStart(adjM.parentNode, targetOffset);
                  sSel.removeAllRanges();
                  sSel.addRange(nr);
                }
                syncSelectedMathHighlight();
                return;
              }
            }
          }
          if (snippetMenuEl && snippetMenuEl.style.display !== 'none') {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              e.stopPropagation();
              setActiveSnippet(currentSelectedIndex + 1, true);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              e.stopPropagation();
              setActiveSnippet(currentSelectedIndex - 1, true);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              e.stopPropagation();
              if (currentFilteredSnippets[currentSelectedIndex]) {
                insertSnippet(currentFilteredSnippets[currentSelectedIndex]);
              }
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              closeSnippetMenu();
              return;
            }
          }

          // Touches qui modifient la note par script (Entrée, Emmet, effacements protégés, Tab) :
          // instantané avant (sans doublon si le navigateur fait la modification lui-même)
          if ((e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Tab') &&
              !e.ctrlKey && !e.metaKey) {
            // Effacements à la suite : une seule étape d'annulation
            recordUndo(e.key === 'Backspace' || e.key === 'Delete' ? 'deleting' : 'edit');
          }

          // Session de champs d'un snippet : prioritaire sur Tab (indentation, Emmet) et Échap
          if (snippetSession) {
            if (choiceMenuEl && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault();
              e.stopPropagation();
              applyChoice(choiceIndex + (e.key === 'ArrowDown' ? 1 : -1));
              return;
            }
            if (e.key === 'Tab' || (e.key === 'Enter' && choiceMenuEl) ||
                (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && enterGoesToNextListField())) {
              e.preventDefault();
              e.stopPropagation();
              moveField(e.shiftKey && e.key === 'Tab' ? -1 : 1);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              endSnippetSession(sessionEndsAfterInline(), true);
              return;
            }
            // Flèche droite au bout d'un champ de couleur : sortir comme avec Tab (sinon le champ se
            // termine mais le curseur reste dans la couleur)
            if (e.key === 'ArrowRight' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey &&
                sessionEndsAfterInline() && caretAtEndOfActiveField()) {
              e.preventDefault();
              e.stopPropagation();
              moveField(1);
              return;
            }
          }

          // Tab dans un tableau : case suivante (Maj+Tab : précédente), même dans du texte coloré.
          // Le curseur va en fin de case : aucune saisie ne remplace son contenu par mégarde
          if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey && isLiveEditEnabled && (!snippetMenuEl || snippetMenuEl.style.display === 'none')) {
            var cellSel = window.getSelection();
            var cellNode = cellSel && cellSel.rangeCount ? cellSel.anchorNode : null;
            var cellEl = cellNode ? (cellNode.nodeType === 1 ? cellNode : cellNode.parentElement) : null;
            var tabCell = cellEl && !cellEl.closest('pre') ? cellEl.closest('td, th') : null;
            if (tabCell) {
              e.preventDefault();
              e.stopPropagation();
              var nextCell = tableTools.cellAfterTab(tabCell, e.shiftKey);
              if (nextCell) {
                var cellRange = document.createRange();
                cellRange.selectNodeContents(nextCell);
                cellRange.collapse(false);
                setCaret(cellRange);
                nextCell.scrollIntoView({ block: 'nearest' });
              }
              return;
            }
          }

          // Sortie d'une balise de couleur en cours d'édition via la touche Tab
          if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey && isLiveEditEnabled && (!snippetMenuEl || snippetMenuEl.style.display === 'none')) {
            var tabSel = window.getSelection();
            var coloredEl = (tabSel && tabSel.rangeCount > 0) ? (activeColoredEl || findColoredAncestor(tabSel.anchorNode)) : null;
            if (coloredEl && coloredEl.closest('pre')) {
              // Couleur dans un bloc de code : la frappe suivante en sort, sans ajouter d'espace au code
              if (!e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                previewEditing.armElement(document, coloredEl);
                var codeRange = window.getSelection().getRangeAt(0);
                exitArmedAt = { node: codeRange.startContainer, offset: codeRange.startOffset };
                return;
              }
            } else if (coloredEl) {
              e.preventDefault();
              e.stopPropagation();
              // Couleur reprise par Entrée sur une ligne encore vide : retirée, le curseur reste sur la ligne
              if (previewEditing.dropCarry(document, coloredEl)) {
                if (activeColoredEl) {
                  activeColoredEl.removeAttribute('data-nf-editing-color');
                  activeColoredEl = null;
                }
                updateEditingColorOutline();
                ensureChartResizers();
            emitDocChange();
                return;
              }
              exitColoredElement(coloredEl, e.shiftKey);
              return;
            }
          }

          if (e.key === 'ArrowRight' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && isLiveEditEnabled && !snippetSession) {
            if (previewEditing.armExit(document)) {
              var armedSel = window.getSelection();
              var armedRange = armedSel && armedSel.rangeCount ? armedSel.getRangeAt(0) : null;
              exitArmedAt = armedRange ? { node: armedRange.startContainer, offset: armedRange.startOffset } : null;
              e.preventDefault();
              return;
            }
          } else if (e.key.length > 1 && e.key !== 'Shift' && e.key !== 'Dead' && e.key !== 'Process') {
            previewEditing.disarm();
            exitArmedAt = null;
          }

          var sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            var currentBlock = null;
            var bNode = sel.anchorNode;
            while (bNode && bNode !== document.body) {
              if (['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'DIV', 'SECTION', 'FOOTER'].includes(bNode.nodeName)) {
                currentBlock = bNode;
                break;
              }
              bNode = bNode.parentNode;
            }

            // 1. Gestion de l'édition directe de code dans <pre> ou <code>
            var inCode = currentBlock && (currentBlock.nodeName === 'PRE' || currentBlock.nodeName === 'CODE');
            if (!inCode && bNode) {
              var cCheck = sel.anchorNode;
              while (cCheck && cCheck !== document.body) {
                if (cCheck.nodeName === 'PRE' || cCheck.nodeName === 'CODE') {
                  inCode = true;
                  break;
                }
                cCheck = cCheck.parentNode;
              }
            }

            if (inCode) {
              if (e.key === 'Tab') {
                e.preventDefault();
                e.stopPropagation();
                document.execCommand('insertText', false, '  ');
                ensureChartResizers();
            emitDocChange();
                return;
              }
              // Entrée dans un <pre> : saut de ligne dans le même bloc (insertText de Chrome coupait le
              // bloc en deux <code>) ; dans un <code> en ligne : coupure du paragraphe, hors du code
              if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.metaKey) {
                if (previewEditing.insertCodeNewline(document) || (!e.shiftKey && previewEditing.handleEnter(document))) {
                  e.preventDefault();
                  e.stopPropagation();
                  ensureChartResizers();
            emitDocChange();
                  return;
                }
              }
            }

            if (currentBlock) {
              var range = sel.getRangeAt(0);
              var preRange = document.createRange();
              preRange.setStart(currentBlock, 0);
              preRange.setEnd(range.startContainer, range.startOffset);
              var textBefore = preRange.toString().trim();
              var fullBlockText = (currentBlock.textContent || '').trim();

              // 2. Touche Tab ou Entrée pour expansion Emmet (ex: "h1", "h2", "h3", "p", "step", "card", "pre", etc.)
              // (seulement dans un bloc de texte simple : remplacer un bloc qui contient des balises
              // ferait perdre son contenu)
              if ((e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) && (!snippetMenuEl || snippetMenuEl.style.display === 'none') &&
                  onlyBreaks(currentBlock) && ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].indexOf(currentBlock.nodeName) !== -1 &&
                  !currentBlock.closest('.canvas, table')) {
                var emmetTag = fullBlockText.toLowerCase();
                var emmetTemplates = {
                  'h1': '<h1><br></h1>',
                  'h2': '<h2><br></h2>',
                  'h3': '<h3><br></h3>',
                  'h4': '<h4><br></h4>',
                  'h5': '<h5><br></h5>',
                  'h6': '<h6><br></h6>',
                  'p': '<p><br></p>',
                  'pre': '<pre><code><br></code></pre>',
                  'code': '<pre><code><br></code></pre>',
                  'blockquote': '<blockquote><p><br></p></blockquote>',
                  'quote': '<blockquote><p><br></p></blockquote>',
                  'ul': '<ul><li><br></li></ul>',
                  'ol': '<ol><li><br></li></ol>',
                  'table': '<table><thead><tr><th>Titre 1</th><th>Titre 2</th></tr></thead><tbody><tr><td>Donnée 1</td><td>Donnée 2</td></tr></tbody></table>',
                  'hr': '<hr><p><br></p>',
                  'step': '<div class="step"><span class="label">Étape</span><p><br></p></div>',
                  // Blocs du design system (docs/reference/exemple-note.html) : card = .node, qcm = .quiz-item,
                  // callout = .note
                  'card': '<div class="node"><div class="node-title">Titre</div><p><br></p></div>',
                  'qcm': '<div class="quiz-item"><div class="q-title">Question</div><p>A) <br>B) </p><details><summary>Voir la correction</summary><p><br></p></details></div>',
                  'callout': '<div class="note"><span class="label">À retenir</span><p><br></p></div>',
                  'duo': '<div class="duo"><div><h3>Colonne 1</h3><p><br></p></div><div><h3>Colonne 2</h3><p><br></p></div></div>'
                };

                if (emmetTemplates[emmetTag]) {
                  e.preventDefault();
                  e.stopPropagation();
                  var tpl = document.createElement('template');
                  tpl.innerHTML = emmetTemplates[emmetTag];
                  var newEl = tpl.content.firstChild;
                  currentBlock.replaceWith(tpl.content);
                  var focusTarget = (newEl && newEl.nodeType === 1)
                    ? (newEl.querySelector('.node-title, .q-title, .label, code, p, h1, h2, h3, h4, h5, h6, li') || newEl)
                    : newEl;
                  if (focusTarget) {
                    var newR = document.createRange();
                    newR.setStart(focusTarget, 0);
                    newR.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(newR);
                  }
                  ensureChartResizers();
            emitDocChange();
                  return;
                }
              }

              // 2 bis. Tab hors code, hors snippet et hors Emmet : indentation par 4 espaces insécables
              // (des espaces normaux seraient fusionnés par le HTML) ; Maj+Tab retire cette indentation
              if (e.key === 'Tab' && isLiveEditEnabled && (!snippetMenuEl || snippetMenuEl.style.display === 'none')) {
                e.preventDefault();
                e.stopPropagation();
                var NBSP = String.fromCharCode(160);
                if (!e.shiftKey) {
                  document.execCommand('insertText', false, NBSP + NBSP + NBSP + NBSP);
                } else if (sel.isCollapsed && sel.anchorNode && sel.anchorNode.nodeType === 3) {
                  var textNode = sel.anchorNode;
                  var caret = sel.anchorOffset;
                  var start = caret;
                  while (start > 0 && caret - start < 4 && textNode.nodeValue.charAt(start - 1) === NBSP) start--;
                  if (start < caret) {
                    var outdent = document.createRange();
                    outdent.setStart(textNode, start);
                    outdent.setEnd(textNode, caret);
                    sel.removeAllRanges();
                    sel.addRange(outdent);
                    document.execCommand('delete');
                  }
                }
                ensureChartResizers();
            emitDocChange();
                return;
              }

              // 3. Raccourcis Markdown Obsidian sur frappe de la barre Espace (# , ## , ### , - , 1. , > )
              if (e.key === ' ' && currentBlock.nodeName === 'P') {
                var mdShortcuts = {
                  '#': '<h1><br></h1>',
                  '##': '<h2><br></h2>',
                  '###': '<h3><br></h3>',
                  '####': '<h4><br></h4>',
                  '-': '<ul><li><br></li></ul>',
                  '*': '<ul><li><br></li></ul>',
                  '1.': '<ol><li><br></li></ol>',
                  '>': '<blockquote><p><br></p></blockquote>'
                };
                mdShortcuts[String.fromCharCode(96, 96, 96)] = '<pre><code><br></code></pre>';

                if (mdShortcuts[textBefore] && (fullBlockText === textBefore || fullBlockText === textBefore + ' ')) {
                  e.preventDefault();
                  e.stopPropagation();
                  var tpl2 = document.createElement('template');
                  tpl2.innerHTML = mdShortcuts[textBefore];
                  var newEl2 = tpl2.content.firstChild;
                  currentBlock.replaceWith(tpl2.content);
                  var focusTarget2 = (newEl2 && newEl2.nodeType === 1)
                    ? (newEl2.querySelector('code, p, li, h1, h2, h3, h4') || newEl2)
                    : newEl2;
                  if (focusTarget2) {
                    var newR2 = document.createRange();
                    newR2.setStart(focusTarget2, 0);
                    newR2.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(newR2);
                  }
                  ensureChartResizers();
            emitDocChange();
                  return;
                }
              }

              // 5. Entrée dans une liste <li> : sortie propre de la liste si l'élément est vide
              if (e.key === 'Enter' && !e.shiftKey && currentBlock.nodeName === 'LI') {
                if (fullBlockText === '') {
                  e.preventDefault();
                  e.stopPropagation();
                  var listParent = currentBlock.parentElement;
                  currentBlock.remove();
                  var newP = document.createElement('p');
                  newP.innerHTML = '<br>';
                  if (listParent) {
                    listParent.after(newP);
                    if (listParent.children.length === 0) listParent.remove();
                  } else {
                    document.body.appendChild(newP);
                  }
                  var newR3 = document.createRange();
                  newR3.setStart(newP, 0);
                  newR3.collapse(true);
                  sel.removeAllRanges();
                  sel.addRange(newR3);
                  ensureChartResizers();
            emitDocChange();
                  return;
                }
              }

              // 4. Entrée : vrais paragraphes <p> (src/shared/previewEditing.ts) ; Maj+Entrée garde le <br>.
              //    Au bout d'un texte coloré, la nouvelle ligne garde la couleur (seul Tab l'arrête) ;
              //    la session de snippet se termine d'abord, pour que l'encadré bleu reste sur sa ligne.
              if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && isLiveEditEnabled) {
                if (snippetSession) endSnippetSession(false);
                if (previewEditing.handleEnter(document)) {
                  e.preventDefault();
                  e.stopPropagation();
                  ensureChartResizers();
            emitDocChange();
                  return;
                }
              }

              // 6. Protection anti-fusion des blocs et reconversion des titres vides H1-H6 en <p> sur Backspace
              if (e.key === 'Backspace' && sel.isCollapsed && preRange.toString().length === 0) {
                if (/^H[1-6]$/i.test(currentBlock.nodeName) || currentBlock.nodeName === 'BLOCKQUOTE') {
                  if (fullBlockText === '') {
                    e.preventDefault();
                    e.stopPropagation();
                    var p2 = document.createElement('p');
                    p2.innerHTML = '<br>';
                    currentBlock.replaceWith(p2);
                    var newR4 = document.createRange();
                    newR4.setStart(p2, 0);
                    newR4.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(newR4);
                    ensureChartResizers();
            emitDocChange();
                    return;
                  }
                }
                if (currentBlock.nodeName === 'FOOTER') {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                if (currentBlock.nodeName === 'P' && (currentBlock.textContent.trim() === '' || currentBlock.innerHTML === '<br>')) {
                  e.preventDefault();
                  e.stopPropagation();
                  var prev = currentBlock.previousElementSibling;
                  currentBlock.remove();
                  if (prev) {
                    var r = document.createRange();
                    r.selectNodeContents(prev);
                    r.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(r);
                  }
                  ensureChartResizers();
            emitDocChange();
                  return;
                }
              }
            }
          }
        }, true);

        // Détection de la frappe du slash '/' pour ouvrir les snippets
        function checkForSnippetTrigger() {
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount) {
            closeSnippetMenu();
            return;
          }
          var range = sel.getRangeAt(0);
          if (!range.collapsed) {
            closeSnippetMenu();
            return;
          }

          var node = range.startContainer;
          var offset = range.startOffset;

          // Si le curseur est dans un élément DOM (ex: <p> ou <div>) au lieu d'un text node direct
          if (node.nodeType === 1) {
            if (offset > 0 && node.childNodes[offset - 1] && node.childNodes[offset - 1].nodeType === Node.TEXT_NODE) {
              node = node.childNodes[offset - 1];
              offset = node.textContent ? node.textContent.length : 0;
            } else if (node.childNodes[offset] && node.childNodes[offset].nodeType === Node.TEXT_NODE) {
              node = node.childNodes[offset];
              offset = 0;
            } else if (node.firstChild && node.firstChild.nodeType === Node.TEXT_NODE) {
              node = node.firstChild;
              offset = node.textContent ? node.textContent.length : 0;
            }
          }

          if (node.nodeType !== Node.TEXT_NODE) {
            closeSnippetMenu();
            return;
          }

          var text = node.textContent || '';
          var textBefore = text.substring(0, offset);
          var slashIdx = textBefore.lastIndexOf('/');

          if (slashIdx === -1) {
            closeSnippetMenu();
            return;
          }

          if (slashIdx > 0) {
            var prevCode = textBefore.charCodeAt(slashIdx - 1);
            if (prevCode > 32 && prevCode !== 160) {
              closeSnippetMenu();
              return;
            }
          }

          var query = textBefore.substring(slashIdx + 1);
          if (query.length > 20) {
            closeSnippetMenu();
            return;
          }
          for (var qi = 0; qi < query.length; qi++) {
            var qc = query.charCodeAt(qi);
            if (qc <= 32 || qc === 160) {
              closeSnippetMenu();
              return;
            }
          }

          var trigRange = document.createRange();
          trigRange.setStart(node, slashIdx);
          trigRange.setEnd(node, offset);
          currentTriggerRange = trigRange;

          var rect = trigRange.getBoundingClientRect();
          if (!rect || (rect.top === 0 && rect.bottom === 0 && rect.left === 0 && rect.width === 0)) {
            var parentEl = node.parentElement;
            if (parentEl) {
              rect = parentEl.getBoundingClientRect();
            }
          }

          lastSnippetQuery = query;
          lastSnippetRect = rect;
          renderSnippetMenu(query, rect);
        }

        // Détection et conversion en direct des balises HTML tapées (ex: <h1> seul, ou <h1>Titre</h1>, ou <style>...)
        // Bloc sans autre balise que des <br> (ligne vide de remplissage) : sûr à remplacer d'après son texte
        function onlyBreaks(el) {
          return Array.prototype.every.call(el.children, function(c) { return c.nodeName === 'BR'; });
        }

        function checkForHtmlTagTransform() {
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount) return;
          var node = sel.anchorNode;
          var block = null;
          while (node && node !== document.body) {
            if (['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE'].includes(node.nodeName)) {
              block = node;
              break;
            }
            node = node.parentNode;
          }
          if (!block) return;
          // Jamais dans un bloc qui contient déjà des balises : la conversion repart de son texte
          // seul (textContent) et ferait perdre couleurs, liens et sous-blocs. Ni dans le code.
          if (!onlyBreaks(block) || block.closest('pre, code, table')) return;

          var text = block.textContent || '';
          var trimmed = text.trim();

          // 1. Tag ouvrant seul tapé dans un paragraphe : ex. "<h1>", "<h2>", "<pre>", etc.
          var openTagMatch = trimmed.match(/^<([a-zA-Z1-6]+)(?:\\s+[^>]*)?>$/);
          if (openTagMatch) {
            var tag = openTagMatch[1].toLowerCase();
            if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'pre', 'blockquote', 'div', 'ul', 'ol', 'style'].includes(tag)) {
              var template = document.createElement('template');
              if (tag === 'pre') {
                template.innerHTML = '<pre><code><br></code></pre>';
              } else if (tag === 'blockquote') {
                template.innerHTML = '<blockquote><p><br></p></blockquote>';
              } else if (tag === 'ul' || tag === 'ol') {
                template.innerHTML = '<' + tag + '><li><br></li></' + tag + '>';
              } else if (tag === 'style') {
                template.innerHTML = '<style>/* CSS */</style><p><br></p>';
              } else {
                template.innerHTML = '<' + tag + '><br></' + tag + '>';
              }
              var newEl = template.content.firstChild;
              block.replaceWith(template.content);
              var focusTarget = (newEl && newEl.nodeType === 1)
                ? (newEl.querySelector('code, p, li') || newEl)
                : newEl;
              if (focusTarget) {
                var r = document.createRange();
                r.setStart(focusTarget, 0);
                r.collapse(true);
                sel.removeAllRanges();
                sel.addRange(r);
              }
              ensureChartResizers();
            emitDocChange();
              return;
            }
          }

          // 2. Balise HTML complète tapée : ex. "<h1>Titre</h1>", "<h1></h1>", "<strong>gras</strong>", "<style>...</style>"
          // (tout le texte du bloc doit être la balise : « Utilise <b>x</b> » reste du texte)
          var fullTagRegex = /^(?:<([a-zA-Z1-6]+)(?:\\s+[^>]*)?>[\\s\\S]*?<\\/\\1>|<(hr|br|img|input)[^>]*\\/?>)$/i;
          if (fullTagRegex.test(trimmed)) {
            var template = document.createElement('template');
            template.innerHTML = trimmed;
            if (template.content.childNodes.length > 0) {
              var lastChild = template.content.lastChild;
              var onlyInline = Array.prototype.every.call(template.content.childNodes, function(n) {
                return n.nodeType !== 1 || ['B', 'STRONG', 'I', 'EM', 'U', 'S', 'SPAN', 'A', 'CODE', 'MARK', 'SMALL', 'SUB', 'SUP', 'KBD', 'BR', 'IMG', 'INPUT'].indexOf(n.nodeName) !== -1;
              });
              // Balise en ligne (<strong>…) : dans le paragraphe ; bloc (<h2>…) : à la place du paragraphe
              if (onlyInline && block.nodeName !== 'DIV') {
                while (block.firstChild) block.removeChild(block.firstChild);
                block.appendChild(template.content);
              } else {
                block.replaceWith(template.content);
              }
              if (lastChild) {
                var r = document.createRange();
                r.selectNodeContents(lastChild);
                r.collapse(false);
                sel.removeAllRanges();
                sel.addRange(r);
              }
              ensureChartResizers();
            emitDocChange();
              return;
            }
          }
        }

        var styledBeforeEdit = null;
        document.addEventListener('beforeinput', function(e) {
          if (!isLiveEditEnabled) return;
          if (e.target && e.target.closest && e.target.closest('.nf-m-ed, .nf-math-menu')) return;
          var type = e.inputType || '';
          if (type !== 'historyUndo' && type !== 'historyRedo') {
            recordUndo(type === 'insertText' ? 'typing' : type.indexOf('delete') === 0 ? 'deleting' : 'edit', e.data || '');
          } else {
            // Annuler du menu contextuel : passe par notre historique
            e.preventDefault();
            if (type === 'historyUndo' ? undoHistory.undo() : undoHistory.redo()) { inkTool.refresh(); emitDocChange(); }
            return;
          }
          // Retour arrière entre ( et ) : la fermante part aussi (src/shared/autoPairs.ts)
          pendingPair = '';
          if (type === 'deleteContentBackward' || type === 'deleteContentForward') {
            var dSel = window.getSelection();
            if (dSel && dSel.rangeCount && dSel.isCollapsed) {
              var dr = dSel.getRangeAt(0);
              var cur = dr.startContainer;
              var adjMjx = null;
              if (cur && cur.nodeType === 3) {
                var cleanVal = (cur.nodeValue || '').replace(/\\u200B/g, '');
                if (!cleanVal) {
                  var cand = type === 'deleteContentBackward' ? cur.previousSibling : cur.nextSibling;
                  if (cand && cand.nodeName && cand.nodeName.toUpperCase() === 'MJX-CONTAINER') adjMjx = cand;
                } else if (type === 'deleteContentBackward' && dr.startOffset === 0) {
                  var pCand = cur.previousSibling;
                  if (pCand && pCand.nodeName && pCand.nodeName.toUpperCase() === 'MJX-CONTAINER') adjMjx = pCand;
                } else if (type === 'deleteContentForward' && dr.startOffset >= (cur.nodeValue || '').length) {
                  var nCand = cur.nextSibling;
                  if (nCand && nCand.nodeName && nCand.nodeName.toUpperCase() === 'MJX-CONTAINER') adjMjx = nCand;
                }
              } else if (cur && cur.nodeType === 1) {
                var childCand = cur.childNodes[type === 'deleteContentBackward' ? dr.startOffset - 1 : dr.startOffset];
                if (childCand && childCand.nodeType === 3 && !(childCand.nodeValue || '').replace(/\\u200B/g, '')) {
                  childCand = type === 'deleteContentBackward' ? childCand.previousSibling : childCand.nextSibling;
                }
                if (childCand && childCand.nodeName && childCand.nodeName.toUpperCase() === 'MJX-CONTAINER') adjMjx = childCand;
              }
              if (adjMjx && adjMjx.parentNode) {
                e.preventDefault();
                var par = adjMjx.parentNode;
                var nextS = adjMjx.nextSibling;
                var prevS = adjMjx.previousSibling;
                if (nextS && nextS.nodeType === 3 && !(nextS.nodeValue || '').replace(/\\u200B/g, '')) nextS.parentNode.removeChild(nextS);
                if (prevS && prevS.nodeType === 3 && !(prevS.nodeValue || '').replace(/\\u200B/g, '') && prevS !== cur) prevS.parentNode.removeChild(prevS);
                var afterCaret = docCreateCaretTarget(par, adjMjx);
                par.removeChild(adjMjx);
                if (afterCaret) {
                  var nr = document.createRange();
                  nr.setStart(afterCaret.node, afterCaret.offset);
                  nr.collapse(true);
                  dSel.removeAllRanges();
                  dSel.addRange(nr);
                }
                ensureChartResizers();
            emitDocChange();
                return;
              }
            }
          }
          if (type === 'deleteContentBackward' && previewInsert.deleteIcon()) {
            e.preventDefault();
            ensureChartResizers();
            emitDocChange();
            return;
          }
          if (!snippetSession && type === 'deleteContentBackward') autoPairs.dropClosing(document);
          // Effacer tout le texte d'une couleur (ou d'un code, d'une touche…) la garde vide, halo compris ;
          // un second effacement la retire (src/shared/previewEditing.ts)
          if (!snippetSession && /^delete(Content|Word)(Backward|Forward)$/.test(type)) {
            var targets = e.getTargetRanges ? e.getTargetRanges() : [];
            if (previewEditing.keepEmptyFormat(document, type.indexOf('Forward') !== -1, targets.length ? targets[0] : null)) {
              e.preventDefault();
              updateEditingColorOutline();
              ensureChartResizers();
            emitDocChange();
              return;
            }
          }
          // Toute saisie peut faire inventer à Chrome des <span style> (fusion de blocs, frappe sur un
          // élément stylé supprimé) : retirés après coup s'ils sont nouveaux
          styledBeforeEdit = previewEditing.snapshotStyled(document);
          if (type === 'insertText' && e.data && !snippetSession) {
            // Paires : passer la fermante déjà là, entourer la sélection, sinon fermer après la frappe
            if (autoPairs.skip(document, e.data)) {
              e.preventDefault();
              return;
            }
            if (autoPairs.surround(document, e.data)) {
              e.preventDefault();
              ensureChartResizers();
            emitDocChange();
              return;
            }
            var opensPair = autoPairs.opens(document, e.data);
            if (previewEditing.insertTextOutside(document, e.data)) {
              e.preventDefault();
              exitArmedAt = null;
              if (opensPair) autoPairs.close(document, e.data);
              ensureChartResizers();
            emitDocChange();
              checkForSnippetTrigger();
            } else if (opensPair) {
              pendingPair = e.data;
            }
            return;
          }
        }, true);

        document.addEventListener('input', function() {
          if (pendingPair) {
            autoPairs.close(document, pendingPair);
            pendingPair = '';
          }
          // Fusion de blocs par effacement : Chrome ajoute des <span style="…"> recopiant le style calculé
          if (styledBeforeEdit) {
            previewEditing.unwrapNewStyled(document, styledBeforeEdit);
            styledBeforeEdit = null;
          }
          // Couleur reprise par Entrée : dès qu'elle contient du texte, l'espace invisible qui la tenait part
          previewEditing.settleCarry(document);
          if (pendingExitNbsp) {
            var nb = pendingExitNbsp;
            var nbv = nb.nodeValue || '';
            if (!nb.parentNode || nbv.charAt(0) !== '\u00A0') {
              pendingExitNbsp = null;
            } else if (nbv.length > 1 && !/\\s/.test(nbv.charAt(1))) {
              // replaceData garde le curseur après le caractère tapé
              nb.replaceData(0, 1, ' ');
              pendingExitNbsp = null;
            }
          }
          if (snippetSession) {
            var anchor = window.getSelection() ? window.getSelection().anchorNode : null;
            var position = fieldPositionOf(anchor);
            if (position !== -1) refreshField(snippetSession.groups[position].occurrences[0].element);
            else endSessionIfCaretLeft();
          } else if (document.querySelector('[data-nf-field]')) {
            sweepStrayFields();
          }
          emitDocChange();
          checkForSnippetTrigger();
          checkForHtmlTagTransform();
        }, true);

        function docCreateCaretTarget(par, beforeEl) {
          var prev = beforeEl ? beforeEl.previousSibling : null;
          if (prev && prev.nodeType === 3) return { node: prev, offset: (prev.nodeValue || '').length };
          var next = beforeEl ? beforeEl.nextSibling : null;
          if (next && next.nodeType === 3) return { node: next, offset: 0 };
          var idx = Array.prototype.indexOf.call(par.childNodes, beforeEl);
          return { node: par, offset: Math.max(0, idx) };
        }

        function refreshPastedMath() {
          var list = document.querySelectorAll('mjx-container[data-nf-tex]');
          for (var i = 0; i < list.length; i++) {
            var el = list[i];
            if (!el.querySelector('svg')) {
              var raw = (el.getAttribute('data-nf-tex') || '').trim();
              if (!raw) continue;
              var isDisp = raw.indexOf('$$') === 0 || el.getAttribute('display') === 'true';
              var inner = raw.replace(/^\\$\\$|\\$\\$$/g, '').replace(/^\\$|\\$$/g, '');
              var id = 'm' + (++mathReqSeq);
              pendingMathRenders[id] = el;
              __nfSend({ type: 'NF_RENDER_MATH', id: id, tex: inner, display: isDisp });
            }
            if (!el.previousSibling || el.previousSibling.nodeType !== 3) {
              el.parentNode && el.parentNode.insertBefore(document.createTextNode('\\u200B'), el);
            }
            if (!el.nextSibling || el.nextSibling.nodeType !== 3) {
              el.parentNode && el.parentNode.insertBefore(document.createTextNode('\\u200B'), el.nextSibling);
            }
          }
        }

        function syncSelectedMathHighlight() {
          var allMjx = document.querySelectorAll('mjx-container[data-nf-tex]');
          var sel = window.getSelection();
          var hasSel = !!(sel && sel.rangeCount && !sel.isCollapsed && !mathEditor.isEditing());
          for (var i = 0; i < allMjx.length; i++) {
            var el = allMjx[i];
            var selected = false;
            if (hasSel && sel.containsNode) {
              try {
                selected = sel.containsNode(el, true);
              } catch (_err) {
                selected = false;
              }
            }
            if (selected) el.classList.add('nf-mjx-sel');
            else el.classList.remove('nf-mjx-sel');
          }
        }

        // Sélection à la souris sur/à travers les formules mathématiques (Chromium ne démarre pas
        // de sélection texte sur un <mjx-container contenteditable="false"> sans nœuds texte).
        var mathDrag = null;
        function pointToBoundary(x, y, dir) {
          var el = document.elementFromPoint(x, y);
          var mjx = el && el.closest ? el.closest('mjx-container[data-nf-tex]') : null;
          if (mjx && mjx.parentNode) {
            var idx = Array.prototype.indexOf.call(mjx.parentNode.childNodes, mjx);
            var rect = mjx.getBoundingClientRect();
            var after = dir ? dir === 'right' : x >= rect.left + rect.width / 2;
            return { node: mjx.parentNode, offset: after ? idx + 1 : idx };
          }
          if (document.caretRangeFromPoint) {
            var cr = document.caretRangeFromPoint(x, y);
            if (cr) return { node: cr.startContainer, offset: cr.startOffset };
          }
          return null;
        }
        document.addEventListener('mousedown', function(e) {
          if (e.button !== 0 || mathEditor.isEditing() || mathEditor.isPaletteOpen()) return;
          var t = e.target;
          if (!t || !t.closest) return;
          if (t.closest('.nf-math-menu, .nf-m-ed, #preview-snippet-menu, .nf-fmt, .canvas, figure.nf-chart')) return;
          var mjx = t.closest('mjx-container[data-nf-tex]');
          mathDrag = {
            startX: e.clientX,
            startY: e.clientY,
            startMjx: mjx,
            dragging: false
          };
        }, true);
        document.addEventListener('mousemove', function(e) {
          if (!mathDrag || !(e.buttons & 1)) {
            mathDrag = null;
            return;
          }
          var dx = e.clientX - mathDrag.startX;
          var dy = e.clientY - mathDrag.startY;
          if (!mathDrag.dragging && Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return;
          var sel = window.getSelection();
          if (!sel) return;
          if (!mathDrag.dragging && mathDrag.startMjx && mathDrag.startMjx.parentNode) {
            mathDrag.dragging = true;
            var par = mathDrag.startMjx.parentNode;
            var idx = Array.prototype.indexOf.call(par.childNodes, mathDrag.startMjx);
            var movingLeft = dx < 0 || (Math.abs(dx) <= 2 && dy < 0);
            var ar = document.createRange();
            ar.setStart(par, movingLeft ? idx + 1 : idx);
            ar.collapse(true);
            sel.removeAllRanges();
            sel.addRange(ar);
          }
          var overMjx = document.elementFromPoint(e.clientX, e.clientY);
          var targetMjx = overMjx && overMjx.closest ? overMjx.closest('mjx-container[data-nf-tex]') : null;
          if (mathDrag.dragging || targetMjx) {
            if (!sel.rangeCount || !sel.anchorNode) return;
            var dir = dx < 0 ? 'left' : 'right';
            var pt = pointToBoundary(e.clientX, e.clientY, targetMjx ? dir : null);
            if (pt && sel.extend) {
              try {
                sel.extend(pt.node, pt.offset);
                syncSelectedMathHighlight();
              } catch (_err) {}
            }
          }
        }, true);
        document.addEventListener('mouseup', function() {
          if (mathDrag && mathDrag.dragging) {
            syncSelectedMathHighlight();
          }
          mathDrag = null;
        }, true);

        function copyMathSelection(e, isCut) {
          if (mathEditor.copySelection(e, isCut)) return;
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount || sel.isCollapsed) return;
          var r = sel.getRangeAt(0);
          var ancEl = r.commonAncestorContainer.nodeType === 1
            ? r.commonAncestorContainer
            : r.commonAncestorContainer.parentElement;
          var singleMjx = ancEl && ancEl.closest ? ancEl.closest('mjx-container[data-nf-tex]') : null;
          var htmlDiv = document.createElement('div');
          var plainDiv = document.createElement('div');
          if (singleMjx) {
            var cloneSingle = singleMjx.cloneNode(true);
            cloneSingle.classList.remove('nf-mjx-sel');
            htmlDiv.appendChild(cloneSingle);
            plainDiv.textContent = singleMjx.getAttribute('data-nf-tex') || '';
          } else {
            var frag = r.cloneContents();
            var mjxList = frag.querySelectorAll ? frag.querySelectorAll('mjx-container[data-nf-tex]') : [];
            if (!mjxList || !mjxList.length) return;
            htmlDiv.appendChild(frag.cloneNode(true));
            var hMjx = htmlDiv.querySelectorAll('mjx-container.nf-mjx-sel');
            for (var h = 0; h < hMjx.length; h++) hMjx[h].classList.remove('nf-mjx-sel');
            plainDiv.appendChild(frag);
            var pMjx = plainDiv.querySelectorAll('mjx-container[data-nf-tex]');
            for (var i = 0; i < pMjx.length; i++) {
              var tex = pMjx[i].getAttribute('data-nf-tex') || '';
              pMjx[i].replaceWith(document.createTextNode(tex));
            }
          }
          var plain = (plainDiv.textContent || '').replace(/\\u200B/g, '');
          if (e.clipboardData) {
            e.preventDefault();
            e.stopPropagation();
            e.clipboardData.setData('text/html', htmlDiv.innerHTML);
            e.clipboardData.setData('text/plain', plain);
            if (isCut && isLiveEditEnabled) {
              recordUndo('deleting');
              if (singleMjx) singleMjx.remove();
              else r.deleteContents();
              syncSelectedMathHighlight();
              ensureChartResizers();
            emitDocChange();
            }
          }
        }
        document.addEventListener('copy', function(e) { copyMathSelection(e, false); }, true);
        document.addEventListener('cut', function(e) { copyMathSelection(e, true); }, true);

        document.addEventListener('paste', function(e) {
          if (!isLiveEditEnabled) return;
          recordUndo('edit');
          var text = (e.clipboardData || window.clipboardData).getData('text/plain');
          // Sans texte brut, il peut rester du HTML (image copiée d'une page) : nettoyé plus bas
          if (!text && !(e.clipboardData && e.clipboardData.getData('text/html'))) return;
          text = text || '';
          // Collage dans l'éditeur visuel de formules : parse le TeX collé en sous-éléments éditables
          if (mathEditor.isEditing()) {
            var clipHtml = e.clipboardData ? e.clipboardData.getData('text/html') : '';
            if (mathEditor.pasteContent(clipHtml, text)) {
              e.preventDefault();
              e.stopPropagation();
              ensureChartResizers();
            emitDocChange();
              return;
            }
          }
          // Collage dans un champ de snippet : texte brut, dans le champ. Le collage du navigateur
          // supprimait le champ (et sa balise colorée) avant de coller à côté.
          if (snippetSession && text && pasteIntoField(text)) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          var trimmed = text.trim();
          if (/<([a-zA-Z1-6]+)(?:\\s+[^>]*)?>[\\s\\S]*<\\/\\1>/i.test(trimmed) || /^<(div|style|pre|table|h[1-6]|p|section|article|blockquote|figure)[\\s>]/i.test(trimmed)) {
            e.preventDefault();
            var template = document.createElement('template');
            template.innerHTML = trimmed;
            var fragment = template.content;
            var sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
              previewEditing.insertFragment(document, fragment);
              ensureChartResizers();
            emitDocChange();
            }
            return;
          }
          // Collage riche (page web, Word, autre note) : structure et classes du thème gardées, styles,
          // polices et <span> d'origine retirés ; jamais dans un bloc de code (texte brut)
          var richHtml = e.clipboardData ? e.clipboardData.getData('text/html') : '';
          var pasteSel = window.getSelection();
          var pasteAnchor = pasteSel && pasteSel.anchorNode
            ? (pasteSel.anchorNode.nodeType === 1 ? pasteSel.anchorNode : pasteSel.anchorNode.parentElement)
            : null;
          if (richHtml && !(pasteAnchor && pasteAnchor.closest && pasteAnchor.closest('pre, code'))) {
            var cleaned = sanitizePastedHtml(document, richHtml);
            if ((cleaned.textContent || '').trim() || cleaned.querySelector('img, hr, table, svg, mjx-container')) {
              e.preventDefault();
              e.stopPropagation();
              previewEditing.insertFragment(document, cleaned);
              refreshPastedMath();
              ensureChartResizers();
            emitDocChange();
              return;
            }
          }
          // Texte brut sur plusieurs lignes : un paragraphe par ligne (le navigateur créait des <div>
          // et des <br>) ; dans un bloc de code, collé tel quel
          if (previewEditing.pasteText(document, text)) {
            e.preventDefault();
            e.stopPropagation();
            ensureChartResizers();
            emitDocChange();
          }
        }, true);

        document.addEventListener('keyup', function(e) {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter' || e.key === 'Tab' || e.key === 'Escape') {
            return;
          }
          checkForSnippetTrigger();
        }, true);

        document.addEventListener('selectionchange', function() {
          syncSelectedMathHighlight();
          if (snippetMenuEl && snippetMenuEl.style.display !== 'none') {
            checkForSnippetTrigger();
          }
          // Flèches ou clic hors des champs : la session de snippet se termine
          endSessionIfCaretLeft();
          if (exitArmedAt) {
            var cs = window.getSelection();
            var cr = cs && cs.rangeCount ? cs.getRangeAt(0) : null;
            if (!cr || cr.startContainer !== exitArmedAt.node || cr.startOffset !== exitArmedAt.offset) {
              previewEditing.disarm();
              exitArmedAt = null;
            }
          }
          updateEditingColorOutline();
        });

        window.addEventListener('blur', function() {
          if (activeColoredEl) {
            activeColoredEl.removeAttribute('data-nf-editing-color');
            activeColoredEl = null;
          }
        });

        document.addEventListener('pointerdown', function(e) {
          if (snippetMenuEl && !snippetMenuEl.contains(e.target)) {
            closeSnippetMenu();
          }
          // Session de snippet : clic dans un champ = ce champ ; clic ailleurs = fin, le texte reste
          if (snippetSession && !(choiceMenuEl && choiceMenuEl.contains(e.target))) {
            var position = fieldPositionOf(e.target);
            if (position === -1) endSnippetSession(false, inOuterField(e.target));
            else if (position !== snippetSession.current) {
              closeChoiceMenu();
              snippetSession.groups.forEach(function(g) {
                g.occurrences.forEach(function(o) { if (o.kind === 'text') o.element.classList.remove('nf-active'); });
              });
              snippetSession.current = position;
              snippetSession.groups[position].occurrences[0].element.classList.add('nf-active');
            }
          }
        });

        // Interaction avancée sur les graphiques : infobulle coordonnées, masquage légende, redimensionnement & menu clic droit
        var chartEditSeq = 0;
        var lastChartResizeAt = 0;
        var chartTooltipEl = null;
        var chartCtxMenuEl = null;
        if (document.head && !document.getElementById('nf-chart-ui-style')) {
          var cs = document.createElement('style');
          cs.id = 'nf-chart-ui-style';
          cs.setAttribute('data-injected-preview-helpers', 'true');
          cs.textContent = [
            'figure.nf-chart{position:relative;display:inline-block;max-width:100%;}',
            'figure.nf-chart:hover .nf-chart-legend,figure.nf-chart svg:hover .nf-chart-legend{opacity:0;pointer-events:none;}',
            '.nf-chart-resizer{position:absolute;right:6px;bottom:6px;width:14px;height:14px;border-right:2.5px solid #38bdf8;border-bottom:2.5px solid #38bdf8;border-radius:0 0 3px 0;cursor:nwse-resize;opacity:0;transition:opacity .15s;z-index:20;}',
            'figure.nf-chart:hover .nf-chart-resizer{opacity:.88;}',
            '#nf-chart-tooltip{position:fixed;z-index:9999999;pointer-events:none;background:rgba(17,24,39,0.96);color:#f8fafc;border:1px solid rgba(56,189,248,0.6);border-radius:6px;padding:3px 8px;font:600 11.5px Inter,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,0.45);display:none;white-space:nowrap;}',
            '#nf-chart-ctx-menu{position:fixed;z-index:9999999;min-width:220px;background:#18181b;color:#e4e4e7;border:1px solid rgba(255,255,255,0.16);border-radius:8px;padding:6px;box-shadow:0 14px 36px rgba(0,0,0,0.65);font:12.5px "Segoe UI",system-ui,sans-serif;user-select:none;}',
            '.nf-chart-ctx-item{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:5px;cursor:pointer;}',
            '.nf-chart-ctx-item:hover{background:rgba(56,189,248,0.16);}',
            '.nf-chart-ctx-sep{height:1px;background:rgba(255,255,255,0.1);margin:4px 0;}'
          ].join('');
          document.head.appendChild(cs);
        }
        function ensureChartResizers() {
          var figs = document.querySelectorAll('figure.nf-chart[data-nf-chart]');
          for (var i = 0; i < figs.length; i++) {
            var fg = figs[i];
            if (!fg.querySelector('.nf-chart-resizer')) {
              var rz = document.createElement('span');
              rz.className = 'nf-chart-resizer';
              rz.setAttribute('data-injected-preview-helpers', 'true');
              rz.setAttribute('contenteditable', 'false');
              rz.title = 'Glisser pour redimensionner';
              fg.appendChild(rz);
            }
          }
        }
        ensureChartResizers();
        function closeChartCtxMenu() {
          if (chartCtxMenuEl) {
            chartCtxMenuEl.remove();
            chartCtxMenuEl = null;
          }
        }
        document.addEventListener('pointerdown', function(e) {
          if (chartCtxMenuEl && !(e.target && chartCtxMenuEl.contains(e.target))) {
            closeChartCtxMenu();
          }
        }, true);
        document.addEventListener('mousemove', function(e) {
          var target = e.target;
          var ptEl = target && target.closest ? target.closest('figure.nf-chart [data-nf-tip]') : null;
          if (ptEl) {
            if (!chartTooltipEl) {
              chartTooltipEl = document.createElement('div');
              chartTooltipEl.id = 'nf-chart-tooltip';
              chartTooltipEl.setAttribute('data-injected-preview-helpers', 'true');
              document.body.appendChild(chartTooltipEl);
            }
            chartTooltipEl.textContent = ptEl.getAttribute('data-nf-tip') || '';
            chartTooltipEl.style.display = 'block';
            chartTooltipEl.style.left = Math.min(window.innerWidth - 160, e.clientX + 12) + 'px';
            chartTooltipEl.style.top = Math.max(8, e.clientY - 28) + 'px';
          } else if (chartTooltipEl) {
            chartTooltipEl.style.display = 'none';
          }
        }, true);
        document.addEventListener('mousedown', function(e) {
          if (e.button !== 0 || !isLiveEditEnabled) return;
          var rz = e.target && e.target.closest ? e.target.closest('.nf-chart-resizer') : null;
          if (!rz) return;
          var fig = rz.closest('figure.nf-chart[data-nf-chart]');
          var svg = fig ? fig.querySelector('svg') : null;
          if (!fig || !svg) return;
          e.preventDefault();
          e.stopPropagation();
          closeChartCtxMenu();
          var rect = svg.getBoundingClientRect();
          var startX = e.clientX;
          var startY = e.clientY;
          var startW = rect.width || 580;
          var startH = rect.height || 330;
          var curW = Math.round(startW);
          var curH = Math.round(startH);
          function onMove(mv) {
            curW = Math.round(Math.max(300, Math.min(1200, startW + (mv.clientX - startX))));
            curH = Math.round(Math.max(200, Math.min(800, startH + (mv.clientY - startY))));
            svg.style.maxWidth = curW + 'px';
            svg.style.width = curW + 'px';
            svg.style.height = curH + 'px';
          }
          function onUp() {
            window.removeEventListener('mousemove', onMove, true);
            window.removeEventListener('mouseup', onUp, true);
            lastChartResizeAt = Date.now();
            var id = fig.getAttribute('data-nf-chart-edit') || ('ch' + (++chartEditSeq));
            fig.setAttribute('data-nf-chart-edit', id);
            __nfSend({
              type: 'NF_RESIZE_CHART',
              chartSpec: fig.getAttribute('data-nf-chart') || '',
              editId: id,
              width: curW,
              height: curH
            });
          }
          window.addEventListener('mousemove', onMove, true);
          window.addEventListener('mouseup', onUp, true);
        }, true);
        document.addEventListener('contextmenu', function(e) {
          var fig = e.target && e.target.closest ? e.target.closest('figure.nf-chart[data-nf-chart]') : null;
          if (!fig || !isLiveEditEnabled) return;
          e.preventDefault();
          e.stopPropagation();
          closeChartCtxMenu();
          var rawSpec = fig.getAttribute('data-nf-chart') || '{}';
          var parsedSpec = {};
          try { parsedSpec = JSON.parse(rawSpec); } catch (_err) {}
          var id = fig.getAttribute('data-nf-chart-edit') || ('ch' + (++chartEditSeq));
          fig.setAttribute('data-nf-chart-edit', id);
          var menu = document.createElement('div');
          menu.id = 'nf-chart-ctx-menu';
          menu.setAttribute('data-injected-preview-helpers', 'true');
          menu.setAttribute('contenteditable', 'false');
          var toggles = [];
          if (parsedSpec.type === 'scatter') {
            toggles.push({ key: 'showMeanPoint', label: 'Point moyen G (barycentre)', def: true });
            toggles.push({ key: 'showRegression', label: 'Droite de régression', def: true });
            toggles.push({ key: 'showMeanLines', label: 'Lignes moyennes (x̄, ȳ)', def: false });
            toggles.push({ key: 'showExtrema', label: 'Extrema (Min / Max)', def: false });
          }
          toggles.push({ key: 'showLegend', label: 'Légende', def: true });
          toggles.push({ key: 'showGrid', label: 'Grille', def: true });
          toggles.push({ key: 'showValues', label: 'Valeurs sur le graphe', def: true });
          toggles.push({ key: 'showStats', label: 'Résumé statistique', def: true });
          toggles.forEach(function(item) {
            var row = document.createElement('div');
            row.className = 'nf-chart-ctx-item';
            var checked = parsedSpec[item.key] !== undefined ? !!parsedSpec[item.key] : item.def;
            row.innerHTML = '<span style="width:14px;color:#38bdf8;font-weight:700;">' + (checked ? '✓' : '') + '</span><span>' + item.label + '</span>';
            row.addEventListener('click', function() {
              parsedSpec[item.key] = !checked;
              closeChartCtxMenu();
              __nfSend({ type: 'NF_UPDATE_CHART', chartSpec: JSON.stringify(parsedSpec), editId: id });
            });
            menu.appendChild(row);
          });
          var sep = document.createElement('div');
          sep.className = 'nf-chart-ctx-sep';
          menu.appendChild(sep);
          var editRow = document.createElement('div');
          editRow.className = 'nf-chart-ctx-item';
          editRow.innerHTML = '<span style="width:14px;">✎</span><span>Ouvrir l’éditeur complet…</span>';
          editRow.addEventListener('click', function() {
            closeChartCtxMenu();
            __nfSend({ type: 'NF_OPEN_CHART', chartSpec: fig.getAttribute('data-nf-chart') || '', editId: id });
          });
          menu.appendChild(editRow);
          document.body.appendChild(menu);
          menu.style.left = Math.min(window.innerWidth - 236, Math.max(8, e.clientX)) + 'px';
          menu.style.top = Math.min(window.innerHeight - (menu.offsetHeight || 240) - 8, Math.max(8, e.clientY)) + 'px';
          chartCtxMenuEl = menu;
        }, true);
        document.addEventListener('click', function(e) {
          if (!isLiveEditEnabled) return;
          if (Date.now() - lastChartResizeAt < 250) return;
          if (e.target && e.target.closest && e.target.closest('.nf-chart-resizer, #nf-chart-ctx-menu')) return;
          var fig = e.target && e.target.closest ? e.target.closest('figure.nf-chart[data-nf-chart]') : null;
          if (!fig) return;
          e.preventDefault();
          e.stopPropagation();
          var id = fig.getAttribute('data-nf-chart-edit') || ('ch' + (++chartEditSeq));
          fig.setAttribute('data-nf-chart-edit', id);
          __nfSend({ type: 'NF_OPEN_CHART', chartSpec: fig.getAttribute('data-nf-chart') || '', editId: id });
        }, true);

        // Interception des clics sur les liens vers un document PDF (ex: cours.pdf#page=12)
        document.addEventListener('click', function(e) {
          var a = e.target && e.target.closest ? e.target.closest('a') : null;
          if (a) {
            var href = a.getAttribute('href') || '';
            if (parsePdfHref(href)) {
              e.preventDefault();
              e.stopPropagation();
              __nfSend({
                type: 'OPEN_PDF_PAGE',
                href: href
              });
              return;
            }
            // Lien web : ouvert dans le navigateur du système plutôt que dans l'aperçu
            // (pas d'antislash ici : ce script est un template literal qui les consomme)
            if (/^https?:/i.test(href.trim())) {
              e.preventDefault();
              e.stopPropagation();
              __nfSend({
                type: 'OPEN_EXTERNAL_URL',
                href: href.trim()
              });
              return;
            }
          }
        }, true);

        // Un clic dans un espace vide (marge, entre deux blocs) ne crée plus de ligne : il en ajoutait
        // sans raison et cassait les sélections commencées dans la marge.
        // En revanche, un double-clic dans un espace vide ajoute une ligne (<p><br></p>) ou un espace
        // selon la situation (entre/sous des blocs vs à droite d'une ligne).
        document.addEventListener('dblclick', function(e) {
          if (!isLiveEditEnabled || e.button !== 0) return;
          var target = e.target;
          if (!target || !document.body) return;
          if (target.closest && target.closest('[data-injected-preview-helpers], .canvas, table, pre, figure, svg, a, button, input, textarea, select, mjx-container')) return;

          var isRootSpace = (target === document.body || target === document.documentElement);
          var block = !isRootSpace && target.closest ? target.closest('p, div, h1, h2, h3, h4, h5, h6, li, blockquote, section') : null;

          // Double-clic sur une ligne de texte existante : vérifier si le clic est vraiment dans le vide horizontal à droite
          if (!isRootSpace && block && document.body.contains(block)) {
            var blockText = (block.textContent || '').replace(/\\u200B/g, '').trim();
            if (blockText.length > 0) {
              var r = document.createRange();
              r.selectNodeContents(block);
              var rects = r.getClientRects();
              var maxRight = 0;
              var maxBottom = 0;
              for (var i = 0; i < rects.length; i++) {
                if (rects[i].width > 0) {
                  if (rects[i].right > maxRight) maxRight = rects[i].right;
                  if (rects[i].bottom > maxBottom) maxBottom = rects[i].bottom;
                }
              }
              if (e.clientY <= maxBottom + 4 && e.clientX <= maxRight + 10) {
                // Double-clic sur un mot : laisser la sélection de mot normale
                return;
              }
              if (e.clientY <= maxBottom + 4 && e.clientX > maxRight + 10) {
                // Espace vide à droite d'une ligne : ajouter un espace en fin de bloc
                e.preventDefault();
                recordUndo('edit');
                var sp = document.createTextNode('\u00A0');
                block.appendChild(sp);
                var cr = document.createRange();
                cr.setStart(sp, 1);
                cr.collapse(true);
                setCaret(cr);
                ensureChartResizers();
            emitDocChange();
                return;
              }
            }
          }

          // Double-clic dans le vide vertical (entre deux blocs, sous la note, ou sur un bloc vide) : nouvelle ligne
          e.preventDefault();
          recordUndo('edit');
          var newP = document.createElement('p');
          newP.innerHTML = '<br>';
          if (!isRootSpace && block && block.parentNode && document.body.contains(block)) {
            block.parentNode.insertBefore(newP, block.nextSibling);
          } else {
            var children = document.body.children;
            var insertBeforeEl = null;
            for (var c = 0; c < children.length; c++) {
              var ch = children[c];
              if (ch.hasAttribute('data-injected-preview-helpers') || ch.tagName === 'SCRIPT' || ch.tagName === 'STYLE') continue;
              var rect = ch.getBoundingClientRect();
              if (rect.top > e.clientY) {
                insertBeforeEl = ch;
                break;
              }
            }
            if (insertBeforeEl) document.body.insertBefore(newP, insertBeforeEl);
            else document.body.appendChild(newP);
          }
          if (document.body.focus) document.body.focus({ preventScroll: true });
          var nr = document.createRange();
          nr.setStart(newP, 0);
          nr.collapse(true);
          setCaret(nr);
          emitDocChange();
        });

        function getScrollInfo() {
          var scrollY = window.scrollY || (document.documentElement ? document.documentElement.scrollTop : 0) || (document.body ? document.body.scrollTop : 0);
          var docHeight = Math.max(
            document.documentElement ? document.documentElement.scrollHeight : 0,
            document.body ? document.body.scrollHeight : 0
          );
          var maxScroll = docHeight - window.innerHeight;
          var ratio = maxScroll > 0 ? (scrollY / maxScroll) : 0;
          return { scrollY: scrollY, ratio: ratio };
        }

        // Combinaisons des raccourcis de l'app ; même règle que matchShortcut (src/shared/shortcuts.ts) :
        // Cmd vaut Ctrl, chiffres reconnus par la touche physique (AZERTY), Maj ignorée pour « + » et « - »
        var nfShortcuts = [];
        function nfNormKey(k) {
          if (k === '=') return '+';
          if (k === '_') return '-';
          return k && k.length === 1 ? k.toLowerCase() : k;
        }
        function matchNfShortcut(e) {
          var ctrl = e.ctrlKey || e.metaKey;
          var k = nfNormKey(e.key);
          for (var i = 0; i < nfShortcuts.length; i++) {
            var m = nfShortcuts[i];
            if (!m || typeof m.key !== 'string' || m.ctrlKey !== ctrl || m.altKey !== e.altKey) continue;
            if (k === m.key && m.shiftKey === e.shiftKey) return m;
            if (/^[0-9]$/.test(m.key) && (e.code === 'Digit' + m.key || e.code === 'Numpad' + m.key)) return m;
            if (m.key === '+' && (k === '+' || e.code === 'NumpadAdd')) return m;
            if (m.key === '-' && (k === '-' || e.code === 'NumpadSubtract')) return m;
          }
          return null;
        }

        // Échap et raccourcis de l'app tapés dans l'aperçu : transmis à la fenêtre
        function handleEscapeInPreview() {
          if (snippetMenuEl && snippetMenuEl.style.display !== 'none') {
            closeSnippetMenu();
            return true;
          }
          if (snippetSession) {
            endSnippetSession(sessionEndsAfterInline(), true);
            return true;
          }
          if (mathEditor && (mathEditor.isPaletteOpen() || mathEditor.isEditing())) {
            if (mathEditor.isPaletteOpen()) mathEditor.closePalette();
            else mathEditor.commit();
            if (emitTimer) flushDocChange();
            return true;
          }
          if (emitTimer) flushDocChange();
          var info = getScrollInfo();
          __nfSend({
            type: 'HTML_EXIT_FULLSCREEN',
            scrollY: info.scrollY,
            ratio: info.ratio
          });
          return false;
        }

        function handleKey(e) {
          if (e.key === 'Escape' || e.keyCode === 27) {
            e.preventDefault();
            e.stopPropagation();
            handleEscapeInPreview();
            return;
          }
          // Raccourcis de l'app (registre src/shared/shortcuts.ts, reçu par SET_SHORTCUTS) : renvoyés à la fenêtre
          var nfCombo = matchNfShortcut(e);
          if (nfCombo) {
            e.preventDefault();
            e.stopPropagation();
            if (emitTimer) flushDocChange();
            if (nfCombo.actionId === 'toggle-fullscreen') {
              var info = getScrollInfo();
              __nfSend({
                type: 'HTML_TOGGLE_FULLSCREEN',
                scrollY: info.scrollY,
                ratio: info.ratio
              });
            } else {
              __nfSend({ type: 'NF_SHORTCUT', actionId: nfCombo.actionId });
            }
          }
        }
        window.addEventListener('keydown', handleKey, true);

        // Zoom via Ctrl + Wheel / pincement de trackpad à l'intérieur du document
        window.addEventListener('wheel', function(e) {
          if (e.ctrlKey) {
            e.preventDefault();
            var zoomChange = 0;
            if (Math.abs(e.deltaY) >= 40) {
              zoomChange = e.deltaY < 0 ? 5 : -5;
            } else {
              var d = Math.round(-e.deltaY * 0.35);
              if (d === 0) d = e.deltaY < 0 ? 1 : -1;
              zoomChange = Math.max(Math.min(d, 6), -6);
            }
            __nfSend({
              type: 'REQUEST_ZOOM_CHANGE',
              zoomChange: zoomChange
            });
          }
        }, { passive: false });

        // Retour à la position enregistrée. La page n'a pas sa hauteur finale au chargement (images,
        // polices, formules, zoom) : la position est réappliquée pendant quelques instants, et rien
        // n'est rapporté à l'app entre-temps, sinon une position tronquée remplacerait la bonne.
        // Un geste de l'utilisateur (molette, clic, touche) l'arrête aussitôt.
        var RESTORE_MS = 2500;
        var restore = null;
        var restoreTimer = null;

        function restoreTop() {
          var docHeight = Math.max(
            document.documentElement ? document.documentElement.scrollHeight : 0,
            document.body ? document.body.scrollHeight : 0
          );
          var max = Math.max(0, docHeight - window.innerHeight);
          if (restore.preferRatio && restore.ratio >= 0 && max > 0) return restore.ratio * max;
          if (restore.scrollY > 0) return restore.scrollY;
          return restore.ratio > 0 ? restore.ratio * max : 0;
        }

        function applyRestore() {
          if (!restore) return;
          if (lastScrollGestureAt > restore.startedAt || Date.now() - restore.startedAt > RESTORE_MS) {
            stopRestore();
            return;
          }
          var top = restoreTop();
          if (Math.abs((window.scrollY || 0) - top) > 1) window.scrollTo({ top: top, behavior: 'instant' });
        }

        function stopRestore() {
          if (!restore) return;
          restore = null;
          clearInterval(restoreTimer);
          reportScroll();
        }

        function startRestore(scrollY, ratio, preferRatio) {
          var y = typeof scrollY === 'number' && scrollY > 0 ? scrollY : 0;
          var r = typeof ratio === 'number' && ratio > 0 ? ratio : 0;
          clearInterval(restoreTimer);
          restore = null;
          if (y === 0 && r === 0) return;
          restore = { scrollY: y, ratio: r, preferRatio: !!preferRatio, startedAt: Date.now() };
          applyRestore();
          restoreTimer = setInterval(applyRestore, 100);
        }

        startRestore(${safeScrollY}, ${safeRatio}, false);

        // Synchronisation temps réel 60fps sans délai ni saccade
        var isCodeScrolling = false;
        var codeScrollTimer = null;
        var previewRaf = null;

        var lineMap = [];
        function updateLineMap() {
          var elements = document.querySelectorAll('[data-source-line]');
          lineMap = [];
          for (var i = 0; i < elements.length; i++) {
            var l = parseInt(elements[i].getAttribute('data-source-line'), 10);
            if (!isNaN(l)) {
              var rect = elements[i].getBoundingClientRect();
              lineMap.push({ line: l, top: rect.top + window.scrollY });
            }
          }
          lineMap.sort(function(a, b) { return a.line - b.line; });
        }

        window.addEventListener('load', function() {
          updateLineMap();
          setTimeout(updateLineMap, 80);
          setTimeout(updateLineMap, 400);
        });

        // Frappe dans le code : contenu du <body> remplacé sur place, sans recharger (position, MathJax
        // déjà chargé et interface gardés). Ce n'est pas une saisie dans l'aperçu : rien n'est renvoyé.
        function applyBodyFromCode(html) {
          var body = document.body;
          if (!body) return;
          // Une formule ouverte dans l'éditeur visuel est remplacée avec le reste : l'éditeur, détaché,
          // se referme sans rien changer au prochain clic
          if (snippetSession) endSnippetSession(false);
          // Ctrl+Z dans l'aperçu revient à l'état d'avant cette modification du code
          recordUndo('edit');
          var kept = [];
          for (var c = body.firstElementChild; c; c = c.nextElementSibling) {
            if (c.matches('[data-injected-preview-helpers], #preview-snippet-menu')) kept.push(c);
          }
          // Position gardée : le nouveau contenu est d'abord plus court (images à recharger, formules à
          // redessiner), le navigateur ramenait alors la page vers le haut et cette position était retenue
          var keepY = window.scrollY || 0;
          body.innerHTML = html;
          kept.forEach(function(el) { body.appendChild(el); });
          if (keepY > 0) startRestore(keepY, 0, false);
          try { inkTool.refresh(); } catch (e) { console.error('[Aperçu] dessin', e); }
          try { ensureChartResizers(); } catch (e) { console.error('[Aperçu] graphiques', e); }
          try { codeColors.refresh(); } catch (e) { console.error('[Aperçu] couleurs du code', e); }
          updateLineMap();
          previewFind.refresh();
          var MJ = window.MathJax;
          if (MJ && typeof MJ.typesetPromise === 'function') {
            try { if (typeof MJ.typesetClear === 'function') MJ.typesetClear(); } catch (e) { console.error('[Aperçu] MathJax', e); }
            MJ.typesetPromise([body]).then(function() {
              if (window.__nfTagMath) window.__nfTagMath();
              updateLineMap();
            }).catch(function(e) { console.error('[Aperçu] MathJax', e); });
          }
        }
        window.addEventListener('resize', updateLineMap);

        // Helper pour rapporter le scroll actuel au parent
        var scrollDebounce = null;
        function reportScroll() {
          if (restore) return;
          var info = getScrollInfo();
          __nfSend({
            type: 'HTML_SCROLL_UPDATE',
            scrollY: info.scrollY,
            ratio: info.ratio
          });
        }

        // Écouter les ordres explicites de synchronisation de scroll et de zoom
        window.addEventListener('message', function(rawEvent) {
          // Seulement l'app, sous une forme connue (le script de la note peut aussi poster ici)
          if (rawEvent.source !== window.parent) return;
          var appMessage = readAppMessage(rawEvent.data);
          if (!appMessage) return;
          var event = { data: appMessage };

          if (event.data.type === 'SYNC_SCROLL_FROM_CODE') {
            if (Date.now() - lastPreviewTypeAt < 1200) return;
            stopRestore();
            isCodeScrolling = true;
            clearTimeout(codeScrollTimer);
            codeScrollTimer = setTimeout(function() {
              isCodeScrolling = false;
            }, 100);

            if (event.data.isAtTop) {
              window.scrollTo(0, 0);
              reportScroll();
              return;
            }

            var maxH = Math.max(
              document.documentElement ? document.documentElement.scrollHeight : 0,
              document.body ? document.body.scrollHeight : 0
            ) - window.innerHeight;

            if (event.data.isAtBottom) {
              window.scrollTo(0, Math.max(0, maxH));
              reportScroll();
              return;
            }

            if (lineMap.length === 0) updateLineMap();
            if (lineMap.length === 0) return;

            var targetLine = event.data.line;
            if (targetLine <= lineMap[0].line) {
              var ratio = targetLine / Math.max(1, lineMap[0].line);
              window.scrollTo(0, Math.max(0, ratio * (lineMap[0].top - 20)));
              reportScroll();
              return;
            }

            if (targetLine >= lineMap[lineMap.length - 1].line) {
              window.scrollTo(0, Math.max(0, maxH));
              reportScroll();
              return;
            }

            var low = 0;
            var high = lineMap.length - 1;
            while (low <= high) {
              var mid = (low + high) >> 1;
              if (lineMap[mid].line <= targetLine) {
                low = mid + 1;
              } else {
                high = mid - 1;
              }
            }
            var i = high;
            if (i >= 0 && i < lineMap.length - 1) {
              var segRatio = (targetLine - lineMap[i].line) / Math.max(1, (lineMap[i + 1].line - lineMap[i].line));
              var targetTop = lineMap[i].top + segRatio * (lineMap[i + 1].top - lineMap[i].top);
              window.scrollTo(0, Math.max(0, targetTop - 25));
              reportScroll();
            } else if (i >= 0) {
              window.scrollTo(0, Math.max(0, lineMap[i].top - 25));
              reportScroll();
            }
          } else if (event.data.type === 'SET_SCROLL') {
            startRestore(event.data.scrollY, event.data.ratio, event.data.preferRatio);
          } else if (event.data.type === 'NF_INSERT') {
            if (event.data.item) previewInsert.insert(event.data.item);
          } else if (event.data.type === 'NF_INSERT_DRAG') {
            if (event.data.item) previewInsert.drag(event.data.phase, event.data.x, event.data.y, event.data.item);
          } else if (event.data.type === 'NF_DRAW') {
            if (inkTool.isActive()) inkTool.stop();
            else {
              var drawCanvas = previewInsert.openCanvas();
              if (drawCanvas) {
                inkTool.start(drawCanvas);
                drawCanvas.scrollIntoView({ block: 'nearest' });
              }
            }
          } else if (event.data.type === 'NF_SHAPE_SAVED') {
            canvasEditor.shapeSaved(event.data.done === true);
          } else if (event.data.type === 'NF_CODE_TOKENS') {
            codeColors.receive(event.data.blocks);
          } else if (event.data.type === 'NF_OPEN_MATH') {
            mathEditor.openPalette();
          } else if (event.data.type === 'NF_ESCAPE_PRESSED') {
            handleEscapeInPreview();
          } else if (event.data.type === 'NF_MATH_SVG') {
            var mathTarget = pendingMathRenders[event.data.id];
            delete pendingMathRenders[event.data.id];
            if (mathTarget && mathTarget.isConnected && event.data.svg) {
              mathTarget.innerHTML = event.data.svg;
            }
          } else if (event.data.type === 'NF_INSERT_CHART') {
            recordUndo('edit');
            var tplChart = document.createElement('template');
            tplChart.innerHTML = event.data.html;
            var existingChart = event.data.editId
              ? document.querySelector('[data-nf-chart-edit="' + event.data.editId + '"]')
              : null;
            if (existingChart && tplChart.content.firstElementChild) {
              existingChart.replaceWith(tplChart.content.firstElementChild);
            } else {
              previewEditing.insertFragment(document, tplChart.content);
            }
            ensureChartResizers();
            emitDocChange();
          } else if (event.data.type === 'NF_SYNC_BODY') {
            previewSuggest.dismiss();
            applyBodyFromCode(event.data.html);
          } else if (event.data.type === 'NF_OPEN_FIND') {
            var findSel = window.getSelection();
            previewFind.open(findSel && !findSel.isCollapsed ? findSel.toString() : '');
          } else if (event.data.type === 'NF_INLINE_SUGGEST') {
            previewSuggest.receive(event.data.id, event.data.text);
          } else if (event.data.type === 'SET_SHORTCUTS') {
            nfShortcuts = Array.isArray(event.data.combos) ? event.data.combos : [];
          } else if (event.data.type === 'SET_PREVIEW_THEME') {
            // Thème de l'app : feuille d'aide retirée à l'enregistrement, la note n'est pas modifiée
            var themeStyle = document.getElementById('nf-preview-theme');
            if (!themeStyle) {
              themeStyle = document.createElement('style');
              themeStyle.id = 'nf-preview-theme';
              themeStyle.setAttribute('data-injected-preview-helpers', 'true');
              (document.head || document.documentElement).appendChild(themeStyle);
            }
            themeStyle.textContent = event.data.css || '';
          } else if (event.data.type === 'SET_HTML_ZOOM') {
            // Zoom par une feuille de style d'aide (retirée à l'enregistrement), jamais par body.style
            var z = event.data.zoom || 100;
            var zoomStyle = document.getElementById('nf-preview-zoom');
            if (!zoomStyle) {
              zoomStyle = document.createElement('style');
              zoomStyle.id = 'nf-preview-zoom';
              zoomStyle.setAttribute('data-injected-preview-helpers', 'true');
              (document.head || document.documentElement).appendChild(zoomStyle);
            }
            zoomStyle.textContent = 'body { zoom: ' + z + '% !important; margin: 0 auto !important; }';
            if (document.body) updateLineMap();
          } else if (event.data.type === 'UPDATE_PREVIEW_SNIPPETS') {
            if (Array.isArray(event.data.snippets)) {
              snippetsData = event.data.snippets;
            }
          } else if (event.data.type === 'SCROLL_TO_HEADING') {
            stopRestore();
            var targetEl = null;
            if (event.data.id) {
              targetEl = document.getElementById(event.data.id);
            }
            if (!targetEl && typeof event.data.line === 'number') {
              targetEl = document.querySelector('[data-source-line="' + event.data.line + '"]');
            }
            if (!targetEl && event.data.text) {
              var allH = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
              for (var hi = 0; hi < allH.length; hi++) {
                if (allH[hi].textContent.trim() === event.data.text.trim()) {
                  targetEl = allH[hi];
                  break;
                }
              }
            }
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
        });

        window.addEventListener('scroll', function() {
          clearTimeout(scrollDebounce);
          scrollDebounce = setTimeout(reportScroll, 40);

          // Scroll-spy: notifier le titre actif
          var allHeadings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
          var topHeadingId = null;
          var topHeadingLine = null;
          for (var k = 0; k < allHeadings.length; k++) {
            var hRect = allHeadings[k].getBoundingClientRect();
            if (hRect.top <= 140) {
              topHeadingId = allHeadings[k].id || null;
              var dl = parseInt(allHeadings[k].getAttribute('data-source-line'), 10);
              if (!isNaN(dl)) topHeadingLine = dl;
            } else {
              break;
            }
          }
          if (topHeadingId || topHeadingLine) {
            __nfSend({
              type: 'OUTLINE_ACTIVE_HEADING',
              id: topHeadingId,
              line: topHeadingLine
            });
          }

          if (isCodeScrolling) return;
          // Défilement sans geste récent dans l'aperçu (rechargement, restauration de position) :
          // on ne le transmet pas à Monaco, sinon l'éditeur remonte pendant qu'on écrit
          if (!isUserScrollIntent(Date.now(), lastScrollGestureAt)) return;

          if (previewRaf) cancelAnimationFrame(previewRaf);
          previewRaf = requestAnimationFrame(function() {
            if (isCodeScrolling) return;
            if (lineMap.length === 0) updateLineMap();

            var scrollY = window.scrollY || (document.documentElement ? document.documentElement.scrollTop : 0) || (document.body ? document.body.scrollTop : 0);
            var maxScroll = Math.max(
              document.documentElement ? document.documentElement.scrollHeight : 0,
              document.body ? document.body.scrollHeight : 0
            ) - window.innerHeight;

            var isAtTop = scrollY < 15;
            var isAtBottom = maxScroll > 0 && (maxScroll - scrollY) < 15;

            if (isAtTop) {
              __nfSend({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: 1, isAtTop: true });
              return;
            }

            var targetY = scrollY + 25;
            if (lineMap.length === 0) return;

            if (targetY <= lineMap[0].top) {
              var r = targetY / Math.max(1, lineMap[0].top);
              var line = Math.max(1, Math.round(r * lineMap[0].line));
              __nfSend({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: line });
              return;
            }

            var low = 0;
            var high = lineMap.length - 1;
            while (low <= high) {
              var mid = (low + high) >> 1;
              if (lineMap[mid].top <= targetY) {
                low = mid + 1;
              } else {
                high = mid - 1;
              }
            }
            var i = high;
            if (i >= 0 && i < lineMap.length - 1) {
              var segRatio = (targetY - lineMap[i].top) / Math.max(1, lineMap[i + 1].top - lineMap[i].top);
              var line = Math.round(lineMap[i].line + segRatio * (lineMap[i + 1].line - lineMap[i].line));
              __nfSend({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: line, isAtBottom: isAtBottom });
            } else if (i >= 0) {
              __nfSend({ type: 'SYNC_SCROLL_FROM_PREVIEW', line: lineMap[i].line, isAtBottom: isAtBottom });
            }
          });
        }, { passive: true });
      })();
    </script>
    ${mathJaxScript}
  `

  // Injecter contenteditable sur le tag <body> lui-même dans le HTML pour que l'édition soit 100% native dès le parsing
  let htmlWithBodyEditable = taggedCode
  if (/<body\b/i.test(htmlWithBodyEditable)) {
    htmlWithBodyEditable = htmlWithBodyEditable.replace(/<body([^>]*)>/i, (_match, attrs) => {
      const cleanAttrs = attrs
        .replace(/\bcontenteditable=(?:"[^"]*"|'[^']*'|\w+)/gi, '')
        .replace(/\bspellcheck=(?:"[^"]*"|'[^']*'|\w+)/gi, '')
      return `<body${cleanAttrs} contenteditable="${isEditable ? 'true' : 'false'}" spellcheck="false">`
    })
  } else {
    htmlWithBodyEditable = `<body contenteditable="${isEditable ? 'true' : 'false'}" spellcheck="false">${htmlWithBodyEditable}</body>`
  }

  const shim = previewShim(issuePreviewToken(tokenSlot))
  if (htmlWithBodyEditable.includes('</head>')) {
    return insertAtDocumentStart(
      htmlWithBodyEditable.replace('</head>', () => enhancementBundle + '</head>'),
      shim
    )
  }
  if (htmlWithBodyEditable.includes('<head>')) {
    return insertAtDocumentStart(
      htmlWithBodyEditable.replace('<head>', () => '<head>' + enhancementBundle),
      shim
    )
  }
  // Note sans <head> (fragment brut) : le shim va tout devant, jamais dans enhancementBundle
  return shim + enhancementBundle + htmlWithBodyEditable
}

/** Même texte de note, fins de ligne Windows ou non. */
const sameNoteText = (a: string, b: string): boolean =>
  a === b || a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n')

export default function CodeWorkspace({
  shortcutCombos = [],
  value,
  onChange,
  currentFilePath,
  contentFilePath = currentFilePath,
  editorMode,
  readerMode = false,
  isHtmlFullscreen: externalFullscreen,
  allNotes = [],
  zoomLevel,
  isZenMode = false,
  isTypewriterMode = false,
  isCopilotEnabled = true,
  copilotModel = 'qwen2.5:7b-instruct',
  onHighlightCode,
  snippets: externalSnippets,
  targetHeading,
  headings,
  onActiveHeadingChange
}: CodeWorkspaceProps) {
  const isHtml = currentFilePath.endsWith('.html') || currentFilePath.endsWith('.htm')
  const [debouncedSrc, setDebouncedSrc] = useState(value)
  const [splitRatio, setSplitRatio] = useState<number>(50) // percentage for left pane
  const [isDraggingSplit, setIsDraggingSplit] = useState(false)
  const [previewKey] = useState(0)
  const [internalFullscreen, setInternalFullscreen] = useState(false)
  const [isMathPaletteOpen, setIsMathPaletteOpen] = useState(false)
  const [chartModal, setChartModal] = useState<{
    open: boolean
    initialSpec?: Partial<ChartSpec> | null
    editId?: string
  }>({ open: false })

  useEffect(() => {
    const onOpenChart = (): void => {
      setChartModal({ open: true, initialSpec: null })
    }
    window.addEventListener('nf-open-chart', onOpenChart)
    return () => window.removeEventListener('nf-open-chart', onOpenChart)
  }, [])

  useEffect(() => {
    const onOpenMath = (): void => {
      if (editorModeRef.current === 'edit' || (editorModeRef.current === 'live' && editorRef.current?.hasTextFocus())) {
        setIsMathPaletteOpen(true)
      } else {
        iframeRef.current?.contentWindow?.postMessage({ type: 'NF_OPEN_MATH' }, '*')
      }
    }
    window.addEventListener('nf-open-math', onOpenMath)
    return () => window.removeEventListener('nf-open-math', onOpenMath)
  }, [])

  const insertMathInMonaco = (item: MathCatalogItem): void => {
    setIsMathPaletteOpen(false)
    const editor = editorRef.current
    if (!editor) return
    const body = item.display
      ? `$$\n${item.snippet}\n$$`
      : item.snippet.includes('$1')
        ? `$${item.snippet}$`
        : `$${item.tex.replace(/[\\$}]/g, '\\$&')}$`
    editor.focus()
    const controller = editor.getContribution('snippetController2') as
      | (monaco.editor.IEditorContribution & { insert: (template: string) => void })
      | null
    controller?.insert(body)
  }

  // Références de contrôle du modèle Monaco pour éviter toute perte de frappe
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const localEmittedValuesRef = useRef<Set<string>>(new Set())
  const lastFilePathRef = useRef<string>(currentFilePath)
  // Chemin courant pour les snippets de Monaco (${NOTES_THEME}), lu au moment de l'insertion
  const currentFilePathRef = useRef<string>(currentFilePath)
  currentFilePathRef.current = currentFilePath
  const contentFilePathRef = useRef<string | null>(contentFilePath)
  contentFilePathRef.current = contentFilePath
  // Note dont vient le contenu retenu pour l'aperçu, et note pour laquelle l'aperçu affiché a été construit
  const debouncedFileRef = useRef<string | null>(contentFilePath)
  const srcDocFileRef = useRef<string | null>(null)
  const [debouncedVersion, setDebouncedVersion] = useState(0)

  // État et références pour l'Aperçu Interactif Obsidian (écriture directe de texte/code et snippets dans le preview)
  const isLivePreviewEditable = !readerMode
  const lastEmittedPreviewHtmlRef = useRef<string>('')
  const lastMemoizedSrcDocRef = useRef<string>('')
  const lastPreviewMutationTimeRef = useRef<number>(0)
  const previewPendingSinceRef = useRef<number | null>(null)
  const wasCodeOnlyRef = useRef<boolean>(editorMode === 'edit')
  const isSyncingToMonacoRef = useRef<boolean>(false)
  // Jetons de cet aperçu gardés à part de ceux des autres (plein écran, autre CodeWorkspace)
  const previewTokenSlot = 'workspace-' + useId()
  // Aperçu en retard sur le code : le texte d'où vient le document affiché (renderedSourceRef : celui
  // du dernier rendu, ou la dernière saisie acceptée de l'aperçu) comparé au texte actuel de la note.
  // Une saisie dans un aperçu en retard renverrait l'ancienne version de la note et effacerait ce qui
  // vient d'être écrit dans le code : elle est refusée et l'aperçu rechargé avec le contenu à jour.
  // (Un compteur de frappes, essayé avant, comptait aussi les recopies faites par l'app et les fins de
  // ligne Windows : l'aperçu se croyait en retard et refusait chaque lettre.)
  const renderedSourceRef = useRef<string | null>(null)
  // Mise à jour sur place (previewSync.ts) : texte du dernier rendu complet (son <head>, MathJax
  // chargé ou non), document que l'iframe a fini de charger, et <body> à envoyer après le rendu
  const loadedSourceRef = useRef<string | null>(null)
  const loadedFrameDocRef = useRef<string | null>(null)
  const pendingBodySyncRef = useRef<string | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  const pendingPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestNoteText = (): string => {
    const editor = editorRef.current
    return editor ? editor.getValue() : valueRef.current
  }
  const isPreviewBehindCode = (): boolean =>
    renderedSourceRef.current !== null && !sameNoteText(renderedSourceRef.current, latestNoteText())
  const flushPreviewNow = (): void => {
    if (pendingPreviewTimerRef.current !== null) {
      clearTimeout(pendingPreviewTimerRef.current)
      pendingPreviewTimerRef.current = null
    }
    lastPreviewMutationTimeRef.current = 0
    lastEmittedPreviewHtmlRef.current = ''
    previewPendingSinceRef.current = null
    debouncedFileRef.current = contentFilePathRef.current
    setDebouncedSrc(latestNoteText().replace(/\r\n/g, '\n'))
    setDebouncedVersion((v) => v + 1)
  }

  // Références pour le Copilote IA inline
  const isCopilotEnabledRef = useRef(isCopilotEnabled)
  isCopilotEnabledRef.current = isCopilotEnabled
  const copilotModelRef = useRef(copilotModel)
  copilotModelRef.current = copilotModel

  useEffect(() => {
    const cleanup = registerInlineCopilot(isCopilotEnabledRef, copilotModelRef)
    let extCleanup: (() => void) | null = null
    let disposed = false

    const loadExts = async (): Promise<void> => {
      try {
        if (!window.api?.listExtensions) return
        const list = await window.api.listExtensions()
        if (disposed) return
        if (extCleanup) extCleanup()
        extCleanup = registerVscodeExtensionContributions(list)
      } catch {
        // ignore extension load failure
      }
    }
    void loadExts()
    const onExtsChanged = (): void => {
      void loadExts()
    }
    const onMonacoTheme = (e: Event): void => {
      const themeId = (e as CustomEvent<string>).detail
      if (themeId && monacoRef.current) {
        try {
          monacoRef.current.editor.setTheme(themeId)
        } catch {
          // ignore invalid theme
        }
      }
    }
    window.addEventListener('nf-extensions-changed', onExtsChanged)
    window.addEventListener('nf-monaco-theme', onMonacoTheme)

    return () => {
      disposed = true
      cleanup()
      if (extCleanup) extCleanup()
      window.removeEventListener('nf-extensions-changed', onExtsChanged)
      window.removeEventListener('nf-monaco-theme', onMonacoTheme)
    }
  }, [])

  const isFullscreen = externalFullscreen !== undefined ? externalFullscreen : internalFullscreen

  // Ctrl+F tapé hors de l'aperçu (curseur ni dans le code ni dans un champ) : recherche de l'aperçu.
  // Dans le code, Monaco garde la sienne ; en plein écran, c'est App qui relaie vers son iframe.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
      if (isFullscreen || editorMode === 'edit' || !isHtml) return
      if (editorRef.current?.hasTextFocus()) return
      const active = document.activeElement
      if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.nodeName)) return
      const frame = iframeRef.current
      if (!frame?.contentWindow) return
      e.preventDefault()
      frame.focus()
      frame.contentWindow.postMessage({ type: 'NF_OPEN_FIND' }, '*')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isFullscreen, editorMode, isHtml])
  const insertBar = useInsertBar()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const monacoRef = useRef<typeof import('monaco-editor') | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Suivi en temps réel de la position de scroll de l'aperçu pour figer l'affichage lors des modifications de code
  const activePreviewScrollYRef = useRef<number>(0)
  const activePreviewRatioRef = useRef<number>(0)

  useEffect(() => {
    activePreviewScrollYRef.current = 0
    activePreviewRatioRef.current = 0
    try {
      const saved = localStorage.getItem('html_scroll_' + currentFilePath)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (typeof parsed.scrollY === 'number') activePreviewScrollYRef.current = parsed.scrollY
        if (typeof parsed.ratio === 'number') activePreviewRatioRef.current = parsed.ratio
      }
    } catch (err) {
      console.debug('[Aperçu]', err)
    }
  }, [currentFilePath])

  const [snippets, setSnippets] = useState<Snippet[]>(
    externalSnippets && externalSnippets.length > 0
      ? externalSnippets
      : (defaultSnippetsJson.snippets as Snippet[]) || []
  )

  useEffect(() => {
    if (externalSnippets && externalSnippets.length > 0) {
      setSnippets(externalSnippets)
    }
  }, [externalSnippets])

  useEffect(() => {
    const fetchSnippets = async () => {
      try {
        if (window.api?.getSnippets) {
          const res = await window.api.getSnippets()
          if (res && Array.isArray(res.snippets) && res.snippets.length > 0) {
            setSnippets(res.snippets)
          }
        }
      } catch (err) {
        console.error('Failed to load snippets in CodeWorkspace:', err)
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

  useEffect(() => {
    if (snippets.length === 0) return
    const cleanup = registerEnhancedCompletions(snippets, () => currentFilePathRef.current)
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'UPDATE_PREVIEW_SNIPPETS',
          snippets
        },
        '*'
      )
    }
    return () => cleanup()
  }, [snippets])

  // Synchronisation du mode d'édition et verrouillage anti-rebond de défilement split
  const editorModeRef = useRef(editorMode)
  useEffect(() => {
    editorModeRef.current = editorMode
  }, [editorMode])

  const isScrollingFromPreviewRef = useRef(false)
  const previewScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isScrollingFromCodeRef = useRef(false)
  // Geste de souris dans Monaco (sélection) : voir isCodePointerActive
  const codePointerPressedRef = useRef(false)
  const lastCodePointerAtRef = useRef(0)
  const codeScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Synchronisation du contenu Monaco lors des changements de fichier ou mises à jour externes
  useEffect(() => {
    // Si l'utilisateur change de fichier, charger immédiatement le nouveau contenu
    if (lastFilePathRef.current !== currentFilePath) {
      lastFilePathRef.current = currentFilePath
      localEmittedValuesRef.current.clear()
      // Le gel de l'aperçu pendant une saisie ne vaut que pour la note où l'on écrivait
      lastPreviewMutationTimeRef.current = 0
      lastEmittedPreviewHtmlRef.current = ''
      if (editorRef.current) {
        if (editorRef.current.getValue() !== value) {
          editorRef.current.setValue(value)
        }
      }
      return
    }

    // Si cette valeur a été émise par la frappe dans Monaco lui-même, NE PAS écraser !
    if (localEmittedValuesRef.current.has(value)) {
      localEmittedValuesRef.current.delete(value)
      return
    }

    if (editorRef.current) {
      const cur = editorRef.current.getValue()
      // Si Monaco contient déjà exactement cette valeur, ne rien faire
      if (cur === value) {
        return
      }

      // Si l'utilisateur est activement en train de taper dans Monaco, ne jamais écraser sa frappe
      if (editorRef.current.hasTextFocus()) {
        return
      }

      // Vraie mise à jour externe (ex: revert, import externe)
      const selection = editorRef.current.getSelection()
      editorRef.current.setValue(value)
      if (selection) editorRef.current.setSelection(selection)
    }
  }, [value, currentFilePath])

  // Fin d'un geste de souris commencé dans Monaco, même relâché hors de l'éditeur
  useEffect(() => {
    const handleMouseUp = (): void => {
      if (!codePointerPressedRef.current) return
      codePointerPressedRef.current = false
      lastCodePointerAtRef.current = Date.now()
    }
    window.addEventListener('mouseup', handleMouseUp)
    return () => window.removeEventListener('mouseup', handleMouseUp)
  }, [])

  // Debounce iframe updates for smooth typing (uniquement si le preview est visible).
  // Le contenu retenu est rattaché à la note dont il vient (debouncedFileRef).
  // Le délai est plafonné depuis la première frappe non affichée : une frappe continue s'affiche
  // quand même. En revenant du mode Code seul, l'aperçu est mis à jour tout de suite.
  useEffect(() => {
    if (editorMode === 'preview') {
      editorRef.current = null
    }
    if (editorMode === 'edit') {
      wasCodeOnlyRef.current = true
      // L'iframe est retirée en mode Code seul : en revenant, elle est neuve et doit recevoir le
      // contenu actuel, pas le srcDoc gelé pendant la dernière saisie dans l'aperçu
      lastMemoizedSrcDocRef.current = ''
      lastEmittedPreviewHtmlRef.current = ''
      lastPreviewMutationTimeRef.current = 0
      return
    }
    if (!wasCodeOnlyRef.current && lastEmittedPreviewHtmlRef.current && value === lastEmittedPreviewHtmlRef.current) {
      return
    }
    const now = Date.now()
    if (previewPendingSinceRef.current === null) previewPendingSinceRef.current = now
    const delay = wasCodeOnlyRef.current
      ? 0
      : previewRefreshDelay(value.length, now - previewPendingSinceRef.current)
    wasCodeOnlyRef.current = false
    const sourceFile = contentFilePath
    const handler = setTimeout(() => {
      pendingPreviewTimerRef.current = null
      previewPendingSinceRef.current = null
      debouncedFileRef.current = sourceFile
      setDebouncedSrc(value)
      setDebouncedVersion((v) => v + 1)
    }, delay)
    pendingPreviewTimerRef.current = handler
    return () => {
      clearTimeout(handler)
      if (pendingPreviewTimerRef.current === handler) pendingPreviewTimerRef.current = null
    }
  }, [value, editorMode, contentFilePath])

  // Contenu d'une note qu'on vient d'ouvrir : aperçu tout de suite, sans attendre le délai de frappe
  useEffect(() => {
    if (!contentFilePath || contentFilePath !== currentFilePath) return
    debouncedFileRef.current = contentFilePath
    setDebouncedSrc(value)
    setDebouncedVersion((v) => v + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement à l'arrivée d'un nouveau contenu
  }, [contentFilePath])

  // Handle split resize drag
  useEffect(() => {
    if (!isDraggingSplit) return

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      const newRatio = ((e.clientX - rect.left) / rect.width) * 100
      if (newRatio > 20 && newRatio < 80) {
        setSplitRatio(newRatio)
      }
    }

    const handleMouseUp = () => {
      setIsDraggingSplit(false)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDraggingSplit])

  // Échap ne quitte ici que le plein écran interne, sans jamais basculer. Le plein écran externe est
  // quitté par App (exitRenderFullscreen) : Échap y arrive par trois chemins (IPC du main, keydown,
  // message de l'iframe) et une bascule passée après la sortie le rouvrait.
  useEffect(() => {
    if (!isFullscreen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInternalFullscreen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isFullscreen])

  // Listen for messages from inside the iframe (like Esc press or trigger fullscreen)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Seulement une iframe d'aperçu de la fenêtre, sous une forme du protocole (utils/previewMessages.ts)
      const received = receivePreviewMessage(event, { allowSelf: true })
      if (!received) return
      const { message, frame } = received
      const ownFrame = !!frame && !!iframeRef.current && frame === iframeRef.current
      if (message.type === 'HTML_EXIT_FULLSCREEN') {
        // Notre aperçu, l'aperçu plein écran de la même note, ou Échap dans Monaco (sans position)
        if (frame && !ownFrame && !frameShowsFile(frame, currentFilePath)) return
        if (message.ratio !== undefined && message.scrollY !== undefined) {
          activePreviewScrollYRef.current = message.scrollY
          activePreviewRatioRef.current = message.ratio
          if (currentFilePath) {
            try {
              localStorage.setItem(
                'html_scroll_' + currentFilePath,
                JSON.stringify({ scrollY: message.scrollY, ratio: message.ratio })
              )
            } catch (err) {
              console.debug('[Aperçu]', err)
            }
          }
        }
        // App écoute le même message et quitte le plein écran externe (pas de bascule ici)
        setInternalFullscreen(false)
        return
      }
      // Tout le reste : seulement notre iframe
      if (!ownFrame) return
      if (message.type === 'OPEN_EXTERNAL_URL') {
        window.api.openExternalUrl(message.href).catch((err: unknown) => {
          notifyApiError('Ouverture du lien', err)
        })
      } else if (message.type === 'HTML_SCROLL_UPDATE' && currentFilePath) {
        // Seulement si elle affiche cette note : sinon la position de la note précédente remplacerait
        // celle de la note ouverte
        if (
          !previewMatchesNote({
            previewFile: srcDocFileRef.current,
            currentFile: currentFilePathRef.current,
            contentFile: contentFilePathRef.current
          })
        ) {
          return
        }
        activePreviewScrollYRef.current = message.scrollY
        activePreviewRatioRef.current = message.ratio
        try {
          localStorage.setItem(
            'html_scroll_' + currentFilePath,
            JSON.stringify({ scrollY: message.scrollY, ratio: message.ratio })
          )
        } catch (err) {
          console.debug('[Aperçu]', err)
        }
      } else if (message.type === 'SYNC_SCROLL_FROM_PREVIEW') {
        if (editorModeRef.current !== 'live') return
        if (isScrollingFromCodeRef.current) return
        if (!editorRef.current) return
        if (
          isCodePointerActive(
            Date.now(),
            codePointerPressedRef.current,
            lastCodePointerAtRef.current
          )
        ) {
          return
        }

        isScrollingFromPreviewRef.current = true
        if (previewScrollTimeoutRef.current) clearTimeout(previewScrollTimeoutRef.current)
        previewScrollTimeoutRef.current = setTimeout(() => {
          isScrollingFromPreviewRef.current = false
        }, 100)

        const targetLine = message.line
        if (message.isAtTop) {
          editorRef.current.setScrollTop(0)
        } else if (message.isAtBottom) {
          editorRef.current.setScrollTop(editorRef.current.getScrollHeight())
        } else if (targetLine > 0) {
          const top = editorRef.current.getTopForLineNumber(targetLine)
          editorRef.current.setScrollTop(Math.max(0, top - 15))
        }
      } else if (message.type === 'PREVIEW_DOC_MUTATED') {
        // Seulement si elle affiche la note ouverte (sinon le HTML d'une autre note serait enregistré
        // dans celle-ci)
        if (
          !previewMatchesNote({
            previewFile: srcDocFileRef.current,
            currentFile: currentFilePathRef.current,
            contentFile: contentFilePathRef.current
          })
        ) {
          return
        }
        // Aperçu rendu avant la dernière frappe dans le code : sa version de la note est ancienne,
        // l'enregistrer effacerait ce qui vient d'être tapé dans le code. Rechargé avec le contenu à jour.
        if (isPreviewBehindCode()) {
          console.warn('[Aperçu] saisie ignorée : aperçu en retard sur le code, rechargement')
          flushPreviewNow()
          return
        }
        const newHtml = message.html.replace(/\r\n/g, '\n')
        // Le document de l'aperçu est maintenant cette version (base de la comparaison avec le code)
        renderedSourceRef.current = newHtml

        if (newHtml !== lastEmittedPreviewHtmlRef.current) {
          lastEmittedPreviewHtmlRef.current = newHtml
          lastPreviewMutationTimeRef.current = Date.now()
          localEmittedValuesRef.current.add(newHtml)
          setDebouncedSrc(newHtml)
          onChange(newHtml)

          // Mettre à jour le modèle Monaco en arrière-plan sans perturber la sélection ni créer de boucle
          if (editorRef.current && editorRef.current.getValue() !== newHtml) {
            const model = editorRef.current.getModel()
            if (model) {
              isSyncingToMonacoRef.current = true
              // Le texte entier est remplacé : sans ça, le curseur de Monaco partait à la fin
              const selection = editorRef.current.getSelection()
              try {
                editorRef.current.executeEdits('preview-live-sync', [
                  {
                    range: model.getFullModelRange(),
                    text: newHtml,
                    forceMoveMarkers: true
                  }
                ])
                if (selection) editorRef.current.setSelection(selection)
              } finally {
                setTimeout(() => {
                  isSyncingToMonacoRef.current = false
                }, 60)
              }
            }
          }
        }
        // Plus de normalisation automatique (inactivité, blur) : seul Shift+Alt+F reformate la note
      } else if (message.type === 'OUTLINE_ACTIVE_HEADING') {
        if (onActiveHeadingChange) {
          const activeKey = message.id || (message.line ? String(message.line) : null)
          if (activeKey) onActiveHeadingChange(activeKey)
        }
      } else if (message.type === 'NF_RENDER_MATH') {
        void renderSingleTexToSvg(message.tex, message.display).then((svg) => {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'NF_MATH_SVG', id: message.id, svg },
            '*'
          )
        })
      } else if (message.type === 'NF_OPEN_CHART') {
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
        setChartModal({ open: true, initialSpec: parsedSpec, editId: message.editId })
      } else if (message.type === 'NF_INLINE_REQUEST') {
        void answerPreviewInlineRequest(
          iframeRef.current?.contentWindow,
          message,
          isCopilotEnabledRef.current
        )
      } else if (message.type === 'NF_RESIZE_CHART') {
        try {
          const parsed = JSON.parse(message.chartSpec) as ChartSpec
          const html = renderChartFigureHtml({
            ...parsed,
            width: message.width,
            height: message.height
          })
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'NF_INSERT_CHART', html, editId: message.editId },
            '*'
          )
        } catch {
          // ignore malformed chart spec
        }
      } else if (message.type === 'NF_UPDATE_CHART') {
        try {
          const parsed = JSON.parse(message.chartSpec) as ChartSpec
          const html = renderChartFigureHtml(parsed)
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'NF_INSERT_CHART', html, editId: message.editId },
            '*'
          )
        } catch {
          // ignore malformed chart spec
        }
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [currentFilePath, onActiveHeadingChange])

  // Navigation ciblée depuis le plan (Outline)
  useEffect(() => {
    if (!targetHeading) return

    if (editorRef.current && typeof targetHeading.line === 'number' && targetHeading.line > 0) {
      editorRef.current.revealLineInCenter(targetHeading.line)
      editorRef.current.setPosition({ lineNumber: targetHeading.line, column: 1 })
      editorRef.current.focus()
    }

    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'SCROLL_TO_HEADING',
          id: targetHeading.id,
          line: targetHeading.line,
          text: targetHeading.text
        },
        '*'
      )
    }
  }, [targetHeading])

  // Scroll-spy dans l'éditeur Monaco
  useEffect(() => {
    if (!editorRef.current || !headings || headings.length === 0 || !onActiveHeadingChange) return

    const disposable = editorRef.current.onDidScrollChange(() => {
      if (!editorRef.current || isScrollingFromPreviewRef.current) return
      const visibleRanges = editorRef.current.getVisibleRanges()
      if (!visibleRanges || visibleRanges.length === 0) return
      const topVisibleLine = visibleRanges[0].startLineNumber

      let active: OutlineHeading | null = null
      for (const h of headings) {
        if (h.line <= topVisibleLine + 1) {
          active = h
        } else {
          break
        }
      }
      if (active) {
        onActiveHeadingChange(active.id || String(active.line))
      }
    })

    return () => disposable.dispose()
  }, [headings, onActiveHeadingChange])

  // Synchronisation instantanée du scroll quand on quitte le plein écran (0ms de latence)
  const prevFullscreenRef = useRef(isFullscreen)
  useEffect(() => {
    if (prevFullscreenRef.current && !isFullscreen && isHtml) {
      const syncScroll = () => {
        try {
          const saved = localStorage.getItem('html_scroll_' + currentFilePath)
          if (saved && iframeRef.current?.contentWindow) {
            const { ratio, scrollY } = JSON.parse(saved)
            iframeRef.current.contentWindow.postMessage(
              {
                type: 'SET_SCROLL',
                ratio,
                scrollY,
                preferRatio: true
              },
              '*'
            )
          }
        } catch (err) {
          console.debug('[Aperçu]', err)
        }
      }
      syncScroll()
    }
    prevFullscreenRef.current = isFullscreen
  }, [isFullscreen, currentFilePath, isHtml])

  const handleIframeLoad = () => {
    // Le document chargé est celui du dernier rendu complet : les mises à jour sur place sont possibles
    loadedFrameDocRef.current = lastMemoizedSrcDocRef.current
    try {
      // contenteditable et spellcheck sont déjà posés sur le <body> par prepareHtmlPreview : l'app ne
      // touche plus au document de l'aperçu (chantier 3b-2)
      let scrollY = activePreviewScrollYRef.current
      let ratio = activePreviewRatioRef.current
      if ((!scrollY || scrollY === 0) && currentFilePath) {
        const saved = localStorage.getItem('html_scroll_' + currentFilePath)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (typeof parsed.scrollY === 'number') scrollY = parsed.scrollY
          if (typeof parsed.ratio === 'number') ratio = parsed.ratio
        }
      }

      const applyScroll = () => {
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            {
              type: 'SET_SCROLL',
              scrollY,
              ratio
            },
            '*'
          )
        }
      }

      // Une seule demande : l'aperçu la réapplique lui-même tant que sa hauteur évolue
      applyScroll()
      iframeRef.current?.contentWindow?.postMessage(previewThemeMessage(), '*')
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'SET_SHORTCUTS', combos: shortcutCombosRef.current },
        '*'
      )

      if (iframeRef.current?.contentWindow && zoomLevel) {
        iframeRef.current.contentWindow.postMessage(
          {
            type: 'SET_HTML_ZOOM',
            zoom: zoomLevel
          },
          '*'
        )
      }
    } catch (err) {
      console.debug('[Aperçu]', err)
    }
  }

  // Raccourcis modifiés dans les Paramètres : l'aperçu ouvert les reçoit tout de suite
  const shortcutCombosRef = useRef(shortcutCombos)
  shortcutCombosRef.current = shortcutCombos
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'SET_SHORTCUTS', combos: shortcutCombos },
      '*'
    )
  }, [shortcutCombos])

  // Changement de thème : Monaco et l'aperçu suivent sans recharger
  useEffect(() => {
    const handleThemeChange = (): void => {
      monacoRef.current?.editor.defineTheme(MONACO_THEME, monacoThemeData())
      monacoRef.current?.editor.setTheme(MONACO_THEME)
      iframeRef.current?.contentWindow?.postMessage(previewThemeMessage(), '*')
    }
    window.addEventListener(APP_THEME_EVENT, handleThemeChange)
    return () => window.removeEventListener(APP_THEME_EVENT, handleThemeChange)
  }, [])

  // Appliquer le zoom à l'iframe dès que zoomLevel change
  useEffect(() => {
    if (iframeRef.current?.contentWindow && zoomLevel) {
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'SET_HTML_ZOOM',
          zoom: zoomLevel
        },
        '*'
      )
    }
  }, [zoomLevel])

  const memoizedSrcDoc = useMemo(() => {
    if (!isHtml) return debouncedSrc

    // Contenu d'une autre note (chargement en cours, délai de frappe) : écran neutre, jamais éditable
    if (debouncedFileRef.current !== currentFilePath || contentFilePath !== currentFilePath) {
      srcDocFileRef.current = null
      return PREVIEW_LOADING_SRCDOC
    }

    // Si la modification provient directement de l'aperçu interactif (dernières 3 secondes ou HTML équivalent),
    // figer strictement le srcDoc actuel pour ne jamais recharger l'iframe pendant que l'utilisateur tape
    const isRecentlyEditedInPreview = Date.now() - lastPreviewMutationTimeRef.current < 3000
    if (
      lastMemoizedSrcDocRef.current &&
      srcDocFileRef.current === currentFilePath &&
      (isRecentlyEditedInPreview ||
        (lastEmittedPreviewHtmlRef.current && debouncedSrc === lastEmittedPreviewHtmlRef.current))
    ) {
      return lastMemoizedSrcDocRef.current
    }

    // Même note, document chargé : on met à jour le <body> sur place au lieu de recharger (voir
    // src/shared/previewSync.ts). Le message part après le rendu (effet plus bas).
    if (
      lastMemoizedSrcDocRef.current &&
      srcDocFileRef.current === currentFilePath &&
      loadedFrameDocRef.current === lastMemoizedSrcDocRef.current &&
      loadedSourceRef.current !== null
    ) {
      // Rien de nouveau : on ne touche pas au document (le curseur de l'aperçu serait perdu)
      const shown = renderedSourceRef.current
      if (shown !== null && sameNoteText(shown, debouncedSrc)) {
        return lastMemoizedSrcDocRef.current
      }
      const sync = decidePreviewSync(loadedSourceRef.current, debouncedSrc, injectSourceLines)
      if (sync.kind === 'patch') {
        pendingBodySyncRef.current = sync.body
        renderedSourceRef.current = debouncedSrc
        return lastMemoizedSrcDocRef.current
      }
    }

    let savedRatio = activePreviewRatioRef.current || 0
    let savedScrollY = activePreviewScrollYRef.current || 0
    try {
      const saved = localStorage.getItem('html_scroll_' + currentFilePath)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (!savedScrollY && typeof parsed.scrollY === 'number') savedScrollY = parsed.scrollY
        if (!savedRatio && typeof parsed.ratio === 'number') savedRatio = parsed.ratio
      }
    } catch (err) {
      console.debug('[Aperçu]', err)
    }
    const prepared = prepareHtmlPreview(
      debouncedSrc,
      savedRatio,
      savedScrollY,
      snippets,
      isLivePreviewEditable,
      currentFilePath,
      previewTokenSlot
    )
    renderedSourceRef.current = debouncedSrc
    loadedSourceRef.current = debouncedSrc
    pendingBodySyncRef.current = null
    lastMemoizedSrcDocRef.current = prepared
    srcDocFileRef.current = currentFilePath
    return prepared
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debouncedVersion porte debouncedFileRef
  }, [
    debouncedSrc,
    debouncedVersion,
    currentFilePath,
    contentFilePath,
    isHtml,
    snippets,
    isLivePreviewEditable
  ])

  // Mise à jour sur place décidée par le rendu : envoyée à l'aperçu une fois le rendu fait
  useEffect(() => {
    const body = pendingBodySyncRef.current
    if (body === null) return
    pendingBodySyncRef.current = null
    iframeRef.current?.contentWindow?.postMessage({ type: 'NF_SYNC_BODY', html: body }, '*')
  }, [memoizedSrcDoc, debouncedVersion, debouncedSrc])

  // Barre d'insertion : dans le code s'il a le curseur (ou s'il est seul affiché), sinon dans l'aperçu
  const insertInCode = (item: InsertItem): boolean => {
    const editor = editorRef.current
    if (!editor || editorMode === 'preview') return false
    if (editorMode === 'live' && !editor.hasTextFocus()) return false
    let body: string
    if (item.kind === 'snippet') {
      const snippet = findInsertSnippet(item.prefix, snippets)
      if (!snippet) return false
      body = resolveNotesThemeVariable(getSnippetBodyText(snippet.body), currentFilePath)
    } else if (item.kind === 'math') {
      body = item.snippet.includes('$1')
        ? `$${item.snippet}$`
        : `$${item.tex.replace(/[\\$}]/g, '\\$&')}$`
    } else {
      // Texte littéral : les signes propres aux snippets de Monaco sont échappés
      body = item.html.replace(/[\\$}]/g, '\\$&')
    }
    editor.focus()
    const controller = editor.getContribution('snippetController2') as
      | (monaco.editor.IEditorContribution & { insert: (template: string) => void })
      | null
    if (!controller) return false
    controller.insert(body)
    return true
  }

  return (
    <InsertFrame
      open={insertBar.open && isHtml && !isZenMode && !isFullscreen && !readerMode}
      layout={insertBar.layout}
      getFrame={() => (editorMode === 'edit' ? null : iframeRef.current)}
      insertInCode={insertInCode}
      onHide={() => setInsertBarOpen(false)}
      snippets={snippets}
      notes={allNotes}
      currentFile={currentFilePath}
      currentContent={value}
    >
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flex: 1,
        height: '100%',
        width: '100%',
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#0f0f11',
        justifyContent: isZenMode && editorMode === 'edit' ? 'center' : undefined
      }}
    >
      {/* LEFT PANE: Monaco Code Editor */}
      {(editorMode === 'edit' || editorMode === 'live') && (
        <div
          style={{
            width: editorMode === 'live' ? `${splitRatio}%` : '100%',
            maxWidth: isZenMode && editorMode === 'edit' ? '920px' : '100%',
            margin: isZenMode && editorMode === 'edit' ? '0 auto' : undefined,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            backgroundColor: '#121214',
            borderRight: editorMode === 'live' ? '1px solid rgba(255,255,255,0.08)' : 'none',
            boxShadow: isZenMode && editorMode === 'edit' ? '0 0 50px rgba(0,0,0,0.6)' : 'none'
          }}
        >
          {/* Monaco Editor Container - Pleine hauteur, épuré sans sous-barre */}
          <div style={{ flex: 1, height: '100%', position: 'relative', overflow: 'hidden' }}>
            <Editor
              height="100%"
              language={isHtml ? 'html' : 'markdown'}
              defaultValue={value}
              theme={MONACO_THEME}
              beforeMount={(monaco) => {
                monacoRef.current = monaco
                monaco.editor.defineTheme(MONACO_THEME, monacoThemeData())
              }}
              onMount={(editor) => {
                editorRef.current = editor
                if (editor.getValue() !== value) {
                  isSyncingToMonacoRef.current = true
                  try {
                    editor.setValue(value)
                  } finally {
                    setTimeout(() => {
                      isSyncingToMonacoRef.current = false
                    }, 60)
                  }
                }
                try {
                  const savedScroll = localStorage.getItem('monaco_scroll_' + currentFilePath)
                  if (savedScroll) {
                    const top = parseFloat(savedScroll)
                    if (!isNaN(top) && top > 0) {
                      setTimeout(() => editor.setScrollTop(top), 60)
                    }
                  }
                } catch (err) {
                  console.debug('[Aperçu]', err)
                }
                editor.onDidScrollChange((e) => {
                  try {
                    localStorage.setItem('monaco_scroll_' + currentFilePath, String(e.scrollTop))
                  } catch (err) {
                    console.debug('[Aperçu]', err)
                  }

                  if (editorModeRef.current !== 'live') return
                  if (isScrollingFromPreviewRef.current || isSyncingToMonacoRef.current) return

                  isScrollingFromCodeRef.current = true
                  if (codeScrollTimeoutRef.current) clearTimeout(codeScrollTimeoutRef.current)
                  codeScrollTimeoutRef.current = setTimeout(() => {
                    isScrollingFromCodeRef.current = false
                  }, 100)

                  const ranges = editor.getVisibleRanges()
                  if (!ranges || ranges.length === 0) return
                  const topVisibleLine = ranges[0].startLineNumber

                  const maxScroll = editor.getScrollHeight() - editor.getLayoutInfo().height
                  const isAtTop = e.scrollTop < 15
                  const isAtBottom = maxScroll > 0 && Math.abs(e.scrollTop - maxScroll) < 15

                  if (iframeRef.current?.contentWindow) {
                    iframeRef.current.contentWindow.postMessage(
                      {
                        type: 'SYNC_SCROLL_FROM_CODE',
                        line: topVisibleLine,
                        isAtTop,
                        isAtBottom
                      },
                      '*'
                    )
                  }
                })

                editor.onMouseDown(() => {
                  codePointerPressedRef.current = true
                  lastCodePointerAtRef.current = Date.now()
                })

                // Clic souris dans le code : synchroniser immédiatement l'élément visuel correspondant
                editor.onDidChangeCursorPosition((e) => {
                  if (editorModeRef.current !== 'live') return
                  if (e.source === 'mouse') {
                    if (iframeRef.current?.contentWindow) {
                      iframeRef.current.contentWindow.postMessage(
                        {
                          type: 'SYNC_SCROLL_FROM_CODE',
                          line: e.position.lineNumber,
                          isAtTop: false,
                          isAtBottom: false
                        },
                        '*'
                      )
                    }
                  }
                })

                // Échap dans Monaco : sortie du plein écran. Les raccourcis de l'app passent par la fenêtre
                // (phase de capture, App.tsx) ; Ctrl+F reste la recherche de Monaco
                // Seulement quand aucune boîte de Monaco n'est ouverte : sinon Échap doit fermer la
                // recherche (Ctrl+F), les suggestions ou le renommage, comme d'habitude
                editor.addCommand(
                  monaco.KeyCode.Escape,
                  () => {
                    window.parent.postMessage({ type: 'HTML_EXIT_FULLSCREEN' }, '*')
                  },
                  '!findWidgetVisible && !suggestWidgetVisible && !renameInputVisible && !parameterHintsVisible && !inSnippetMode'
                )

                // Raccourci Shift+Alt+F pour formater et indenter proprement tout le code HTML
                editor.addAction({
                  id: 'format-html-document',
                  label: 'Formater le document HTML',
                  keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF],
                  run: (ed) => {
                    const currentVal = ed.getValue()
                    const formatted = normalizeHtml(currentVal)
                    if (formatted && formatted !== currentVal) {
                      const pos = ed.getPosition()
                      ed.executeEdits('format-html-action', [
                        {
                          range: ed.getModel()!.getFullModelRange(),
                          text: formatted,
                          forceMoveMarkers: true
                        }
                      ])
                      if (pos) ed.setPosition(pos)
                      onChange(formatted)
                    }
                  }
                })

                // Raccourci Ctrl+Shift+H pour colorier le code automatiquement
                editor.addCommand(
                  monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyH,
                  () => {
                    if (onHighlightCode) {
                      onHighlightCode()
                    } else {
                      const { newHtml, count } = highlightAllCodeBlocksInHtml(editor.getValue())
                      if (count > 0) {
                        editor.setValue(newHtml)
                        onChange(newHtml)
                      }
                    }
                  }
                )
              }}
              onChange={(newVal) => {
                if (isSyncingToMonacoRef.current) return
                // Une frappe dans le code lève le gel de l'aperçu : sans ça, une modification faite
                // juste après une saisie dans l'aperçu (ou annulée jusqu'à elle) ne s'affichait pas
                lastPreviewMutationTimeRef.current = 0
                lastEmittedPreviewHtmlRef.current = ''
                const text = (newVal || '').replace(/\r\n/g, '\n')
                localEmittedValuesRef.current.add(text)
                if (localEmittedValuesRef.current.size > 150) {
                  const arr = Array.from(localEmittedValuesRef.current)
                  localEmittedValuesRef.current = new Set(arr.slice(-60))
                }
                onChange(text)
              }}
              options={{
                fontSize: 13.5,
                fontFamily: "Consolas, 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace",
                lineHeight: 22,
                tabSize: 2,
                wordWrap: 'on',
                minimap: { enabled: false },
                scrollBeyondLastLine: isTypewriterMode ? true : false,
                cursorSurroundingLines: isTypewriterMode ? 14 : 2,
                automaticLayout: true,
                lineNumbers: 'on',
                // Gouttière étroite : numéros sur 3 chiffres, pas de marge de glyphes
                lineNumbersMinChars: 3,
                lineDecorationsWidth: 8,
                glyphMargin: false,
                formatOnPaste: false,
                formatOnType: false,
                bracketPairColorization: { enabled: true },
                autoClosingBrackets: 'always',
                autoClosingQuotes: 'never', // Désactive le doublage automatique des apostrophes (') en saisie de texte
                autoClosingComments: 'always',
                quickSuggestions: { other: true, comments: false, strings: true },
                suggestOnTriggerCharacters: true,
                // Le texte fantôme de la suggestion passe avant la liste de complétion : en HTML elle
                // est ouverte presque en permanence et Monaco masquait la suggestion derrière elle
                inlineSuggest: { enabled: true, suppressSuggestions: true },
                acceptSuggestionOnEnter: 'on',
                tabCompletion: 'on',
                snippetSuggestions: 'top',
                suggest: {
                  showSnippets: true,
                  showWords: true,
                  showClasses: true,
                  showFields: true,
                  showProperties: true,
                  filterGraceful: true,
                  preview: true,
                  showIcons: true
                },
                renderLineHighlight: 'all',
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                smoothScrolling: true,
                mouseWheelZoom: true,
                padding: { top: 12, bottom: 12 },
                scrollbar: {
                  verticalScrollbarSize: 8,
                  horizontalScrollbarSize: 8
                }
              }}
            />
          </div>
        </div>
      )}

      {/* DRAGGABLE SPLIT DIVIDER */}
      {editorMode === 'live' && (
        <div
          onMouseDown={() => setIsDraggingSplit(true)}
          style={{
            width: '5px',
            cursor: 'col-resize',
            backgroundColor: isDraggingSplit ? '#38bdf8' : 'transparent',
            zIndex: 100,
            transition: 'background-color 0.15s ease',
            position: 'relative',
            userSelect: 'none'
          }}
          title="Glisser pour redimensionner le partage"
        />
      )}

      {/* RIGHT PANE: Sandboxed Live Interactive Preview (for HTML) */}
      {(editorMode === 'preview' || editorMode === 'live') && (
        <div
          style={{
            flex: 1,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#09090b',
            overflow: 'hidden',
            position: 'relative'
          }}
        >
          {/* Iframe Viewport Area - Plein écran sans sous-barre encombrante */}
          <div
            // Souris qui arrive sur l'aperçu après une frappe dans le code : l'afficher tout de suite,
            // sans attendre le délai de frappe, pour que la saisie qui suit parte de la bonne version
            onMouseEnter={() => {
              if (isHtml && isPreviewBehindCode()) {
                flushPreviewNow()
              }
            }}
            style={{
              flex: 1,
              width: '100%',
              height: '100%',
              display: 'flex',
              backgroundColor: '#09090b',
              overflow: 'hidden',
              position: 'relative'
            }}
          >
            <iframe
              key={previewKey}
              ref={iframeRef}
              {...{ [PREVIEW_FRAME_ATTR]: currentFilePath }}
              title="Live Sandbox Preview"
              srcDoc={memoizedSrcDoc}
              onLoad={handleIframeLoad}
              // Sans allow-same-origin : le JS de la note n'atteint ni l'app ni les fichiers (chantier 3b-2)
              sandbox="allow-scripts allow-modals allow-forms"
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                backgroundColor: 'transparent',
                pointerEvents: isDraggingSplit ? 'none' : 'auto'
              }}
            />
          </div>
        </div>
      )}
    </div>
    <MathPalette
      isOpen={isMathPaletteOpen}
      onClose={() => setIsMathPaletteOpen(false)}
      onSelect={insertMathInMonaco}
    />
    <ChartBuilderModal
      isOpen={chartModal.open}
      initialSpec={chartModal.initialSpec}
      noteHtml={value}
      isEditing={!!chartModal.editId}
      onClose={() => setChartModal({ open: false })}
      onSubmit={(html) => {
        const editId = chartModal.editId
        setChartModal({ open: false })
        if (editorMode === 'edit' || (editorMode === 'live' && editorRef.current?.hasTextFocus())) {
          const ed = editorRef.current
          if (ed) {
            ed.focus()
            const sel = ed.getSelection()
            if (sel) {
              ed.executeEdits('chart-insert', [{ range: sel, text: html, forceMoveMarkers: true }])
            }
          }
          return
        }
        iframeRef.current?.contentWindow?.postMessage({ type: 'NF_INSERT_CHART', html, editId }, '*')
      }}
    />
    </InsertFrame>
  )
}
