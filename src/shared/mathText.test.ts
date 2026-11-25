import { describe, it, expect } from 'vitest'
import { hasMath, splitMath } from './mathText'

describe('formules d’un texte', () => {
  it('dans la ligne et à part, dans l’ordre', () => {
    expect(splitMath('Soit $x^2$ et $$y$$ puis \\(z\\) et \\[w\\].')).toEqual([
      { math: false, text: 'Soit ' },
      { math: true, tex: 'x^2', display: false },
      { math: false, text: ' et ' },
      { math: true, tex: 'y', display: true },
      { math: false, text: ' puis ' },
      { math: true, tex: 'z', display: false },
      { math: false, text: ' et ' },
      { math: true, tex: 'w', display: true },
      { math: false, text: '.' }
    ])
  })

  it('rien à dessiner : texte tel quel', () => {
    expect(hasMath('un prix de 5 $')).toBe(false)
    expect(splitMath('un prix de 5 $')).toEqual([{ math: false, text: 'un prix de 5 $' }])
    expect(splitMath('')).toEqual([])
  })

  it('le texte autour n’est jamais perdu', () => {
    const text = 'a \\$5 b $x$ c $y'
    const joined = splitMath(text)
      .map((p) => (p.math ? '$' + p.tex + '$' : p.text))
      .join('')
    expect(joined).toBe(text)
  })
})
