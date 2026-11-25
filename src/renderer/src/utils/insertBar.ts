import { useSyncExternalStore } from 'react'

/**
 * Réglages de la barre d'insertion : disposition (Paramètres › Éditeur), affichée ou non, et affichée ou
 * non en plein écran (toujours masquée en y entrant : le raccourci l'appelle).
 */
export type InsertBarLayout = 'ribbon' | 'rail' | 'panel'

export const INSERT_BAR_LAYOUTS: Array<{ id: InsertBarLayout; label: string }> = [
  { id: 'ribbon', label: 'Ruban' },
  { id: 'rail', label: 'Rail' },
  { id: 'panel', label: 'Panneau' }
]

export interface InsertBarState {
  layout: InsertBarLayout
  open: boolean
  fullscreenOpen: boolean
}

const LAYOUT_KEY = 'insert_bar_layout'
const OPEN_KEY = 'insert_bar_open'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch (err) {
    console.debug('[Barre d’insertion]', err)
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    console.error('[Barre d’insertion] Réglage non enregistré', err)
  }
}

let state: InsertBarState = {
  layout: INSERT_BAR_LAYOUTS.find((l) => l.id === read(LAYOUT_KEY))?.id ?? 'ribbon',
  open: read(OPEN_KEY) !== '0',
  fullscreenOpen: false
}
const listeners = new Set<() => void>()

function update(patch: Partial<InsertBarState>): void {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function insertBarState(): InsertBarState {
  return state
}

export function useInsertBar(): InsertBarState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state
  )
}

export function setInsertBarLayout(layout: InsertBarLayout): void {
  write(LAYOUT_KEY, layout)
  update({ layout })
}

export function setInsertBarOpen(open: boolean): void {
  write(OPEN_KEY, open ? '1' : '0')
  update({ open })
}

export function setInsertBarFullscreen(fullscreenOpen: boolean): void {
  update({ fullscreenOpen })
}

/** Raccourci et boutons : bascule la barre de la vue en cours. */
export function toggleInsertBar(fullscreen: boolean): void {
  if (fullscreen) setInsertBarFullscreen(!state.fullscreenOpen)
  else setInsertBarOpen(!state.open)
}

// ---------- Échap ----------
// La touche arrive par plusieurs chemins (fenêtre, main) : le premier ferme le menu ouvert, les suivants
// du même appui ne doivent pas quitter le plein écran.
let closeMenu: (() => void) | null = null
let closedAt = 0

export function registerInsertMenu(close: (() => void) | null): void {
  closeMenu = close
}

/** Ferme le menu ouvert de la barre ; true si Échap a été utilisée pour ça. */
export function closeInsertMenu(): boolean {
  if (closeMenu) {
    closeMenu()
    closeMenu = null
    closedAt = Date.now()
    return true
  }
  return Date.now() - closedAt < 300
}
