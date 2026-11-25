import React, { useEffect, useMemo, useState } from 'react'
import { extractNoteBlocks, noteLinkHtml, type NoteBlock } from '../utils/noteBlocks'
import type { InsertItem } from '../utils/insertItems'
import { notifyApiError } from '../utils/apiError'

interface NoteBlocksBrowserProps {
  notes: string[]
  currentFile: string
  currentContent: string
  /** Clic, glisser et clavier d'un élément (InsertBar). */
  itemProps: (
    item: InsertItem
  ) => Pick<React.HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onKeyDown'>
}

interface Source {
  id: string
  name: string
  folder: string
  /** Modèle (.templates) : son contenu est déjà là. */
  content?: string
}

const MAX_LISTED = 80

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

function sourceOf(path: string): Source {
  const parts = path.split('/')
  const name = parts.pop() || path
  return { id: path, name, folder: parts.join('/') }
}

/** Notes du dossier : on en choisit une, puis un de ses blocs (copie) ou un lien vers elle. */
export default function NoteBlocksBrowser({
  notes,
  currentFile,
  currentContent,
  itemProps
}: NoteBlocksBrowserProps): React.ReactElement {
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<Source | null>(null)
  const [blocks, setBlocks] = useState<NoteBlock[] | null>(null)
  const [templates, setTemplates] = useState<Source[]>([])

  useEffect(() => {
    let alive = true
    window.api
      .getTemplates()
      .then((list) => {
        if (!alive) return
        setTemplates(
          list
            .filter((t) => t.extension === 'html')
            .map((t) => ({
              id: 'modele:' + t.fileName,
              name: t.name,
              folder: 'Modèles',
              content: t.content
            }))
        )
      })
      .catch((err: unknown) => console.error('[Barre d’insertion] Modèles', err))
    return () => {
      alive = false
    }
  }, [])

  const found = useMemo(() => {
    const q = plain(query.trim())
    return [...templates, ...notes.map(sourceOf)]
      .filter((s) => !q || plain(s.folder + '/' + s.name).includes(q))
      .slice(0, MAX_LISTED)
  }, [notes, templates, query])

  const open = async (next: Source): Promise<void> => {
    setSource(next)
    setBlocks(null)
    try {
      let html = next.content
      if (html === undefined) {
        if (next.id === currentFile) html = currentContent
        else if (!/\.html?$/i.test(next.id)) html = ''
        else {
          const res = await window.api.peekNote(next.id)
          if (!res.success) throw new Error(res.error)
          html = res.content
        }
      }
      const doc = new DOMParser().parseFromString(html, 'text/html')
      setBlocks(
        extractNoteBlocks(doc, next.content === undefined ? next.id : currentFile, currentFile)
      )
    } catch (err) {
      setBlocks([])
      notifyApiError('Lecture de la note', err)
    }
  }

  if (source) {
    const isNote = source.content === undefined && source.id !== currentFile
    return (
      <div className="ib-notes">
        <button type="button" className="ib-back" onClick={() => setSource(null)}>
          ← {source.name}
        </button>
        <div className="ib-list ib-long">
          {isNote && (
            <div
              className="ib-entry"
              role="button"
              tabIndex={0}
              {...itemProps({
                kind: 'html',
                id: 'lien',
                label: 'Lien vers ' + source.name,
                html: noteLinkHtml(source.id, currentFile)
              })}
            >
              <span className="ib-name">Lien vers cette note</span>
            </div>
          )}
          {blocks === null && <div className="ib-none">Lecture…</div>}
          {blocks?.length === 0 && <div className="ib-none">Aucun bloc à reprendre</div>}
          {blocks?.map((block, i) => (
            <div
              key={i}
              className="ib-entry"
              role="button"
              tabIndex={0}
              title={block.label}
              {...itemProps({ kind: 'html', id: 'bloc-' + i, label: block.kind, html: block.html })}
            >
              <span className="ib-name">{block.label}</span>
              <em>{block.kind}</em>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="ib-notes">
      <label className="ib-field">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Chercher une note"
          aria-label="Chercher une note"
        />
      </label>
      <div className="ib-list ib-long">
        {found.length === 0 && <div className="ib-none">Aucune note</div>}
        {found.map((s) => (
          <button
            key={s.id}
            type="button"
            className="ib-entry ib-open"
            onClick={() => void open(s)}
          >
            <span className="ib-name">{s.name}</span>
            <em>{s.folder}</em>
          </button>
        ))}
      </div>
    </div>
  )
}
