import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'
import { PRINT_CSS } from './printCss'

const theme = fs.readFileSync(
  path.join(process.cwd(), 'src', 'renderer', 'src', 'assets', 'theme.css'),
  'utf8'
)
const block = (css: string, selector: string): Map<string, string> => {
  const start = css.indexOf(selector + '{')
  const body = css.slice(start + selector.length + 1, css.indexOf('}', start))
  return new Map(Array.from(body.matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{3,6})/g), (m) => [m[1], m[2]]))
}
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('style d’impression', () => {
  const original = block(theme, ':root')
  const light = block(PRINT_CSS, ':root:root')
  const dark = block(PRINT_CSS, '.canvas, .node, .nf-credit')

  it('chaque couleur du thème a sa version claire, et la sombre est celle du thème', () => {
    expect(original.size).toBeGreaterThan(8)
    expect([...light.keys()].sort()).toEqual([...original.keys()].sort())
    expect(Object.fromEntries(dark)).toEqual(Object.fromEntries(original))
  })

  it('textes lisibles sur la page et sur les cartes (4,5:1)', () => {
    for (const name of [
      '--text',
      '--text-dim',
      '--blue',
      '--purple',
      '--orange',
      '--green',
      '--yellow',
      '--red'
    ]) {
      expect(contrast(light.get(name)!, '#ffffff'), name).toBeGreaterThanOrEqual(4.5)
      expect(contrast(light.get(name)!, light.get('--card')!), name).toBeGreaterThanOrEqual(4.5)
    }
  })
})
