import { describe, expect, it } from 'vitest'
import {
  collectSlotsInOrder,
  parseTexToAst,
  serializeMathAst,
  type MathSlot
} from './mathAst'

const txt = (value: string): MathSlot => (value ? [{ kind: 'text', value }] : [])

describe('mathAst', () => {
  it('sérialise une fraction simple avec haut et bas', () => {
    const root: MathSlot = [{ kind: 'frac', num: txt('a + b'), den: txt('n') }]
    expect(serializeMathAst(root)).toBe('\\frac{a + b}{n}')
  })

  it('sérialise une somme avec bornes haute et basse, et omet les bornes vides', () => {
    const full: MathSlot = [
      { kind: 'bigop', op: '\\sum', upper: txt('n'), lower: txt('i=1'), body: txt('x_i') }
    ]
    expect(serializeMathAst(full)).toBe('\\sum_{i=1}^{n} x_i')

    const onlyLower: MathSlot = [
      { kind: 'bigop', op: '\\sum', upper: txt(''), lower: txt('i=1'), body: txt('x_i') }
    ]
    expect(serializeMathAst(onlyLower)).toBe('\\sum_{i=1} x_i')

    const noBounds: MathSlot = [
      { kind: 'bigop', op: '\\sum', upper: txt(''), lower: txt(''), body: txt('x_i') }
    ]
    expect(serializeMathAst(noBounds)).toBe('\\sum x_i')
  })

  it('sérialise une barre courte avec \\bar et une expression longue avec \\overline', () => {
    expect(serializeMathAst([{ kind: 'accent', style: 'bar', body: txt('x') }])).toBe('\\bar{x}')
    expect(serializeMathAst([{ kind: 'accent', style: 'bar', body: txt('AB') }])).toBe(
      '\\overline{AB}'
    )
    expect(serializeMathAst([{ kind: 'accent', style: 'hat', body: txt('p') }])).toBe('\\hat{p}')
    expect(serializeMathAst([{ kind: 'accent', style: 'vec', body: txt('u') }])).toBe('\\vec{u}')
  })

  it('sérialise puissances, indices, racines et combinaisons imbriquées (variance)', () => {
    const diff: MathSlot = [
      { kind: 'script', base: txt('x'), sup: null, sub: txt('i') },
      { kind: 'text', value: ' - ' },
      { kind: 'accent', style: 'bar', body: txt('x') }
    ]
    const num: MathSlot = [
      {
        kind: 'bigop',
        op: '\\sum',
        upper: txt('n'),
        lower: txt('i=1'),
        body: [{ kind: 'script', base: [{ kind: 'delim', left: '(', right: ')', body: diff }], sup: txt('2'), sub: null }]
      }
    ]
    const variance: MathSlot = [{ kind: 'frac', num, den: txt('n') }]
    expect(serializeMathAst(variance)).toBe(
      '\\frac{\\sum_{i=1}^{n} \\left(x_{i} - \\bar{x}\\right)^{2}}{n}'
    )
  })

  it('collecte les cases dans l’ordre haut → bas puis expression', () => {
    const upper = txt('n')
    const lower = txt('i=1')
    const body = txt('x')
    const root: MathSlot = [{ kind: 'bigop', op: '\\sum', upper, lower, body }]
    const slots = collectSlotsInOrder(root)
    expect(slots).toEqual([upper, lower, body])
  })

  it('parse un LaTeX standard en AST structuré (fraction, somme, exposant, indice, barre)', () => {
    const ast = parseTexToAst('\\frac{\\sum_{i=1}^{n} x_{i}}{n}')
    expect(ast).not.toBeNull()
    expect(ast![0].kind).toBe('frac')
    expect(serializeMathAst(ast!)).toBe('\\frac{\\sum_{i=1}^{n} x_{i}}{n}')
  })

  it('parse les symboles, lettres fantaisie, racines et binômes', () => {
    const ast = parseTexToAst('\\mathbb{P}(X = k) = \\binom{n}{k} p^{k} (1-p)^{n-k}')
    expect(ast).not.toBeNull()
    expect(serializeMathAst(ast!)).toContain('\\binom{n}{k}')
    expect(serializeMathAst(ast!)).toContain('\\mathbb{P}')
  })

  it('retourne null sur une macro TeX exotique non prise en charge (fallback TeX)', () => {
    expect(parseTexToAst('\\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture}')).toBeNull()
  })
})
