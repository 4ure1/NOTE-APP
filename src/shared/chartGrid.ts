/**
 * Tableau de données de la fenêtre « Graphique » : cases éditables à la place de la zone de texte.
 * Le texte (`rawData`, lu par statsChart.ts) reste le format enregistré dans la note : le tableau
 * en est lu et y est réécrit, les graphiques existants ne changent pas.
 */

export interface ChartGrid {
  /** Première ligne = noms des colonnes (Mois ; Ventes ; Coûts). */
  hasHeader: boolean
  /** Lignes de cases, toutes de la même largeur. */
  rows: string[][]
}

const isNumber = (s: string): boolean => {
  const t = s.trim().replace(/\s+/g, '').replace(',', '.')
  return t !== '' && Number.isFinite(Number(t))
}

/** Découpe une ligne : tabulation (copie d'Excel), puis `;` ou `|`, puis virgule, puis espaces. */
function splitLine(line: string): string[] {
  if (line.indexOf('\t') !== -1) return line.split('\t').map((c) => c.trim())
  if (/[;|]/.test(line)) return line.split(/[;|]/).map((c) => c.trim())
  // « Lundi, 12 » ou « 12, 15, 18 » : virgule séparatrice si elle est suivie d'une espace
  // (« 3,5 » reste un nombre décimal à la française)
  if (/,\s/.test(line)) return line.split(/,\s*/).map((c) => c.trim())
  const parts = line.trim().split(/\s+/)
  if (parts.length === 2 && parts.every(isNumber)) return parts
  return [line.trim()]
}

/** Toutes les lignes à la même largeur (au moins une case). */
export function padGrid(rows: string[][], minCols = 1): string[][] {
  const width = Math.max(minCols, ...rows.map((r) => r.length))
  return rows.map((r) => r.concat(Array.from({ length: width - r.length }, () => '')))
}

/** Texte (rawData ou collage depuis Excel / une note) → tableau. */
export function gridFromText(raw: string): ChartGrid {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim() !== '')
  if (!lines.length) return { hasHeader: false, rows: [['', '']] }
  let rows = lines.map(splitLine)
  // Une seule ligne de nombres (« 12, 15, 18 ») : une valeur par ligne, plus lisible en tableau
  if (rows.length === 1 && rows[0].length > 2 && rows[0].every(isNumber)) {
    rows = rows[0].map((v) => [v])
  }
  rows = padGrid(rows)
  const first = rows[0]
  const hasHeader =
    rows.length >= 2 &&
    first.every((c) => c === '' || !isNumber(c)) &&
    first.some((c) => c !== '') &&
    rows.slice(1).some((r) => r.some(isNumber))
  return { hasHeader, rows }
}

/** Tableau → texte lu par les graphiques (`A; 12` par ligne, une valeur par ligne pour une colonne). */
export function gridToText(grid: ChartGrid): string {
  const out: string[] = []
  grid.rows.forEach((row, idx) => {
    const cells = row.map((c) => c.replace(/[;\r\n\t|]/g, ' ').trim())
    while (cells.length && cells[cells.length - 1] === '') cells.pop()
    if (!cells.length) return
    if (idx === 0 && grid.hasHeader && cells.every((c) => c === '')) return
    out.push(cells.join('; '))
  })
  return out.join('\n')
}

/** Noms des colonnes affichés : ceux de la ligne d'en-tête, sinon d'après le type de graphique. */
export function columnNames(grid: ChartGrid, type: string): string[] {
  const width = grid.rows[0] ? grid.rows[0].length : 0
  const names: string[] = []
  for (let i = 0; i < width; i++) {
    const head = grid.hasHeader ? (grid.rows[0][i] || '').trim() : ''
    if (head) names.push(head)
    else if (type === 'scatter') names.push(i === 0 ? 'X' : i === 1 ? 'Y' : 'Col. ' + (i + 1))
    else if (type === 'hist' || type === 'boxplot' || type === 'stemleaf') {
      names.push(width === 1 ? 'Valeurs' : 'Col. ' + (i + 1))
    } else names.push(i === 0 ? 'Étiquette' : width > 2 ? 'Série ' + i : 'Valeur')
  }
  return names
}

export function addRow(grid: ChartGrid, at = grid.rows.length): ChartGrid {
  const width = grid.rows[0] ? grid.rows[0].length : 1
  const rows = grid.rows.slice()
  rows.splice(
    at,
    0,
    Array.from({ length: width }, () => '')
  )
  return { ...grid, rows }
}

export function removeRow(grid: ChartGrid, at: number): ChartGrid {
  if (grid.rows.length <= 1) return { ...grid, rows: [grid.rows[0].map(() => '')] }
  return { ...grid, rows: grid.rows.filter((_, i) => i !== at) }
}

export function addColumn(grid: ChartGrid): ChartGrid {
  return { ...grid, rows: grid.rows.map((r) => r.concat('')) }
}

export function removeColumn(grid: ChartGrid, col: number): ChartGrid {
  const width = grid.rows[0] ? grid.rows[0].length : 0
  if (width <= 1) return grid
  return { ...grid, rows: grid.rows.map((r) => r.filter((_, i) => i !== col)) }
}

export function setCell(grid: ChartGrid, row: number, col: number, value: string): ChartGrid {
  const rows = grid.rows.map((r, i) => (i === row ? r.map((c, j) => (j === col ? value : c)) : r))
  return { ...grid, rows }
}

/**
 * Collage de plusieurs cases (copie d'Excel ou d'un tableau) à partir de la case (row, col) :
 * le tableau s'agrandit si besoin. Renvoie null pour un simple texte d'une case (collage normal).
 */
export function pasteIntoGrid(
  grid: ChartGrid,
  row: number,
  col: number,
  text: string
): ChartGrid | null {
  const lines = text.split(/\r?\n/).filter((l, i, all) => l !== '' || i < all.length - 1)
  if (lines.length <= 1 && text.indexOf('\t') === -1 && !/[;|]/.test(text)) return null
  const block = lines.map(splitLine)
  let rows = grid.rows.map((r) => r.slice())
  const needRows = row + block.length
  const needCols = col + Math.max(...block.map((b) => b.length))
  while (rows.length < needRows) rows.push([])
  rows = padGrid(rows, Math.max(needCols, rows[0] ? rows[0].length : 1))
  block.forEach((cells, i) => {
    cells.forEach((c, j) => {
      rows[row + i][col + j] = c
    })
  })
  return { ...grid, rows }
}
