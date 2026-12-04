import { describe, expect, it } from 'vitest'
import {
  buildPdfHits,
  findTextMatches,
  firstHitFromPage,
  foldForSearch,
  pageTextFromItems,
  pieceAt,
  stepHit
} from './pdfSearch'

describe('foldForSearch', () => {
  it('retire accents et majuscules, garde la correspondance des positions', () => {
    const { folded, map } = foldForSearch('Éléphant')
    expect(folded).toBe('elephant')
    expect(map).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })

  it('décompose les ligatures et réduit les espaces', () => {
    const { folded, map } = foldForSearch('ﬁn  de')
    expect(folded).toBe('fin de')
    expect(map).toEqual([0, 0, 1, 2, 4, 5])
  })
})

describe('findTextMatches', () => {
  it('trouve sans accents ni casse, en positions du texte d’origine', () => {
    const text = 'Le Théorème et le theoreme'
    const m = findTextMatches(text, 'THEOREME')
    expect(m).toHaveLength(2)
    expect(text.slice(m[0].start, m[0].end)).toBe('Théorème')
    expect(text.slice(m[1].start, m[1].end)).toBe('theoreme')
  })

  it('traverse une ligature et des espaces multiples', () => {
    const text = 'la ﬁn   du cours'
    const m = findTextMatches(text, 'fin du')
    expect(m).toHaveLength(1)
    expect(text.slice(m[0].start, m[0].end)).toBe('ﬁn   du')
  })

  it('requête vide ou faite d’espaces : rien', () => {
    expect(findTextMatches('abc', '')).toEqual([])
    expect(findTextMatches('a b', '   ')).toEqual([])
  })

  it('occurrences sans chevauchement', () => {
    expect(findTextMatches('aaaa', 'aa')).toHaveLength(2)
  })
})

describe('pageTextFromItems', () => {
  it('met bout à bout et ajoute une espace en fin de ligne', () => {
    const text = pageTextFromItems([
      { str: 'Fin de', hasEOL: true },
      { type: 'beginMarkedContent' } as { str?: string },
      { str: 'ligne', hasEOL: false },
      { str: '', hasEOL: true }
    ])
    expect(text).toBe('Fin de ligne ')
    expect(findTextMatches(text, 'de ligne')).toHaveLength(1)
  })
})

describe('buildPdfHits / navigation', () => {
  const hits = buildPdfHits(['un mot', undefined, 'mot et mot'], 'mot')

  it('liste les occurrences page par page', () => {
    expect(hits).toEqual([
      { page: 1, index: 0 },
      { page: 3, index: 0 },
      { page: 3, index: 1 }
    ])
  })

  it('stepHit boucle dans les deux sens', () => {
    expect(stepHit(2, 3, 1)).toBe(0)
    expect(stepHit(0, 3, -1)).toBe(2)
    expect(stepHit(-1, 3, -1)).toBe(2)
    expect(stepHit(-1, 3, 1)).toBe(0)
    expect(stepHit(0, 0, 1)).toBe(-1)
  })

  it('commence à la page lue', () => {
    expect(firstHitFromPage(hits, 2)).toBe(1)
    expect(firstHitFromPage(hits, 4)).toBe(0)
    expect(firstHitFromPage([], 1)).toBe(-1)
  })
})

describe('pieceAt', () => {
  it('situe une position dans des morceaux', () => {
    expect(pieceAt([3, 1, 4], 0)).toEqual({ piece: 0, offset: 0 })
    expect(pieceAt([3, 1, 4], 3)).toEqual({ piece: 1, offset: 0 })
    expect(pieceAt([3, 1, 4], 5)).toEqual({ piece: 2, offset: 1 })
    expect(pieceAt([3, 1, 4], 8)).toBeNull()
  })

  it('une fin à la jonction reste dans le morceau précédent', () => {
    expect(pieceAt([3, 4], 3, true)).toEqual({ piece: 0, offset: 3 })
    expect(pieceAt([3, 4], 7, true)).toEqual({ piece: 1, offset: 4 })
  })
})
