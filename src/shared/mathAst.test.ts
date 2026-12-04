import { describe, expect, it } from 'vitest'
import {
  collectSlotsInOrder,
  parseTexToAst,
  serializeMathAst,
  type MathSlot
} from './mathAst'
import { MATH_CATALOG } from './mathCatalog'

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

  // Écriture inverse stable : relire puis réécrire ne change pas le sens (espaces et accolades simples mis à part)
  const same = (tex: string): string => {
    const ast = parseTexToAst(tex)
    expect(ast, tex).not.toBeNull()
    return serializeMathAst(ast!)
  }
  const squash = (s: string): string => s.replace(/\s+/g, '').replace(/\{([^{}\\])\}/g, '$1')
  const r = String.raw

  it('garde les commandes inconnues ou usuelles au lieu de refuser toute la formule', () => {
    for (const tex of [
      r`P(A \mid B)`,
      r`\lim_{x \to 0} \frac{\sin x}{x}`,
      r`\ln(x) + \log_2 n`,
      r`a \circ b \Rightarrow c`,
      r`\boxed{x+1}`,
      r`\color{red}{x}`,
      r`\overset{def}{=}`,
      r`x \equiv 1 \pmod{n}`,
      r`\mathrm{d}x`,
      r`\displaystyle \sum_{i} x_i`,
      r`\lfloor x \rfloor`
    ]) {
      expect(squash(same(tex)), tex).toBe(squash(tex))
    }
  })

  it('garde une espace entre une fonction et la lettre qui suit', () => {
    expect(same(r`\sin x`)).toBe(r`\sin x`)
    expect(same(r`\mathbb{E}[X]`)).toBe(r`\mathbb{E}[X]`)
  })

  it('garde les accolades d’ensemble et les caractères réservés échappés', () => {
    expect(same(r`\{1,2\}`)).toBe(r`\{1,2\}`)
    expect(same(r`50\%`)).toBe(r`50\%`)
    expect(same(r`\left\{ x \right\}`)).toBe(r`\left\{ x \right\}`)
  })

  it('accepte les arguments d’un seul caractère', () => {
    expect(same(r`\frac12`)).toBe(r`\frac{1}{2}`)
    expect(same(r`\sqrt x`)).toBe(r`\sqrt{x}`)
  })

  it('matrice : pas de ligne vide pour un saut de ligne final', () => {
    const ast = parseTexToAst(r`\begin{pmatrix} a & b \\ c & d \\ \end{pmatrix}`)
    expect(ast && ast[0].kind === 'matrix' && ast[0].rows.length).toBe(2)
  })

  it('toutes les formules du catalogue se relisent', () => {
    for (const item of MATH_CATALOG) {
      if (/\$\{?\d/.test(item.tex)) continue
      expect(parseTexToAst(item.tex), item.id).not.toBeNull()
    }
  })
})
