import { describe, expect, it } from 'vitest'
import { noteBusy, previewKeepsEscape } from './previewBusy'

describe('Échap pendant un dessin', () => {
  it('gardé par l’aperçu occupé, et juste après ; jamais sans lui', () => {
    const frame = {}
    expect(previewKeepsEscape(1000)).toBe(false)
    noteBusy(frame, true, 1000)
    expect(previewKeepsEscape(2000)).toBe(true)
    // Le même appui, par un autre chemin
    expect(previewKeepsEscape(2010)).toBe(true)
    noteBusy(frame, false, 2015)
    expect(previewKeepsEscape(2100)).toBe(true)
    expect(previewKeepsEscape(2500)).toBe(false)
  })

  it('deux Échap rapprochés passent : une note ne retient personne', () => {
    const frame = {}
    noteBusy(frame, true, 10_000)
    expect(previewKeepsEscape(11_000)).toBe(true)
    expect(previewKeepsEscape(11_400)).toBe(false)
  })

  it('un autre cadre ne libère pas celui qui est occupé', () => {
    const frame = {}
    noteBusy(frame, true, 20_000)
    noteBusy({}, false, 20_100)
    expect(previewKeepsEscape(21_000)).toBe(true)
    noteBusy(frame, false, 21_100)
  })
})
