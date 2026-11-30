import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  CANVAS_ITEM,
  CARD_ITEMS,
  CODE_ITEMS,
  LIST_ITEMS,
  TABLE_GRID,
  TEXT_ITEMS,
  filterInsertItems,
  groupAllSnippets,
  tableItem,
  type InsertItem
} from '../utils/insertItems'
import {
  ICON_COLORS,
  ICON_SIZES,
  noteIconSvg,
  searchNoteIcons,
  type IconSize,
  type NoteIcon
} from '../utils/noteIcons'
import {
  searchSavedShapes,
  searchShapes,
  shapeCanvasHtml,
  shapePicture,
  styleOfModel,
  type SavedShape,
  type ShapeStyle
} from '../utils/noteShapes'
import { removeMyShape, useMyShapes } from '../utils/myShapes'
import { imageFileToHtml } from '../utils/insertImage'
import { registerInsertMenu, type InsertBarLayout } from '../utils/insertBar'
import { notifyApiError } from '../utils/apiError'
import NoteBlocksBrowser from './NoteBlocksBrowser'
import { searchMathCatalog, type MathCatalogItem } from '../utils/mathCatalog'
import type { Snippet } from '../types/snippets'

interface InsertBarProps {
  layout: InsertBarLayout
  /** Aperçu qui reçoit les éléments (null : code seul). */
  getFrame: () => HTMLIFrameElement | null
  /** Insertion dans l'éditeur de code ; false : c'est à l'aperçu de la faire. */
  insertInCode?: (item: InsertItem) => boolean
  onHide: () => void
  /** Tous les snippets (app et utilisateur). */
  snippets: Snippet[]
  /** Notes et PDF du dossier, et note ouverte (blocs et liens à réutiliser). */
  notes: string[]
  currentFile: string
  /** Contenu de la note ouverte, tel qu'à l'écran. */
  currentContent: string
}

type MenuId =
  | 'text'
  | 'list'
  | 'table'
  | 'card'
  | 'code'
  | 'shapes'
  | 'icons'
  | 'math'
  | 'all'
  | 'notes'

const glyph = (body: string, size = 16): React.ReactNode => (
  <svg
    className="ib-i"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: body }}
  />
)

const GLYPHS = {
  text: '<path d="M4 6V4h16v2M12 4v16M9 20h6"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  table:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M11 10h6M11 14h4"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  canvas:
    '<rect x="3" y="4" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/><path d="M10 7h4a3 3 0 0 1 3 3v4"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/>',
  shapes:
    '<path d="m12 3 4.5 7.5h-9z"/><circle cx="7" cy="17" r="4"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1"/>',
  draw: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3"/>',
  icons:
    '<circle cx="7" cy="7" r="3.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><path d="m7 13.5 3.8 7H3.2zM17 13.5v7M13.5 17h7"/>',
  math: '<path d="M18 5H6l6 7-6 7h12"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  all: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M17 14v6M14 17h6"/>',
  notes:
    '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 14h8M8 17.5h5"/>',
  hide: '<path d="M6 6l12 12M18 6 6 18"/>'
}

// Petits dessins des modèles de cartes
const CARD_PICS: Record<string, string> = {
  step: '<rect x="8" y="9" width="76" height="28" rx="3" fill="#2d2d30"/><rect x="8" y="9" width="4" height="28" fill="#4fc1ff"/><path d="M19 19h30M19 27h52" stroke="#777" stroke-width="2"/>',
  result:
    '<rect x="8" y="9" width="76" height="28" rx="4" fill="none" stroke="#6a9955" stroke-width="2"/><path d="M28 23h36" stroke="#777" stroke-width="2"/>',
  note: '<rect x="8" y="9" width="76" height="28" rx="4" fill="none" stroke="#dcdcaa" stroke-width="2" stroke-dasharray="5 4"/><path d="M18 19h24M18 27h50" stroke="#777" stroke-width="2"/>',
  'cardf-3':
    '<rect x="6" y="9" width="24" height="28" rx="4" fill="#ef444422" stroke="#ef4444"/><rect x="34" y="9" width="24" height="28" rx="4" fill="#4a8fe722" stroke="#4a8fe7"/><rect x="62" y="9" width="24" height="28" rx="4" fill="#57ab5a22" stroke="#57ab5a"/>',
  duo: '<rect x="8" y="9" width="36" height="28" rx="3" fill="#2d2d30"/><rect x="48" y="9" width="36" height="28" rx="3" fill="#2d2d30"/>',
  qcm: '<rect x="8" y="9" width="76" height="28" rx="3" fill="none" stroke="#555"/><circle cx="18" cy="18" r="3" fill="none" stroke="#999"/><circle cx="18" cy="28" r="3" fill="#57ab5a"/><path d="M26 18h40M26 28h30" stroke="#777" stroke-width="2"/>'
}

