/**
 * Éléments de la barre d'insertion. Un élément « snippet » reprend le snippet du même préfixe (celui de
 * l'utilisateur s'il l'a redéfini, sinon celui de l'app, ou un snippet à nombre) : un seul endroit décrit
 * chaque bloc. Un élément « html » est inséré tel quel (icône, image).
 */
import { generateDynamicSnippets } from './dynamicSnippets'

export interface SnippetItem {
  kind: 'snippet'
  id: string
  label: string
  prefix: string
}

export interface HtmlItem {
  kind: 'html'
  id: string
  label: string
  html: string
  /** Icône : posée dans le vide d'un canvas, elle devient une carte à relier. */
  icon?: boolean
  /** Forme : html est un canvas qui la contient (voir previewInsert.ts). */
  node?: boolean
}

export interface MathItem {
  kind: 'math'
  id: string
  label: string
  mathId: string
  tex: string
  snippet: string
}

export type InsertItem = SnippetItem | HtmlItem | MathItem

const snippet = (label: string, prefix: string): SnippetItem => ({
  kind: 'snippet',
  id: prefix,
  label,
  prefix
})

export const TEXT_ITEMS: InsertItem[] = [
  snippet('Titre', 'h2'),
  snippet('Sous-titre', 'h3'),
  { kind: 'html', id: 'p', label: 'Paragraphe', html: '<p>Texte</p>' },
  {
    kind: 'html',
    id: 'blockquote',
    label: 'Citation',
    html: '<blockquote><p>Citation</p></blockquote>'
  },
  snippet('Chapitre', 'divider'),
  snippet('Bloc repliable', 'details')
]

export const LIST_ITEMS: InsertItem[] = [
  snippet('Puces', 'ul-3'),
  snippet('Numéros', 'ol-3'),
  snippet('Étapes', 'etapes-3')
]

export const CARD_ITEMS: InsertItem[] = [
  snippet('Encadré', 'step'),
  snippet('À retenir', 'result'),
  snippet('Attention', 'note'),
  snippet('Cartes de couleur', 'cardf-3'),
  snippet('Deux colonnes', 'duo'),
  snippet('Question', 'qcm')
]

export const CODE_ITEMS: InsertItem[] = [
  snippet('Java', 'code-java'),
  snippet('Python', 'code-py'),
  snippet('C', 'code-c'),
  snippet('Autre langage', 'code')
]

export const CANVAS_ITEM: InsertItem = snippet('Canvas', 'canvas-3')

/** Familles « à nombre » montrées avec un exemple (le nombre se change en tapant /table-4-2…). */
const DYNAMIC_EXAMPLES = [
  'table-3-3',
  'cards-3',
  'cardf-3',
  'canvas-3',
  'etapes-3',
  'ul-3',
  'ol-3',
  'qcm-3',
  'colonnes-2'
]

export interface InsertGroup {
  category: string
  items: Array<SnippetItem & { description: string }>
}

/** Tous les snippets HTML (ceux de l'utilisateur compris), par catégorie, filtrés par la recherche. */
export function groupAllSnippets(
  snippets: Array<SnippetLike & { name?: string; description?: string; category?: string }>,
  query: string
): InsertGroup[] {
  const q = plain(query.trim().replace(/^\//, ''))
  const dynamic = DYNAMIC_EXAMPLES.map((p) => generateDynamicSnippets(p)[0]).filter(
    (s) => s && !snippets.some((own) => own.prefix === s.prefix)
  )
  const groups = new Map<string, InsertGroup>()
  const seen = new Set<string>()
  for (const s of [...snippets, ...dynamic]) {
    if (!s || !s.prefix || s.scope === 'markdown' || seen.has(s.prefix)) continue
    seen.add(s.prefix)
    const label = s.name || s.prefix
    const description = s.description || ''
    if (q && !plain(s.prefix + ' ' + label + ' ' + description).includes(q)) continue
    const category = s.category || 'Autres'
    const group = groups.get(category) ?? { category, items: [] }
    group.items.push({ kind: 'snippet', id: s.prefix, label, prefix: s.prefix, description })
    groups.set(category, group)
  }
  return Array.from(groups.values())
}

export function tableItem(columns: number, rows: number): SnippetItem {
  return snippet(`Tableau ${columns} × ${rows}`, `table-${columns}-${rows}`)
}

/** Grille de choix d'un tableau. */
export const TABLE_GRID = { columns: 8, rows: 6 }

interface SnippetLike {
  prefix: string
  scope?: string
  body: string[] | string
}

/** Snippet HTML d'un préfixe : d'abord la liste (utilisateur et app), sinon un snippet à nombre. */
export function findInsertSnippet<T extends SnippetLike>(
  prefix: string,
  snippets: T[]
): SnippetLike | null {
  const own = snippets.find((s) => s && s.prefix === prefix && s.scope !== 'markdown')
  if (own) return own
  return (
    generateDynamicSnippets(prefix).find((s) => s.prefix === prefix && s.scope !== 'markdown') ||
    null
  )
}

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

/** Éléments dont le nom ou le préfixe contient la recherche. */
export function filterInsertItems(items: InsertItem[], query: string): InsertItem[] {
  const q = plain(query.trim())
  return q ? items.filter((i) => plain(i.label + ' ' + i.id).includes(q)) : items
}
