import { describe, expect, it } from 'vitest'
import { insertAtDocumentStart, installMemoryStorage } from './previewStorage'

/** Fenêtre d'origine opaque : lire localStorage lève une erreur, comme dans l'aperçu isolé. */
function opaqueWindow(): Window {
  const win = {}
  for (const name of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(win, name, {
      configurable: true,
      get() {
        throw new Error('SecurityError')
      }
    })
  }
  return win as Window
}

describe('stockage en mémoire de l’aperçu', () => {
  it('remplace un stockage refusé, comme un vrai', () => {
    const win = opaqueWindow()
    installMemoryStorage(win)
    const s = win.localStorage
    s.setItem('score', 3 as unknown as string)
    expect(s.getItem('score')).toBe('3')
    expect(s.getItem('absent')).toBeNull()
    expect(s.length).toBe(1)
    expect(s.key(0)).toBe('score')
    expect(s.key(5)).toBeNull()
    s.removeItem('score')
    expect(s.length).toBe(0)
    s.setItem('a', '1')
    s.clear()
    expect(s.getItem('a')).toBeNull()
  })

  it('deux stockages séparés, clés piégées sans effet', () => {
    const win = opaqueWindow()
    installMemoryStorage(win)
    win.localStorage.setItem('k', 'l')
    expect(win.sessionStorage.getItem('k')).toBeNull()
    expect(win.localStorage.getItem('__proto__')).toBeNull()
    expect(win.localStorage.getItem('toString')).toBeNull()
    win.localStorage.setItem('__proto__', 'x')
    expect(win.localStorage.getItem('__proto__')).toBe('x')
  })

  it('un stockage qui marche est gardé', () => {
    const real = { getItem: () => 'vrai' }
    const win = { localStorage: real, sessionStorage: real } as unknown as Window
    installMemoryStorage(win)
    expect(win.localStorage).toBe(real)
  })

  it('autonome : sa source s’exécute seule (injectée dans l’iframe)', () => {
    const fn = new Function(
      'return ' + installMemoryStorage.toString()
    )() as typeof installMemoryStorage
    const win = opaqueWindow()
    fn(win)
    win.localStorage.setItem('a', 'b')
    expect(win.localStorage.getItem('a')).toBe('b')
  })
})

describe('insertion au début du document', () => {
  const F = '<script>x</script>'
  it('début du <head>, avant les scripts de la note', () => {
    expect(
      insertAtDocumentStart('<!DOCTYPE html><html><head lang="fr"><script>n()</script></head>', F)
    ).toBe('<!DOCTYPE html><html><head lang="fr">' + F + '<script>n()</script></head>')
  })
  it('sans <head> : après <html>, sinon après le doctype, sinon en tête', () => {
    expect(insertAtDocumentStart('<html class="a"><body></body></html>', F)).toBe(
      '<html class="a">' + F + '<body></body></html>'
    )
    expect(insertAtDocumentStart('<!doctype html><p>a</p>', F)).toBe(
      '<!doctype html>' + F + '<p>a</p>'
    )
    expect(insertAtDocumentStart('<p>a</p>', F)).toBe(F + '<p>a</p>')
  })
  it('<header> n’est pas <head>', () => {
    expect(insertAtDocumentStart('<header>t</header>', F)).toBe(F + '<header>t</header>')
  })
})
