/**
 * Aperçu isolé (origine opaque, chantier 3b-2c) : `localStorage` et `sessionStorage` y lèvent une erreur.
 * Le script d'une note qui s'en sert reçoit à la place un stockage en mémoire, vidé à chaque rendu : rien
 * n'est partagé avec l'app ni entre deux notes.
 */

/**
 * Pose les deux stockages en mémoire. Fonction autonome (aucun import, aucune constante externe) : sa
 * source est injectée dans l'iframe, avant tout script de la note.
 */
export function installMemoryStorage(win: Window): void {
  const make = (): Storage => {
    let data: Record<string, string> = Object.create(null)
    const store = {
      getItem(key: string): string | null {
        const k = String(key)
        return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null
      },
      setItem(key: string, value: string): void {
        data[String(key)] = String(value)
      },
      removeItem(key: string): void {
        delete data[String(key)]
      },
      clear(): void {
        data = Object.create(null)
      },
      key(index: number): string | null {
        const keys = Object.keys(data)
        return index >= 0 && index < keys.length ? keys[index] : null
      },
      get length(): number {
        return Object.keys(data).length
      }
    }
    return store as Storage
  }
  for (const name of ['localStorage', 'sessionStorage']) {
    let usable = false
    try {
      usable = !!(win as unknown as Record<string, unknown>)[name]
    } catch {
      usable = false
    }
    if (usable) continue
    try {
      Object.defineProperty(win, name, { value: make(), configurable: true })
    } catch (err) {
      console.warn('[Aperçu] stockage en mémoire impossible', name, err)
    }
  }
}

/**
 * Insère un fragment au tout début du document (début du <head>, sinon après <html>, sinon après le doctype),
 * pour qu'il passe avant les scripts de la note. Le doctype reste en tête (sinon : mode quirks).
 */
export function insertAtDocumentStart(html: string, fragment: string): string {
  const at = (re: RegExp): number => {
    const m = re.exec(html)
    return m ? m.index + m[0].length : -1
  }
  let index = at(/<head\b[^>]*>/i)
  if (index < 0) index = at(/<html\b[^>]*>/i)
  if (index < 0) index = at(/^\s*<!doctype[^>]*>/i)
  if (index < 0) index = 0
  return html.slice(0, index) + fragment + html.slice(index)
}
