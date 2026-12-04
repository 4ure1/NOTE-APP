// Dépôt sur la zone principale (barre latérale exclue) : quoi accepter et où ça s'ouvre.
// Logique pure : l'app la branche sur les événements de glisser de la fenêtre (en capture), pas sur
// une zone ajoutée pendant le glisser.

export type DropZone = 'here' | 'side'

/** Note ou PDF de la barre latérale, fichier du PC, lien (vidéo YouTube). */
export function acceptsDrag(types: ReadonlyArray<string> | null | undefined): boolean {
  if (!types) return false
  return (
    types.includes('application/x-note-path') ||
    types.includes('Files') ||
    types.includes('text/uri-list')
  )
}

/**
 * Tiers gauche : « remplacer ici » ; deux tiers droits : « ouvrir à côté ». Sans note ouverte, tout
 * ouvre ici. `null` hors de la zone.
 */
export function dropZoneAt(
  x: number,
  y: number,
  rect: { left: number; top: number; width: number; height: number },
  hasOpenNote: boolean
): DropZone | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  if (x < rect.left || x > rect.left + rect.width || y < rect.top || y > rect.top + rect.height) {
    return null
  }
  if (!hasOpenNote) return 'here'
  return x - rect.left < rect.width / 3 ? 'here' : 'side'
}
