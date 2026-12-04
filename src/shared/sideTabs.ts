/**
 * Onglets du panneau côte à côte : plusieurs PDF, notes ou vidéos déposés l'un sur l'autre, un seul
 * affiché à la fois. Logique pure (App.tsx garde l'état, SideBySidePanel.tsx l'affiche).
 */

export type SideTab = { kind: 'file'; path: string } | { kind: 'video'; id: string; start: number }

export interface SideTabs {
  tabs: SideTab[]
  /** Onglet affiché (-1 : panneau fermé). */
  active: number
}

export const EMPTY_SIDE_TABS: SideTabs = { tabs: [], active: -1 }

/** Au-delà, le plus ancien onglet (hors l'affiché) est fermé. */
export const MAX_SIDE_TABS = 8

export function sideTabKey(tab: SideTab): string {
  return tab.kind === 'file' ? 'f:' + tab.path : 'v:' + tab.id
}

/** Ajoute un onglet et l'affiche ; déjà ouvert : il est seulement affiché (vidéo : nouveau début). */
export function addSideTab(state: SideTabs, tab: SideTab): SideTabs {
  const key = sideTabKey(tab)
  const existing = state.tabs.findIndex((t) => sideTabKey(t) === key)
  if (existing !== -1) {
    const tabs = state.tabs.slice()
    tabs[existing] = tab
    return { tabs, active: existing }
  }
  let tabs = state.tabs.concat(tab)
  if (tabs.length > MAX_SIDE_TABS) tabs = tabs.slice(tabs.length - MAX_SIDE_TABS)
  return { tabs, active: tabs.length - 1 }
}

/** Ferme un onglet ; l'affiché devient le voisin (celui de droite, sinon de gauche). */
export function closeSideTab(state: SideTabs, index: number): SideTabs {
  if (index < 0 || index >= state.tabs.length) return state
  const tabs = state.tabs.filter((_, i) => i !== index)
  if (!tabs.length) return EMPTY_SIDE_TABS
  let active = state.active
  if (index < active) active--
  else if (index === active) active = Math.min(index, tabs.length - 1)
  return { tabs, active }
}

/** Onglet suivant / précédent, en boucle. */
export function stepSideTab(state: SideTabs, delta: number): SideTabs {
  const n = state.tabs.length
  if (n < 2) return state
  return { tabs: state.tabs, active: (((state.active + delta) % n) + n) % n }
}

/** Fichier renommé ou déplacé : les onglets suivent ; supprimé (remap → null) : fermé. */
export function remapSideTabs(state: SideTabs, remap: (path: string) => string | null): SideTabs {
  let next = state
  for (let i = state.tabs.length - 1; i >= 0; i--) {
    const t = state.tabs[i]
    if (t.kind !== 'file') continue
    const moved = remap(t.path)
    if (moved === null) next = closeSideTab(next, i)
    else if (moved !== t.path) {
      const tabs = next.tabs.slice()
      tabs[i] = { kind: 'file', path: moved }
      next = { tabs, active: next.active }
    }
  }
  return next
}

/** Remplace le fichier de l'onglet affiché (⇄ : échange avec la note de gauche). */
export function replaceActiveFile(state: SideTabs, path: string): SideTabs {
  const tab = state.tabs[state.active]
  if (!tab || tab.kind !== 'file') return state
  const tabs = state.tabs.slice()
  tabs[state.active] = { kind: 'file', path }
  return { tabs, active: state.active }
}
