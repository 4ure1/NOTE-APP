import { describe, expect, it } from 'vitest'
import { MATH_CATALOG, findMathItem, searchMathCatalog } from './mathCatalog'

describe('mathCatalog', () => {
  it('contient uniquement des identifiants uniques', () => {
    const ids = MATH_CATALOG.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('retrouve facilement "indice" et "en bas"', () => {
    const res1 = searchMathCatalog('indice')
    expect(res1[0].id).toBe('sub')
    const res2 = searchMathCatalog('petit en bas')
    expect(res2.some((i) => i.id === 'sub')).toBe(true)
  })

  it('retrouve "puissance", "exposant" et "en haut"', () => {
    expect(searchMathCatalog('puissance')[0].id).toBe('sup')
    expect(searchMathCatalog('exposant')[0].id).toBe('sup')
  })

  it('retrouve "haut et bas" pour fraction et somme', () => {
    const res = searchMathCatalog('haut et bas')
    const ids = res.map((i) => i.id)
    expect(ids).toContain('frac')
    expect(ids).toContain('sum')
  })

  it('retrouve les symboles stats même avec orthographe phonétique ou sans accents ("ro", "ecart type", "moyenne")', () => {
    expect(searchMathCatalog('ro').some((i) => i.id === 'rho')).toBe(true)
    expect(searchMathCatalog('ecart type').some((i) => i.id === 'sigma')).toBe(true)
    expect(searchMathCatalog('moyenne').some((i) => i.id === 'bar')).toBe(true)
    expect(searchMathCatalog('pi').some((i) => i.id === 'pi')).toBe(true)
  })

  it('retrouve le f avec beaucoup de fantaisie (calligraphique / script)', () => {
    const res = searchMathCatalog('f fantaisie')
    expect(res.some((i) => i.tex === '\\mathcal{F}')).toBe(true)
    expect(res.some((i) => i.tex === '\\mathscr{F}')).toBe(true)
  })

  it('filtre par catégorie et retrouve un élément par id', () => {
    const stats = searchMathCatalog('', 'Formules Stats')
    expect(stats.length).toBeGreaterThanOrEqual(5)
    expect(findMathItem('frac')?.id).toBe('frac')
  })
})
