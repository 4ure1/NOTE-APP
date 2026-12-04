import { describe, expect, it } from 'vitest'
import {
  addSideTab,
  closeSideTab,
  EMPTY_SIDE_TABS,
  MAX_SIDE_TABS,
  remapSideTabs,
  replaceActiveFile,
  stepSideTab,
  type SideTabs
} from './sideTabs'

const f = (path: string): { kind: 'file'; path: string } => ({ kind: 'file', path })

describe('onglets du côte à côte', () => {
  it('empile les éléments déposés et affiche le dernier', () => {
    let s = addSideTab(EMPTY_SIDE_TABS, f('a.pdf'))
    s = addSideTab(s, f('b.pdf'))
    s = addSideTab(s, { kind: 'video', id: 'dQw4w9WgXcQ', start: 0 })
    expect(s.tabs.length).toBe(3)
    expect(s.active).toBe(2)
  })

  it('déjà ouvert : affiché, pas dupliqué', () => {
    let s = addSideTab(EMPTY_SIDE_TABS, f('a.pdf'))
    s = addSideTab(s, f('b.html'))
    s = addSideTab(s, f('a.pdf'))
    expect(s.tabs.length).toBe(2)
    expect(s.active).toBe(0)
  })

  it('limite le nombre d’onglets en fermant les plus anciens', () => {
    let s: SideTabs = EMPTY_SIDE_TABS
    for (let i = 0; i < MAX_SIDE_TABS + 2; i++) s = addSideTab(s, f(i + '.pdf'))
    expect(s.tabs.length).toBe(MAX_SIDE_TABS)
    expect(s.tabs[0]).toEqual(f('2.pdf'))
    expect(s.active).toBe(MAX_SIDE_TABS - 1)
  })

  it('fermer : le voisin est affiché, le dernier fermé vide le panneau', () => {
    let s = addSideTab(addSideTab(addSideTab(EMPTY_SIDE_TABS, f('a')), f('b')), f('c'))
    s = { ...s, active: 1 }
    expect(closeSideTab(s, 1)).toEqual({ tabs: [f('a'), f('c')], active: 1 })
    expect(closeSideTab(s, 0)).toEqual({ tabs: [f('b'), f('c')], active: 0 })
    expect(closeSideTab({ tabs: [f('a')], active: 0 }, 0)).toEqual(EMPTY_SIDE_TABS)
  })

  it('défile en boucle', () => {
    const s = { tabs: [f('a'), f('b'), f('c')], active: 2 }
    expect(stepSideTab(s, 1).active).toBe(0)
    expect(stepSideTab(s, -1).active).toBe(1)
    expect(stepSideTab({ tabs: [f('a')], active: 0 }, 1).active).toBe(0)
  })

  it('suit les renommages et ferme les fichiers supprimés', () => {
    const s = {
      tabs: [f('x/a.pdf'), { kind: 'video' as const, id: 'v', start: 0 }, f('b.pdf')],
      active: 2
    }
    const next = remapSideTabs(s, (p) => (p === 'b.pdf' ? null : p.replace('x/', 'y/')))
    expect(next.tabs).toEqual([f('y/a.pdf'), { kind: 'video', id: 'v', start: 0 }])
    expect(next.active).toBe(1)
  })

  it('⇄ remplace le fichier de l’onglet affiché', () => {
    const s = { tabs: [f('a.pdf'), f('b.html')], active: 1 }
    expect(replaceActiveFile(s, 'note.html').tabs[1]).toEqual(f('note.html'))
  })
})
