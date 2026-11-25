import { beforeEach, describe, expect, it } from 'vitest'
import { swapVaultSession } from './vaultSession'

const FILES = 'app_last_selected_files'

describe('session par coffre', () => {
  beforeEach(() => localStorage.clear())

  it('premier passage : rien n’est perdu', () => {
    localStorage.setItem(FILES, '["a.html"]')
    swapVaultSession(localStorage, 'A')
    expect(localStorage.getItem(FILES)).toBe('["a.html"]')
  })

  it('autre coffre : notes ouvertes mises de côté, reprises au retour', () => {
    localStorage.setItem(FILES, '["a.html"]')
    swapVaultSession(localStorage, 'A')
    swapVaultSession(localStorage, 'B')
    expect(localStorage.getItem(FILES)).toBeNull()
    localStorage.setItem(FILES, '["b.html"]')
    swapVaultSession(localStorage, 'A')
    expect(localStorage.getItem(FILES)).toBe('["a.html"]')
    swapVaultSession(localStorage, 'B')
    expect(localStorage.getItem(FILES)).toBe('["b.html"]')
  })

  it('même coffre : rien ne change ; les autres réglages ne bougent jamais', () => {
    localStorage.setItem('app_theme', 'x')
    swapVaultSession(localStorage, 'A')
    localStorage.setItem(FILES, '["a.html"]')
    swapVaultSession(localStorage, 'A')
    expect(localStorage.getItem(FILES)).toBe('["a.html"]')
    swapVaultSession(localStorage, 'B')
    expect(localStorage.getItem('app_theme')).toBe('x')
  })
})
