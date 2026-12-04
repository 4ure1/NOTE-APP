// Recherche dans un PDF (Ctrl+F du lecteur) : logique pure, sans DOM ni pdf.js.
// Le texte d'une page est celui de sa couche de texte : morceaux de getTextContent mis bout à bout,
// une espace après un morceau de fin de ligne (`hasEOL`, rendu en <br> par pdf.js).

export interface TextMatch {
  /** Position dans le texte d'origine (début inclus, fin exclue). */
  start: number
  end: number
}

export interface PdfSearchHit {
  page: number
  /** Rang de l'occurrence dans sa page (0 = première). */
  index: number
}

interface Folded {
  folded: string
  /** Pour chaque caractère replié, sa position dans le texte d'origine. */
  map: number[]
}

/**
 * Texte replié pour la recherche : sans accents ni majuscules, ligatures décomposées (ﬁ → fi),
 * suites d'espaces réduites à une seule.
 */
export function foldForSearch(text: string): Folded {
  let folded = ''
  const map: number[] = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (/\s/.test(ch)) {
      if (folded.endsWith(' ')) continue
      folded += ' '
      map.push(i)
      continue
    }
    const d = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    for (const c of d) {
      folded += c
      map.push(i)
    }
  }
  return { folded, map }
}

/** Requête repliée comme le texte, espaces de bord retirées. */
export function foldQuery(query: string): string {
  return foldForSearch(query).folded.trim()
}

/** Occurrences (sans chevauchement) de la requête dans le texte, en positions d'origine. */
export function findTextMatches(text: string, query: string): TextMatch[] {
  const q = foldQuery(query)
  if (!q) return []
  const { folded, map } = foldForSearch(text)
  const out: TextMatch[] = []
  let from = 0
  for (;;) {
    const at = folded.indexOf(q, from)
    if (at === -1) break
    const last = at + q.length - 1
    out.push({ start: map[at], end: map[last] + 1 })
    from = at + q.length
  }
  return out
}

/** Texte d'une page tel que sa couche de texte l'affiche (voir en tête du fichier). */
export function pageTextFromItems(items: Array<{ str?: string; hasEOL?: boolean }>): string {
  let text = ''
  for (const it of items) {
    if (typeof it.str !== 'string') continue
    text += it.str
    if (it.hasEOL) text += ' '
  }
  return text
}

/** Toutes les occurrences du document, page par page (`pageTexts[0]` = page 1). */
export function buildPdfHits(
  pageTexts: ReadonlyArray<string | undefined>,
  query: string
): PdfSearchHit[] {
  const hits: PdfSearchHit[] = []
  pageTexts.forEach((text, i) => {
    if (!text) return
    const n = findTextMatches(text, query).length
    for (let k = 0; k < n; k++) hits.push({ page: i + 1, index: k })
  })
  return hits
}

/** Occurrence suivante / précédente, en boucle ; -1 s'il n'y en a aucune. */
export function stepHit(current: number, total: number, delta: number): number {
  if (total <= 0) return -1
  if (current < 0) return delta < 0 ? total - 1 : 0
  return (((current + delta) % total) + total) % total
}

/** Première occurrence à partir d'une page (pour commencer là où l'on lit). */
export function firstHitFromPage(hits: ReadonlyArray<PdfSearchHit>, page: number): number {
  if (hits.length === 0) return -1
  const i = hits.findIndex((h) => h.page >= page)
  return i === -1 ? 0 : i
}

/**
 * Position dans des morceaux mis bout à bout → (morceau, décalage). `atEnd` : une fin d'occurrence
 * qui tombe pile à la jonction reste dans le morceau précédent.
 */
export function pieceAt(
  lengths: ReadonlyArray<number>,
  offset: number,
  atEnd = false
): { piece: number; offset: number } | null {
  let base = 0
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]
    if (atEnd ? offset <= base + len : offset < base + len)
      return { piece: i, offset: offset - base }
    base += len
  }
  return null
}
