import React, { useEffect, useMemo, useRef, useState } from 'react'
import PdfViewer from './PdfViewer'
import { prepareHtmlPreview } from './CodeWorkspace'
import { ArrowLeftRightIcon, XIcon, YouTubeIcon, getFileIcon } from './Icons'
import { PREVIEW_FRAME_ATTR } from '../utils/previewMessages'
import { markdownToHtml } from '../utils/markdownHtml'
import { youTubeWatchUrl } from '../utils/youtubeLink'
import { sideTabKey, type SideTab, type SideTabs } from '../utils/sideTabs'
import type { Snippet } from '../types/snippets'

interface SideBySidePanelProps {
  state: SideTabs
  /** Date de modification d'un fichier : la note est relue quand elle change sur le disque. */
  fileVersion: (path: string) => number | undefined
  snippets?: Snippet[]
  onSelect: (index: number) => void
  onStep: (delta: number) => void
  onCloseTab: (index: number) => void
  onCloseAll: () => void
  /** Échanger l'onglet affiché avec la note ouverte à gauche (fichiers seulement). */
  onSwap?: () => void
  onShowToast?: (message: string) => void
  /** « Envoyer vers la note » d'un PDF de droite : note ouverte à gauche, notes existantes, insertion. */
  activeNote?: string | null
  allNotes?: string[]
  onInsertIntoNote?: (notePath: string, block: string, isHtml: boolean) => boolean
}

const tabTitle = (tab: SideTab): string =>
  tab.kind === 'video' ? 'Vidéo YouTube' : tab.path.split('/').pop() || tab.path

/**
 * Panneau de droite du côte à côte, en onglets : PDF (lecteur complet), note en lecture seule (aperçu
 * isolé comme les autres) ou vidéo YouTube. Tous les onglets restent chargés (page du PDF, position de
 * la vidéo gardées) ; seul l'affiché est visible. Molette sur les onglets, ‹ ›, ou Ctrl+Alt+← / → pour
 * passer de l'un à l'autre.
 */
