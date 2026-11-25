import { describe, it, expect, vi } from 'vitest'
import {
  closeInsertMenu,
  insertBarState,
  registerInsertMenu,
  setInsertBarFullscreen,
  setInsertBarLayout,
  toggleInsertBar
} from './insertBar'

describe('barre d’insertion : réglages', () => {
  it('ruban affiché par défaut, masqué en plein écran', () => {
    expect(insertBarState()).toEqual({ layout: 'ribbon', open: true, fullscreenOpen: false })
  })

  it('le raccourci bascule la vue en cours seulement', () => {
    toggleInsertBar(true)
    expect(insertBarState()).toMatchObject({ open: true, fullscreenOpen: true })
    toggleInsertBar(false)
    expect(insertBarState()).toMatchObject({ open: false, fullscreenOpen: true })
    setInsertBarFullscreen(false)
    toggleInsertBar(false)
  })

  it('la disposition est retenue', () => {
    setInsertBarLayout('panel')
    expect(localStorage.getItem('insert_bar_layout')).toBe('panel')
    expect(insertBarState().layout).toBe('panel')
  })

  it('Échap ferme d’abord le menu, une seule fois par appui', () => {
    vi.useFakeTimers()
    const close = vi.fn()
    registerInsertMenu(close)
    expect(closeInsertMenu()).toBe(true)
    // Même appui, arrivé par un autre chemin
    expect(closeInsertMenu()).toBe(true)
    expect(close).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(400)
    expect(closeInsertMenu()).toBe(false)
    vi.useRealTimers()
  })
})
