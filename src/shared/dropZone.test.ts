import { describe, expect, it } from 'vitest'
import { acceptsDrag, dropZoneAt } from './dropZone'

describe('acceptsDrag', () => {
  it('note de la barre latérale, fichier du PC ou lien', () => {
    expect(acceptsDrag(['text/plain', 'application/x-note-path'])).toBe(true)
    expect(acceptsDrag(['Files'])).toBe(true)
    expect(acceptsDrag(['text/uri-list', 'text/plain'])).toBe(true)
  })

  it('du texte sélectionné seul : refusé (glisser dans la note)', () => {
    expect(acceptsDrag(['text/plain', 'text/html'])).toBe(false)
    expect(acceptsDrag(undefined)).toBe(false)
  })
})

describe('dropZoneAt', () => {
  const rect = { left: 100, top: 50, width: 900, height: 600 }

  it('tiers gauche : ici ; le reste : à côté', () => {
    expect(dropZoneAt(150, 100, rect, true)).toBe('here')
    expect(dropZoneAt(399, 100, rect, true)).toBe('here')
    expect(dropZoneAt(401, 100, rect, true)).toBe('side')
    expect(dropZoneAt(990, 600, rect, true)).toBe('side')
  })

  it('sans note ouverte : toujours ici', () => {
    expect(dropZoneAt(900, 100, rect, false)).toBe('here')
  })

  it('hors de la zone (barre latérale) : rien', () => {
    expect(dropZoneAt(50, 100, rect, true)).toBeNull()
    expect(dropZoneAt(500, 700, rect, true)).toBeNull()
    expect(dropZoneAt(500, 100, { ...rect, width: 0 }, true)).toBeNull()
  })
})