export default function SideBySidePanel({
  state,
  fileVersion,
  snippets,
  onSelect,
  onStep,
  onCloseTab,
  onCloseAll,
  onSwap,
  onShowToast,
  activeNote,
  allNotes,
  onInsertIntoNote
}: SideBySidePanelProps): React.ReactElement {
  const stripRef = useRef<HTMLDivElement>(null)
  const active = state.tabs[state.active]

  // Onglet affiché toujours visible dans la barre
  useEffect(() => {
    const el = stripRef.current?.children[state.active] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [state.active, state.tabs.length])

  // Ctrl+Alt+← / → : onglet précédent / suivant, où que soit le curseur
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey && e.altKey) || e.shiftKey) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      onStep(e.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onStep])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        minWidth: 0,
        background: 'var(--editor-bg)',
        borderLeft: '1px solid var(--border-subtle)'
      }}
    >
      <div
        className="sbs-strip"
        style={{
          display: 'flex',
          alignItems: 'stretch',
          gap: 2,
          minHeight: 40,
          padding: '4px 6px 0',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-panel)',
          fontSize: 'var(--fs-sm)',
          flex: 'none'
        }}
      >
        {state.tabs.length > 1 && (
          <button
            type="button"
            onClick={() => onStep(-1)}
            title="Onglet précédent (Ctrl+Alt+←)"
            aria-label="Onglet précédent"
            style={btnStyle}
          >
            ‹
          </button>
        )}
        <div
          ref={stripRef}
          className="sbs-tabs"
          role="tablist"
          aria-label="Côte à côte"
          onWheel={(e) => {
            // Molette sur les onglets : passer de l'un à l'autre
            if (state.tabs.length < 2) return
            onStep(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1)
          }}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            gap: 2,
            // Défilement en largeur seulement, sans barre (la molette passe d'un onglet à l'autre)
            overflowX: 'auto',
            overflowY: 'hidden',
            scrollbarWidth: 'none'
          }}
        >
          {state.tabs.map((tab, i) => {
            const on = i === state.active
            return (
              <div
                key={sideTabKey(tab)}
                role="tab"
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                title={tab.kind === 'file' ? tab.path : 'Vidéo YouTube'}
                onClick={() => onSelect(i)}
                onAuxClick={(e) => {
                  if (e.button === 1) onCloseTab(i)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  maxWidth: 200,
                  flex: 'none',
                  padding: '5px 6px 6px 10px',
                  borderRadius: '7px 7px 0 0',
                  cursor: 'pointer',
                  background: on ? 'var(--editor-bg)' : 'transparent',
                  color: on ? 'var(--text-strong)' : 'var(--text-muted)',
                  border: '1px solid',
                  borderColor: on ? 'var(--border-subtle)' : 'transparent',
                  borderBottomColor: on ? 'var(--editor-bg)' : 'transparent',
                  marginBottom: -1
                }}
              >
                <span style={{ display: 'flex', flex: 'none' }}>
                  {tab.kind === 'video' ? <YouTubeIcon size={14} /> : getFileIcon(tab.path, 13)}
                </span>
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {tabTitle(tab)}
                </span>
                <button
                  type="button"
                  aria-label={`Fermer ${tabTitle(tab)}`}
                  title="Fermer l’onglet (clic molette)"
                  onClick={(e) => {
                    e.stopPropagation()
                    onCloseTab(i)
                  }}
                  style={{ ...btnStyle, width: 18, height: 18 }}
                >
                  <XIcon size={11} />
                </button>
              </div>
            )
          })}
        </div>
        {state.tabs.length > 1 && (
          <button
            type="button"
            onClick={() => onStep(1)}
            title="Onglet suivant (Ctrl+Alt+→)"
            aria-label="Onglet suivant"
            style={btnStyle}
          >
            ›
          </button>
        )}
        {onSwap && active && active.kind === 'file' && (
          <button
            type="button"
            onClick={onSwap}
            title="Échanger avec la note de gauche (pour modifier celle-ci)"
            aria-label="Échanger avec la note de gauche"
            style={btnStyle}
          >
            <ArrowLeftRightIcon size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={onCloseAll}
          title="Fermer le côte à côte"
          aria-label="Fermer le côte à côte"
          style={btnStyle}
        >
          <XIcon size={14} />
        </button>
      </div>

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {state.tabs.map((tab, i) => (
          <div
            key={sideTabKey(tab)}
            role="tabpanel"
            style={{
              position: 'absolute',
              inset: 0,
              display: i === state.active ? 'block' : 'none'
            }}
          >
            {tab.kind === 'video' ? (
              <webview
                src={youTubeWatchUrl({ id: tab.id, start: tab.start })}
                // eslint-disable-next-line react/no-unknown-property -- attribut de <webview> (Electron)
                partition="persist:claude"
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            ) : tab.path.toLowerCase().endsWith('.pdf') ? (
              <PdfViewer
                currentFilePath={tab.path}
                isSideBySide
                onShowToast={onShowToast}
                lastActiveNote={activeNote}
                allNotes={allNotes}
                onInsertIntoNote={onInsertIntoNote}
              />
            ) : (
              <SideNote path={tab.path} version={fileVersion(tab.path)} snippets={snippets} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Note en lecture seule, lue par peek-note (ne change jamais la version suivie par l'éditeur). */
function SideNote({
  path,
  version,
  snippets
}: {
  path: string
  version?: number
  snippets?: Snippet[]
}): React.ReactElement {
  const [content, setContent] = useState<{ path: string; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    window.api
      .peekNote(path)
      .then((res) => {
        if (cancelled) return
        if (res.success) {
          setContent({ path, text: res.content })
          setError(null)
        } else setError(res.error)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [path, version])

  const srcDoc = useMemo(() => {
    if (!content || content.path !== path) return ''
    const html = /\.(md|markdown)$/i.test(path) ? markdownToHtml(content.text) : content.text
    return prepareHtmlPreview(html, 0, 0, snippets, false, path, 'side-by-side')
  }, [path, content, snippets])

  if (error) {
    return <div style={{ padding: 20, color: 'var(--text-muted)' }}>Note illisible : {error}</div>
  }
  if (!srcDoc) return <div />
  return (
    <iframe
      title={`Note à côté : ${path.split('/').pop() || path}`}
      {...{ [PREVIEW_FRAME_ATTR]: path }}
      srcDoc={srcDoc}
      // Même isolation que l'aperçu principal : le JS de la note n'atteint ni l'app ni les fichiers
      sandbox="allow-scripts allow-modals allow-forms"
      style={{ width: '100%', height: '100%', border: 'none', background: 'var(--page-bg)' }}
    />
  )
}

const btnStyle: React.CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  alignSelf: 'center',
  width: 26,
  height: 26,
  borderRadius: 6,
  border: 0,
  background: 'transparent',
  color: 'var(--text-muted)',
  cursor: 'pointer',
  flex: 'none',
  fontSize: 16
}