const TOOLS: Array<{ id: MenuId | 'canvas' | 'image' | 'draw' | 'chart'; label: string } | null> = [
  { id: 'text', label: 'Texte' },
  { id: 'list', label: 'Liste' },
  null,
  { id: 'table', label: 'Tableau' },
  { id: 'card', label: 'Carte' },
  { id: 'code', label: 'Code' },
  null,
  { id: 'canvas', label: 'Canvas' },
  { id: 'shapes', label: 'Formes' },
  { id: 'draw', label: 'Dessiner' },
  { id: 'image', label: 'Image' },
  { id: 'icons', label: 'Icône' },
  { id: 'math', label: 'Maths' },
  { id: 'chart', label: 'Graphique' },
  null,
  { id: 'all', label: 'Snippets' },
  { id: 'notes', label: 'Mes notes' }
]

/** Préfixe tapé dans la note pour le même élément, montré à côté de son nom. */
const hintOf = (item: InsertItem): string => (item.kind === 'snippet' ? '/' + item.prefix : '')

/**
 * Barre d'insertion : ruban en haut, rail à gauche ou panneau à droite de la note. Un clic insère au
 * curseur ; un glisser pose l'élément où on veut (le geste est suivi ici, l'aperçu montre l'endroit).
 */
export default function InsertBar({
  layout,
  getFrame,
  insertInCode,
  onHide,
  snippets,
  notes,
  currentFile,
  currentContent
}: InsertBarProps): React.ReactElement {
  const [menu, setMenu] = useState<MenuId | null>(null)
  const [menuAt, setMenuAt] = useState<{ left: number; top: number }>({ left: 0, top: 0 })
  const [query, setQuery] = useState('')
  const [tableSize, setTableSize] = useState<{ c: number; r: number } | null>(null)
  const [customCols, setCustomCols] = useState('12')
  const [customRows, setCustomRows] = useState('3')
  const [iconColor, setIconColor] = useState('')
  const [iconSize, setIconSize] = useState<IconSize>('l')
  const barRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const chipRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const myShapes = useMyShapes()

  const closeMenu = useCallback((): void => {
    setMenu(null)
    setQuery('')
    setTableSize(null)
  }, [])

  // Clic ailleurs, dans l'aperçu (la fenêtre perd le focus), ou Échap : le menu se ferme
  useEffect(() => {
    if (!menu) return
    registerInsertMenu(closeMenu)
    const outside = (e: PointerEvent): void => {
      const t = e.target as Node
      if (menuRef.current?.contains(t) || barRef.current?.contains(t)) return
      closeMenu()
    }
    const escape = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      closeMenu()
    }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', closeMenu)
    window.addEventListener('keydown', escape)
    return () => {
      registerInsertMenu(null)
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('blur', closeMenu)
      window.removeEventListener('keydown', escape)
    }
  }, [menu, closeMenu])

  const send = (message: Record<string, unknown>): void => {
    getFrame()?.contentWindow?.postMessage(message, '*')
  }

  const insert = (item: InsertItem): void => {
    closeMenu()
    if (insertInCode?.(item)) return
    const frame = getFrame()
    if (!frame) return
    frame.focus()
    send({ type: 'NF_INSERT', item })
  }

  /** Dessin à main levée : seulement dans l'aperçu. */
  const draw = (): void => {
    closeMenu()
    const frame = getFrame()
    if (!frame) return
    frame.focus()
    send({ type: 'NF_DRAW' })
  }

  // ---------- Glisser ----------
  // Le pointeur est capturé : les mouvements arrivent ici même au-dessus de l'iframe
  const startDrag = (e: React.PointerEvent<HTMLElement>, item: InsertItem): void => {
    if (e.button !== 0) return
    // Garde le curseur de la note ou du code là où il est
    e.preventDefault()
    const source = e.currentTarget
    const start = { x: e.clientX, y: e.clientY }
    let dragging = false
    let inside = false
    source.setPointerCapture(e.pointerId)

    const position = (ev: PointerEvent): { x: number; y: number; inside: boolean } => {
      const r = getFrame()?.getBoundingClientRect()
      if (!r) return { x: 0, y: 0, inside: false }
      return {
        x: ev.clientX - r.left,
        y: ev.clientY - r.top,
        inside:
          ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom
      }
    }
    const move = (ev: PointerEvent): void => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5 || !getFrame()) return
        dragging = true
        closeMenuSoon()
      }
      const p = position(ev)
      const chip = chipRef.current
      if (chip) {
        chip.textContent = item.label
        chip.style.display = p.inside ? 'none' : 'block'
        chip.style.transform = `translate3d(${ev.clientX + 12}px, ${ev.clientY + 12}px, 0)`
      }
      if (p.inside) send({ type: 'NF_INSERT_DRAG', phase: 'move', x: p.x, y: p.y, item })
      else if (inside) send({ type: 'NF_INSERT_DRAG', phase: 'leave', x: 0, y: 0, item })
      inside = p.inside
    }
    const closeMenuSoon = (): void => {
      // Caché et non fermé : démonter la source couperait la capture du pointeur
      menuRef.current?.style.setProperty('visibility', 'hidden')
    }
    const finish = (ev: PointerEvent, apply: boolean): void => {
      source.removeEventListener('pointermove', move)
      source.removeEventListener('pointerup', up)
      source.removeEventListener('pointercancel', cancel)
      if (chipRef.current) chipRef.current.style.display = 'none'
      if (!dragging) {
        if (apply) insert(item)
        return
      }
      const p = position(ev)
      const phase = apply && p.inside ? 'drop' : 'leave'
      send({ type: 'NF_INSERT_DRAG', phase, x: p.x, y: p.y, item })
      if (phase === 'drop') getFrame()?.focus()
      closeMenu()
    }
    const up = (ev: PointerEvent): void => finish(ev, true)
    const cancel = (ev: PointerEvent): void => finish(ev, false)
    source.addEventListener('pointermove', move)
    source.addEventListener('pointerup', up)
    source.addEventListener('pointercancel', cancel)
  }

  /** Clic, glisser et clavier d'un élément à insérer. */
  const itemProps = (
    item: InsertItem
  ): Pick<React.HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onKeyDown'> => ({
    onPointerDown: (e) => startDrag(e, item),
    onKeyDown: (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      insert(item)
    }
  })

  const toggleMenu = (id: MenuId, button: HTMLElement): void => {
    if (menu === id) {
      closeMenu()
      return
    }
    const r = button.getBoundingClientRect()
    setMenuAt(
      layout === 'rail' ? { left: r.right + 8, top: r.top } : { left: r.left, top: r.bottom + 6 }
    )
    setQuery('')
    setTableSize(null)
    setMenu(id)
  }

  // Le menu reste dans la fenêtre
  useEffect(() => {
    const el = menuRef.current
    if (!menu || !el) return
    const r = el.getBoundingClientRect()
    const left = Math.max(6, Math.min(menuAt.left, window.innerWidth - r.width - 6))
    const top = Math.max(6, Math.min(menuAt.top, window.innerHeight - r.height - 6))
    el.style.left = left + 'px'
    el.style.top = top + 'px'
  }, [menu, menuAt])

  const pickImage = async (file: File | undefined): Promise<void> => {
    if (!file) return
    try {
      insert({ kind: 'html', id: 'image', label: 'Image', html: await imageFileToHtml(file) })
    } catch (err) {
      notifyApiError('Insertion de l’image', err)
    }
  }

  const iconItem = (icon: NoteIcon): InsertItem => ({
    kind: 'html',
    id: 'icon-' + icon.id,
    label: icon.label,
    html: noteIconSvg(icon.id, iconSize, iconColor),
    icon: true
  })

  // ---------- Contenus ----------
  const list = (items: InsertItem[], icon: keyof typeof GLYPHS): React.ReactNode => (
    <div className="ib-list">
      {items.map((item) => (
        <div key={item.id} className="ib-entry" role="button" tabIndex={0} {...itemProps(item)}>
          {glyph(GLYPHS[icon])}
          {item.label}
          <em>{hintOf(item)}</em>
        </div>
      ))}
    </div>
  )

  const tiles = (items: InsertItem[]): React.ReactNode => (
    <div className="ib-tiles">
      {items.map((item) => (
        <div key={item.id} className="ib-tile" role="button" tabIndex={0} {...itemProps(item)}>
          <svg
            viewBox="0 0 92 46"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: CARD_PICS[item.id] || '' }}
          />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  )

  const tableGrid = (): React.ReactNode => {
    const size = tableSize
    return (
      <>
        <div
          className="ib-grid"
          role="group"
          aria-label="Taille du tableau"
          onMouseLeave={() => setTableSize(null)}
        >
          {Array.from({ length: TABLE_GRID.rows * TABLE_GRID.columns }, (_, i) => {
            const c = (i % TABLE_GRID.columns) + 1
            const r = Math.floor(i / TABLE_GRID.columns) + 1
            return (
              <button
                key={i}
                type="button"
                className={size && c <= size.c && r <= size.r ? 'on' : ''}
                aria-label={`${c} colonnes, ${r} lignes`}
                onMouseEnter={() => setTableSize({ c, r })}
                onFocus={() => setTableSize({ c, r })}
                {...itemProps(tableItem(c, r))}
              />
            )
          })}
        </div>
        <div className="ib-hint">
          <b>{size ? `${size.c} × ${size.r}` : 'Colonnes × lignes'}</b>
          <span>Clic ou glisser</span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const c = Math.max(1, Math.min(30, parseInt(customCols, 10) || 1))
            const r = Math.max(1, Math.min(60, parseInt(customRows, 10) || 1))
            insert(tableItem(c, r))
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 8px 2px',
            borderTop: '1px solid rgba(255,255,255,0.08)',
            marginTop: 4
          }}
        >
          <input
            type="number"
            min={1}
            max={30}
            value={customCols}
            onChange={(e) => setCustomCols(e.target.value)}
            aria-label="Nombre de colonnes"
            title="Colonnes (1-30)"
            style={{
              width: 48,
              padding: '3px 6px',
              borderRadius: 5,
              border: '1px solid rgba(255,255,255,0.16)',
              background: '#111827',
              color: '#e5e7eb',
              fontSize: 12
            }}
          />
          <span style={{ color: '#9ca3af', fontSize: 12 }}>×</span>
          <input
            type="number"
            min={1}
            max={60}
            value={customRows}
            onChange={(e) => setCustomRows(e.target.value)}
            aria-label="Nombre de lignes"
            title="Lignes (1-60)"
            style={{
              width: 48,
              padding: '3px 6px',
              borderRadius: 5,
              border: '1px solid rgba(255,255,255,0.16)',
              background: '#111827',
              color: '#e5e7eb',
              fontSize: 12
            }}
          />
          <button
            type="submit"
            style={{
              flex: 1,
              padding: '4px 8px',
              borderRadius: 5,
              border: '1px solid #4fc1ff',
              background: 'rgba(79,193,255,0.15)',
              color: '#e5e7eb',
              fontSize: 12,
              cursor: 'pointer'
            }}
          >
            Insérer
          </button>
        </form>
      </>
    )
  }

  const icons = (search: string): React.ReactNode => {
    const found = searchNoteIcons(search)
    return (
      <>
        {found.length === 0 && <div className="ib-none">Aucune icône</div>}
        <div className="ib-icons">
          {found.map((icon) => (
            <button
              key={icon.id}
              type="button"
              title={icon.label}
              aria-label={icon.label}
              {...itemProps(iconItem(icon))}
            >
              {glyph(icon.body, 20)}
            </button>
          ))}
        </div>
        <div className="ib-options">
          {ICON_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className="ib-dot"
              style={{ background: c.hex }}
              title={c.label}
              aria-label={'Couleur : ' + c.label}
              aria-pressed={iconColor === c.id}
              onClick={() => setIconColor(c.id)}
            />
          ))}
          <span className="ib-sizes" role="group" aria-label="Taille de l’icône">
            {ICON_SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.label}
                aria-label={s.label}
                aria-pressed={iconSize === s.id}
                onClick={() => setIconSize(s.id)}
              >
                {s.short}
              </button>
            ))}
          </span>
        </div>
      </>
    )
  }

  const shapeItem = (id: string, label: string, style: ShapeStyle): InsertItem => ({
    kind: 'html',
    id: 'shape-' + id,
    label,
    html: shapeCanvasHtml(style),
    node: true
  })

  const shapeButton = (id: string, label: string, style: ShapeStyle): React.ReactNode => (
    <button
      key={id}
      type="button"
      title={label}
      aria-label={label}
      {...itemProps(shapeItem(id, label, style))}
    >
      <svg
        viewBox="0 0 34 28"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: shapePicture(style) }}
      />
    </button>
  )

  const savedShape = (shape: SavedShape): React.ReactNode => (
    <span key={shape.id} className="ib-mine">
      {shapeButton(shape.id, shape.name, shape)}
      <button
        type="button"
        className="ib-remove"
        title={'Retirer « ' + shape.name + ' »'}
        aria-label={'Retirer « ' + shape.name + ' » de Mes formes'}
        onClick={() => void removeMyShape(shape.id)}
      >
        {glyph(GLYPHS.hide, 10)}
      </button>
    </span>
  )

  const shapes = (search: string): React.ReactNode => {
    const groups = searchShapes(search)
    const mine = searchSavedShapes(myShapes, search)
    return (
      <>
        {groups.map((g) => (
          <section key={g.label} className="ib-group">
            <h3>{g.label}</h3>
            <div className="ib-shapes">
              {g.items.map((m) => shapeButton(m.type + m.label, m.label, styleOfModel(m)))}
            </div>
          </section>
        ))}
        {(mine.length > 0 || !search) && (
          <section className="ib-group">
            <h3>Mes formes</h3>
            {mine.length > 0 ? (
              <div className="ib-shapes">{mine.map(savedShape)}</div>
            ) : (
              <div className="ib-none ib-inset">
                Vide. Survole une forme dans un canvas, puis le marque-page de sa barre.
              </div>
            )}
          </section>
        )}
        {groups.length === 0 && mine.length === 0 && <div className="ib-none">Aucune forme</div>}
      </>
    )
  }

  const allSnippets = (search: string): React.ReactNode => {
    const groups = groupAllSnippets(snippets, search)
    if (!groups.length) return <div className="ib-none">Aucun snippet</div>
    return groups.map((g) => (
      <section key={g.category} className="ib-group">
        <h3>{g.category}</h3>
        <div className="ib-list">
          {g.items.map((item) => (
            <div
              key={item.id}
              className="ib-entry"
              role="button"
              tabIndex={0}
              title={item.description}
              {...itemProps(item)}
            >
              <span className="ib-name">{item.label}</span>
              <em>/{item.prefix}</em>
            </div>
          ))}
        </div>
      </section>
    ))
  }

  const mathItem = (m: MathCatalogItem): InsertItem => ({
    kind: 'math',
    id: 'math-' + m.id,
    label: m.name,
    mathId: m.id,
    tex: m.tex,
    snippet: m.snippet
  })

  const mathCatalogView = (search: string): React.ReactNode => {
    const found = searchMathCatalog(search)
    if (!found.length) return <div className="ib-none">Aucun élément mathématique</div>
    return (
      <div className="ib-list">
        {found.slice(0, 80).map((m) => (
          <div
            key={m.id}
            className="ib-entry"
            role="button"
            tabIndex={0}
            title={m.description}
            {...itemProps(mathItem(m))}
          >
            <span
              style={{
                minWidth: 34,
                textAlign: 'center',
                fontFamily: 'Georgia, serif',
                color: '#7dd3fc'
              }}
            >
              {m.preview}
            </span>
            <span className="ib-name">{m.name}</span>
            <em>{m.category}</em>
          </div>
        ))}
      </div>
    )
  }

  const notesBrowser = (
    <NoteBlocksBrowser
      notes={notes}
      currentFile={currentFile}
      currentContent={currentContent}
      itemProps={itemProps}
    />
  )

  const searchField = (label: string): React.ReactNode => (
    <label className="ib-field">
      {glyph(GLYPHS.search, 14)}
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={label}
        aria-label={label}
      />
    </label>
  )

  const menuContent = (id: MenuId): React.ReactNode => {
    if (id === 'text') return list(TEXT_ITEMS, 'text')
    if (id === 'list') return list(LIST_ITEMS, 'list')
    if (id === 'code') return list(CODE_ITEMS, 'code')
    if (id === 'card') return tiles(CARD_ITEMS)
    if (id === 'table') return tableGrid()
    if (id === 'notes') return notesBrowser
    if (id === 'shapes') {
      return (
        <>
          {searchField('Chercher une forme')}
          <div className="ib-long">{shapes(query)}</div>
        </>
      )
    }
    if (id === 'math') {
      return (
        <>
          {searchField('Chercher : indice, puissance, ro, f fantaisie…')}
          <div className="ib-long">{mathCatalogView(query)}</div>
        </>
      )
    }
    if (id === 'all') {
      return (
        <>
          {searchField('Chercher un snippet')}
          <div className="ib-long">{allSnippets(query)}</div>
        </>
      )
    }
    return (
      <>
        {searchField('Chercher une icône')}
        {icons(query)}
      </>
    )
  }

  const shared = (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp"
        hidden
        onChange={(e) => {
          void pickImage(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <div ref={chipRef} className="ib-chip" style={{ display: 'none' }} aria-hidden="true" />
    </>
  )

  if (layout === 'panel') {
    const groups: Array<[string, InsertItem[], keyof typeof GLYPHS]> = [
      ['Texte', filterInsertItems(TEXT_ITEMS, query), 'text'],
      ['Listes', filterInsertItems(LIST_ITEMS, query), 'list'],
      ['Code', filterInsertItems(CODE_ITEMS, query), 'code']
    ]
    const cards = filterInsertItems(CARD_ITEMS, query)
    const canvas = filterInsertItems([CANVAS_ITEM], query)
    return (
      <aside className="ib-panel" ref={barRef} aria-label="Insérer">
        <div className="ib-head">
          {searchField('Chercher un élément')}
          <button
            type="button"
            className="ib-close"
            title="Masquer"
            aria-label="Masquer"
            onClick={onHide}
          >
            {glyph(GLYPHS.hide, 14)}
          </button>
        </div>
        <div className="ib-scroll">
          {!query && (
            <section>
              <h3>Tableau</h3>
              {tableGrid()}
            </section>
          )}
          {cards.length > 0 && (
            <section>
              <h3>Cartes</h3>
              {tiles(cards)}
            </section>
          )}
          {groups.map(([name, items, icon]) =>
            items.length ? (
              <section key={name}>
                <h3>{name}</h3>
                {list(items, icon)}
              </section>
            ) : null
          )}
          <section>
            <h3>Canvas et image</h3>
            {list(canvas, 'canvas')}
            <div
              className="ib-entry"
              role="button"
              tabIndex={0}
              onClick={draw}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') draw()
              }}
            >
              {glyph(GLYPHS.draw)}
              Dessiner
            </div>
            <div
              className="ib-entry"
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click()
              }}
            >
              {glyph(GLYPHS.image)}
              Image…
            </div>
          </section>
          <section>
            <h3>Formes</h3>
            {shapes(query)}
          </section>
          <section>
            <h3>Icônes</h3>
            {icons(query)}
          </section>
          <section>
            <h3>Maths</h3>
            {mathCatalogView(query)}
          </section>
          <section>
            <h3>Statistiques</h3>
            <div
              className="ib-entry"
              role="button"
              tabIndex={0}
              onClick={() => window.dispatchEvent(new CustomEvent('nf-open-chart', { detail: {} }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  window.dispatchEvent(new CustomEvent('nf-open-chart', { detail: {} }))
                }
              }}
            >
              {glyph(GLYPHS.chart)}
              Graphique statistique…
            </div>
          </section>
          <section>
            <h3>Mes notes</h3>
            {notesBrowser}
          </section>
          {query ? (
            <section>
              <h3>Snippets</h3>
              {allSnippets(query)}
            </section>
          ) : (
            <details className="ib-details">
              <summary>Tous les snippets</summary>
              {allSnippets('')}
            </details>
          )}
        </div>
        {shared}
      </aside>
    )
  }

  return (
    <div
      className={layout === 'rail' ? 'ib-rail' : 'ib-ribbon'}
      role="toolbar"
      aria-label="Insertion"
      ref={barRef}
    >
      {TOOLS.map((tool, i) => {
        if (!tool) return <span key={'r' + i} className="ib-rule" />
        const id = tool.id
        if (id === 'canvas') {
          return (
            <button
              key={id}
              type="button"
              className="ib-tool"
              title="Canvas"
              {...itemProps(CANVAS_ITEM)}
            >
              {glyph(GLYPHS.canvas)}
              <span>{tool.label}</span>
            </button>
          )
        }
        if (id === 'draw') {
          return (
            <button
              key={id}
              type="button"
              className="ib-tool"
              title="Dessiner à main levée dans un canvas"
              onPointerDown={(e) => e.preventDefault()}
              onClick={draw}
            >
              {glyph(GLYPHS.draw)}
              <span>{tool.label}</span>
            </button>
          )
        }
        if (id === 'image') {
          return (
            <button
              key={id}
              type="button"
              className="ib-tool"
              title="Image"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => fileRef.current?.click()}
            >
              {glyph(GLYPHS.image)}
              <span>{tool.label}</span>
            </button>
          )
        }
        if (id === 'chart') {
          return (
            <button
              key={id}
              type="button"
              className="ib-tool"
              title="Créer un graphique statistique"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                closeMenu()
                window.dispatchEvent(new CustomEvent('nf-open-chart', { detail: {} }))
              }}
            >
              {glyph(GLYPHS.chart)}
              <span>{tool.label}</span>
            </button>
          )
        }
        return (
          <button
            key={id}
            type="button"
            className="ib-tool"
            title={tool.label}
            aria-haspopup="true"
            aria-expanded={menu === id}
            aria-controls={menu === id ? menuId : undefined}
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => toggleMenu(id, e.currentTarget)}
          >
            {glyph(GLYPHS[id])}
            <span>{tool.label}</span>
            <i className="ib-caret">{glyph(GLYPHS.down, 11)}</i>
          </button>
        )
      })}
      <button
        type="button"
        className="ib-tool ib-end"
        title="Masquer la barre"
        aria-label="Masquer la barre"
        onClick={onHide}
      >
        {glyph(GLYPHS.hide, 14)}
      </button>
      {menu && (
        <div
          id={menuId}
          ref={menuRef}
          className={'ib-menu ib-menu-' + menu}
          style={{ left: menuAt.left, top: menuAt.top }}
        >
          {menuContent(menu)}
        </div>
      )}
      {shared}
    </div>
  )
}

interface InsertFrameProps extends Omit<InsertBarProps, 'layout'> {
  layout: InsertBarLayout
  open: boolean
  children: React.ReactNode
}

/** Note et sa barre. La note garde sa place dans l'arbre : montrer la barre ne recharge pas l'aperçu. */
export function InsertFrame({
  open,
  layout,
  children,
  ...bar
}: InsertFrameProps): React.ReactElement {
  return (
    <div className={'ib-frame ib-' + layout + '-frame'}>
      {open ? <InsertBar layout={layout} {...bar} /> : null}
      <div className="ib-content">{children}</div>
    </div>
  )
}
