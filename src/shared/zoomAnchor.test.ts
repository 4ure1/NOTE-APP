import { describe, expect, it } from 'vitest'
import { anchoredScroll, stepPdfScale } from './zoomAnchor'

describe('zoom centré sur la souris', () => {
  it('garde le point sous la souris au même endroit', () => {
    // Point du contenu sous la souris : (100 + 50, 400 + 30) = (150, 430) ; à ×2 il passe à (300, 860)
    expect(anchoredScroll(100, 400, 50, 30, 2)).toEqual({ left: 250, top: 830 })
    // Dézoom : jamais de défilement négatif
    expect(anchoredScroll(0, 10, 300, 300, 0.5)).toEqual({ left: 0, top: 0 })
  })

  it('échelle invalide : défilement inchangé', () => {
    expect(anchoredScroll(10, 20, 5, 5, 0)).toEqual({ left: 10, top: 20 })
    expect(anchoredScroll(10, 20, 5, 5, NaN)).toEqual({ left: 10, top: 20 })
  })

  it('pas des raccourcis, bornés', () => {
    expect(stepPdfScale(1, 'in')).toBe(1.15)
    expect(stepPdfScale(1, 'out')).toBe(0.85)
    expect(stepPdfScale(4.4, 'in')).toBe(4.5)
    expect(stepPdfScale(0.3, 'out')).toBe(0.25)
    expect(stepPdfScale(2.3, 'reset')).toBe(1)
  })
})
