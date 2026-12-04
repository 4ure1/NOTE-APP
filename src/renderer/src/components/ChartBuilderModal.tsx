import React, { useMemo, useRef, useState } from 'react'
import Modal from './Modal'
import { XIcon } from './Icons'
import {
  DEFAULT_CHART_SPEC,
  extractTablesFromHtml,
  inferChartSpecFromRawData,
  normalizeChartSpec,
  renderChartFigureHtml,
  renderChartSvg,
  type ChartSpec,
  type ChartTheme,
  type ChartType,
  type NormalizedChartSpec
} from '../utils/statsChart'
import {
  addColumn,
  addRow,
  columnNames,
  gridFromText,
  gridToText,
  pasteIntoGrid,
  removeColumn,
  removeRow,
  setCell,
  type ChartGrid
} from '../utils/chartGrid'

interface ChartBuilderModalProps {
  isOpen: boolean
  initialSpec?: Partial<ChartSpec> | null
  noteHtml?: string
  isEditing?: boolean
  onClose: () => void
  onSubmit: (html: string) => void
}

// ---------- Types de graphiques : cartes avec mini-dessin, rangées par usage ----------
interface TypeInfo {
  id: ChartType
  label: string
  hint: string
  icon: React.ReactElement
}

const ic = (children: React.ReactNode): React.ReactElement => (
  <svg
    viewBox="0 0 32 22"
    width="32"
    height="22"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

const TYPE_GROUPS: Array<{ title: string; types: TypeInfo[] }> = [
  {
    title: 'Données',
    types: [
      {
        id: 'bar',
        label: 'Barres',
        hint: 'Une étiquette par ligne, puis une valeur par série (colonnes).',
        icon: ic(
          <>
            <path d="M5 19V11M12 19V5M19 19V9M26 19V13" strokeWidth="3.2" />
          </>
        )
      },
      {
        id: 'line',
        label: 'Courbe',
        hint: 'Une étiquette (ou un X) par ligne, puis une valeur par série.',
        icon: ic(<path d="M3 17 L10 10 L16 13 L23 5 L29 8" />)
      },
      {
        id: 'scatter',
        label: 'Nuage',
        hint: 'Deux colonnes de nombres : X et Y. Point moyen et régression en option.',
        icon: ic(
          <>
            <circle cx="6" cy="16" r="1.6" />
            <circle cx="11" cy="12" r="1.6" />
            <circle cx="15" cy="14" r="1.6" />
            <circle cx="20" cy="8" r="1.6" />
            <circle cx="26" cy="6" r="1.6" />
          </>
        )
      },
      {
        id: 'pie',
        label: 'Camembert',
        hint: 'Une étiquette et une valeur positive par ligne.',
        icon: ic(
          <>
            <circle cx="16" cy="11" r="8" />
            <path d="M16 3v8h8" />
          </>
        )
      }
    ]
  },
  {
    title: 'Statistiques',
    types: [
      {
        id: 'hist',
        label: 'Histogramme',
        hint: 'Une colonne de valeurs, réparties automatiquement en classes.',
        icon: ic(<path d="M4 19V12H10V7H16V4H22V10H28V19Z" />)
      },
      {
        id: 'boxplot',
        label: 'Boîte',
        hint: 'Une colonne de valeurs : médiane, quartiles et extrêmes.',
        icon: ic(
          <>
            <path d="M3 11H9M23 11H29M3 7v8M29 7v8" />
            <rect x="9" y="6" width="14" height="10" rx="1" />
            <path d="M15 6v10" />
          </>
        )
      },
      {
        id: 'stemleaf',
        label: 'Tige / feuilles',
        hint: 'Une colonne de nombres, classés par dizaines.',
        icon: ic(<path d="M10 3v16M5 6h2M5 11h2M5 16h2M13 6h12M13 11h8M13 16h14" />)
      },
      {
        id: 'normal',
        label: 'Loi normale',
        hint: 'Moyenne, écart-type et intervalle [a ; b] à colorier.',
        icon: ic(<path d="M2 19C9 19 10 4 16 4S23 19 30 19" />)
      }
    ]
  },
  {
    title: 'Fonctions',
    types: [
      {
        id: 'func',
        label: 'Courbe f(x)',
        hint: 'Une fonction de x par ligne, intégrale hachurée en option.',
        icon: ic(
          <>
            <path d="M3 11H29M16 2V20" strokeOpacity="0.45" />
            <path d="M4 19C10 19 12 3 16 11S23 3 28 3" />
          </>
        )
      }
    ]
  }
]

const ALL_TYPES = TYPE_GROUPS.flatMap((g) => g.types)
const DATA_TYPES: ChartType[] = ['bar', 'line', 'scatter', 'pie', 'hist', 'boxplot', 'stemleaf']

const PALETTES: Array<{ name: string; primary: string; secondary: string }> = [
  { name: 'Classique', primary: '#569cd6', secondary: '#f59e0b' },
  { name: 'Océan', primary: '#38bdf8', secondary: '#34d399' },
  { name: 'Forêt', primary: '#34d399', secondary: '#a78bfa' },
  { name: 'Corail', primary: '#fb7185', secondary: '#38bdf8' },
  { name: 'Pastel', primary: '#93c5fd', secondary: '#fda4af' },
  { name: 'Contraste', primary: '#facc15', secondary: '#ef4444' },
  { name: 'Mono', primary: '#a1a1aa', secondary: '#e4e4e7' }
]

const SIZES = [
  { label: 'Compact', w: 460, h: 260 },
  { label: 'Standard', w: 580, h: 330 },
  { label: 'Large', w: 760, h: 420 }
]

const FUNC_PRESETS: Array<{ label: string; expr: string }> = [
  { label: 'x² et droite', expr: 'x^2 - 2\n0.5*x + 1' },
  { label: 'sin et cos', expr: 'sin(x)\ncos(x)' },
  { label: 'Gaussienne', expr: 'exp(-x^2 / 2)' },
  { label: '1/x', expr: '1/x' }
]

// Styles de la fenêtre : couleurs du thème de l'app (base.css), jamais codées en dur
const CSS = `
.nf-cb{display:flex;flex-direction:column;min-height:0;flex:1;font-size:var(--fs-sm);}
.nf-cb-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--border-subtle);}
.nf-cb-head h2{margin:0;font-size:var(--fs-lg);font-weight:600;color:var(--text-strong);}
.nf-cb-head p{margin:2px 0 0;color:var(--text-muted);font-size:var(--fs-xs);}
.nf-cb-x{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;border:0;background:transparent;color:var(--text-muted);cursor:pointer;}
.nf-cb-x:hover{background:var(--element-bg-hover);color:var(--text-strong);}
.nf-cb-body{display:grid;grid-template-columns:minmax(0,1fr) 380px;min-height:0;flex:1;}
.nf-cb-stage{display:flex;flex-direction:column;gap:10px;padding:16px;min-width:0;background:var(--surface-sunken);border-right:1px solid var(--border-subtle);overflow:auto;}
.nf-cb-canvas{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:320px;padding:14px;border-radius:10px;background:var(--page-bg);border:1px solid var(--border-subtle);}
.nf-cb-canvas svg{max-width:100%;height:auto;}
.nf-cb-stats{margin-top:8px;color:var(--text-secondary);text-align:center;font-size:var(--fs-xs);}
.nf-cb-side{overflow:auto;padding:14px 16px 18px;display:flex;flex-direction:column;gap:16px;}
.nf-cb-sec{display:flex;flex-direction:column;gap:8px;}
.nf-cb-sec>h3{margin:0;font-size:var(--fs-xs);font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--text-muted);}
.nf-cb-group{font-size:11px;color:var(--text-muted);margin-top:2px;}
.nf-cb-types{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;}
.nf-cb-type{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 6px;border-radius:9px;border:1px solid var(--border-subtle);background:var(--surface-control);color:var(--text-secondary);cursor:pointer;font:inherit;font-size:11px;transition:border-color .12s,background .12s,color .12s;}
.nf-cb-type:hover{border-color:var(--border-strong);color:var(--text-strong);}
.nf-cb-type.on{border-color:var(--accent-color);background:var(--element-active);color:var(--accent-strong);}
.nf-cb-hint{margin:0;padding:8px 10px;border-radius:8px;background:var(--surface-control);color:var(--text-secondary);font-size:var(--fs-xs);line-height:1.45;}
.nf-cb-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.nf-cb-seg{display:inline-flex;padding:2px;border-radius:8px;background:var(--surface-control);border:1px solid var(--border-subtle);}
.nf-cb-seg button{border:0;background:transparent;color:var(--text-secondary);padding:4px 10px;border-radius:6px;cursor:pointer;font:inherit;font-size:var(--fs-xs);}
.nf-cb-seg button.on{background:var(--element-active);color:var(--text-strong);}
.nf-cb-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:7px;border:1px solid var(--border-subtle);background:var(--surface-control);color:var(--text-secondary);cursor:pointer;font:inherit;font-size:var(--fs-xs);}
.nf-cb-btn:hover{border-color:var(--border-strong);color:var(--text-strong);}
.nf-cb-btn.accent{border-color:var(--accent-color);color:var(--accent-strong);}
.nf-cb-sel{padding:5px 8px;border-radius:7px;border:1px solid var(--border-subtle);background:var(--surface-control);color:var(--text-secondary);font:inherit;font-size:var(--fs-xs);max-width:100%;}
.nf-cb-field{display:flex;flex-direction:column;gap:4px;color:var(--text-muted);font-size:var(--fs-xs);}
.nf-cb-in{width:100%;box-sizing:border-box;padding:6px 9px;border-radius:7px;border:1px solid var(--border-input);background:var(--surface-input);color:var(--text-primary);font:inherit;font-size:var(--fs-sm);}
.nf-cb-in:focus,.nf-cb-cell:focus{outline:none;border-color:var(--accent-color);}
.nf-cb-mono{font-family:var(--font-mono);font-size:12.5px;resize:vertical;line-height:1.5;}
.nf-cb-2{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.nf-cb-grid{border:1px solid var(--border-subtle);border-radius:9px;overflow:auto;max-height:260px;background:var(--surface-input);}
.nf-cb-grid table{border-collapse:collapse;width:100%;table-layout:fixed;margin:0;border:0;}
.nf-cb-grid th,.nf-cb-grid td{padding:0;border:0;border-bottom:1px solid var(--border-subtle);height:auto;min-width:0;}
.nf-cb-grid th{position:sticky;top:0;z-index:1;background:var(--surface-control);font-weight:600;font-size:11px;color:var(--text-muted);text-align:left;}
.nf-cb-grid th>div{display:flex;align-items:center;justify-content:space-between;padding:5px 8px;gap:4px;}
.nf-cb-cell{width:100%;box-sizing:border-box;border:1px solid transparent;background:transparent;color:var(--text-primary);padding:5px 8px;font:inherit;font-size:var(--fs-sm);}
.nf-cb-cell.num{text-align:right;font-variant-numeric:tabular-nums;}
.nf-cb-cell.head{font-weight:600;color:var(--text-strong);}
.nf-cb-del{border:0;background:transparent;color:var(--text-muted);cursor:pointer;opacity:0;padding:0 4px;font-size:13px;line-height:1;}
.nf-cb-grid tr:hover .nf-cb-del,.nf-cb-grid th:hover .nf-cb-del{opacity:.8;}
.nf-cb-del:hover{color:var(--danger-color);opacity:1;}
.nf-cb-gutter{width:26px;text-align:center;}
.nf-cb-note{color:var(--text-muted);font-size:11px;margin:0;}
.nf-cb-pal{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;}
.nf-cb-palbtn{display:flex;flex-direction:column;gap:5px;align-items:flex-start;padding:7px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--surface-control);color:var(--text-secondary);cursor:pointer;font:inherit;font-size:11px;}
.nf-cb-palbtn.on{border-color:var(--accent-color);color:var(--text-strong);}
.nf-cb-palbtn span.sw{display:flex;gap:3px;}
.nf-cb-palbtn span.sw i{width:14px;height:14px;border-radius:4px;display:block;}
.nf-cb-color{display:flex;align-items:center;gap:8px;color:var(--text-secondary);font-size:var(--fs-xs);}
.nf-cb-color input{width:28px;height:22px;padding:0;border:0;background:transparent;cursor:pointer;}
.nf-cb-toggles{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;}
.nf-cb-tog{display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--text-secondary);font-size:var(--fs-xs);user-select:none;}
.nf-cb-tog input{position:absolute;opacity:0;pointer-events:none;}
.nf-cb-tog i{flex:none;width:26px;height:15px;border-radius:999px;background:var(--border-strong);position:relative;transition:background .15s;}
.nf-cb-tog i::after{content:"";position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:var(--text-strong);transition:transform .15s;}
.nf-cb-tog input:checked+i{background:var(--accent-color);}
.nf-cb-tog input:checked+i::after{transform:translateX(11px);}
.nf-cb-tog input:focus-visible+i{outline:2px solid var(--accent-color);outline-offset:2px;}
.nf-cb-range{width:100%;accent-color:var(--accent-color);}
.nf-cb details summary{cursor:pointer;color:var(--text-secondary);font-size:var(--fs-xs);}
.nf-cb details[open] summary{margin-bottom:8px;}
.nf-cb-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 18px;border-top:1px solid var(--border-subtle);}
.nf-cb-foot kbd{font-family:var(--font-mono);font-size:10.5px;padding:1px 5px;border-radius:4px;background:var(--surface-control);border:1px solid var(--border-subtle);color:var(--text-secondary);}
.nf-cb-primary{padding:7px 16px;border-radius:8px;border:0;background:var(--accent-color);color:#fff;font:inherit;font-weight:600;cursor:pointer;}
.nf-cb-primary:hover{background:var(--accent-color-hover);}
.nf-cb-ghost{padding:7px 14px;border-radius:8px;border:1px solid var(--border-subtle);background:transparent;color:var(--text-secondary);font:inherit;cursor:pointer;}
.nf-cb-ghost:hover{color:var(--text-strong);border-color:var(--border-strong);}
@media (max-width: 900px){.nf-cb-body{grid-template-columns:1fr;}.nf-cb-stage{border-right:0;border-bottom:1px solid var(--border-subtle);}}
`

const isNum = (s: string): boolean => {
  const t = s.trim().replace(',', '.')
  return t !== '' && Number.isFinite(Number(t))
}

function Toggle({
  label,
  checked,
  onChange
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}): React.ReactElement {
  return (
    <label className="nf-cb-tog">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
      {label}
    </label>
  )
}

function ChartBuilderDialog({
  initialSpec,
  noteHtml,
  isEditing,
  onClose,
  onSubmit
}: Omit<ChartBuilderModalProps, 'isOpen'>): React.ReactElement {
  const [spec, setSpec] = useState<NormalizedChartSpec>(() =>
    normalizeChartSpec(initialSpec ?? DEFAULT_CHART_SPEC)
  )
  const [grid, setGrid] = useState<ChartGrid>(() => gridFromText(spec.rawData))
  const [dataMode, setDataMode] = useState<'table' | 'text'>('table')
  const gridRef = useRef<HTMLDivElement>(null)

  const detectedTables = useMemo(() => extractTablesFromHtml(noteHtml || ''), [noteHtml])
  const preview = useMemo(() => renderChartSvg(spec), [spec])
  const typeInfo = ALL_TYPES.find((t) => t.id === spec.type) || ALL_TYPES[0]
  const usesData = DATA_TYPES.includes(spec.type)

  // Type conseillé d'après les données (montré seulement s'il diffère du type choisi)
  const suggestion = useMemo(() => {
    if (!usesData) return null
    const guess = inferChartSpecFromRawData(spec.rawData)
    if (!guess.type || guess.type === spec.type) return null
    const info = ALL_TYPES.find((t) => t.id === guess.type)
    return info ? { info, guess } : null
  }, [spec.rawData, spec.type, usesData])

  const update = <K extends keyof NormalizedChartSpec>(
    key: K,
    val: NormalizedChartSpec[K]
  ): void => {
    setSpec((prev) => ({ ...prev, [key]: val }))
  }

  // Le tableau est la vue, le texte (rawData) reste le format enregistré
  const commitGrid = (next: ChartGrid): void => {
    setGrid(next)
    setSpec((prev) => ({ ...prev, rawData: gridToText(next) }))
  }
  const setRawData = (raw: string, alsoGrid = true): void => {
    setSpec((prev) => ({ ...prev, rawData: raw }))
    if (alsoGrid) setGrid(gridFromText(raw))
  }

  const applyGuess = (guess: Partial<ChartSpec>): void => {
    setSpec((prev) => normalizeChartSpec({ ...prev, ...guess }))
    if (guess.rawData !== undefined) setGrid(gridFromText(guess.rawData))
  }

  const updateBound = (key: 'xMin' | 'xMax' | 'yMin' | 'yMax', raw: string): void => {
    if (raw.trim() === '') {
      update(key, null)
      return
    }
    const parsed = Number(raw.replace(',', '.'))
    if (Number.isFinite(parsed)) update(key, parsed)
  }

  const submit = (): void => onSubmit(renderChartFigureHtml(spec))

  const focusCell = (row: number, col: number): void => {
    window.requestAnimationFrame(() => {
      const el = gridRef.current?.querySelector<HTMLInputElement>(
        `input[data-r="${row}"][data-c="${col}"]`
      )
      el?.focus()
      el?.select()
    })
  }

  const names = columnNames(grid, spec.type)
  const width = grid.rows[0] ? grid.rows[0].length : 1

  const renderGrid = (): React.ReactElement => (
    <div className="nf-cb-grid" ref={gridRef}>
      <table>
        <thead>
          <tr>
            {names.map((n, c) => (
              <th key={c}>
                <div>
                  <span>{n}</span>
                  {width > 1 && (
                    <button
                      type="button"
                      className="nf-cb-del"
                      title="Supprimer la colonne"
                      onClick={() => commitGrid(removeColumn(grid, c))}
                    >
                      ×
                    </button>
                  )}
                </div>
              </th>
            ))}
            <th className="nf-cb-gutter" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row, r) => {
            const isHead = grid.hasHeader && r === 0
            return (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <input
                      className={'nf-cb-cell' + (isHead ? ' head' : isNum(cell) ? ' num' : '')}
                      data-r={r}
                      data-c={c}
                      value={cell}
                      placeholder={isHead ? 'Nom' : c === 0 && width > 1 ? 'Étiquette' : '0'}
                      aria-label={`${names[c]}, ligne ${r + 1}`}
                      onChange={(e) => commitGrid(setCell(grid, r, c, e.target.value))}
                      onPaste={(e) => {
                        const pasted = pasteIntoGrid(grid, r, c, e.clipboardData.getData('text'))
                        if (!pasted) return
                        e.preventDefault()
                        commitGrid(pasted)
                        // Collage d'un vrai tableau : proposer aussitôt le bon type
                        const guess = inferChartSpecFromRawData(gridToText(pasted))
                        if (guess.type && r === 0 && c === 0) {
                          setSpec((prev) =>
                            normalizeChartSpec({
                              ...prev,
                              rawData: gridToText(pasted),
                              type: guess.type,
                              xLabel: guess.xLabel ?? prev.xLabel,
                              yLabel: guess.yLabel ?? prev.yLabel
                            })
                          )
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                          // Entrée : case du dessous (nouvelle ligne au bout du tableau)
                          e.preventDefault()
                          if (r === grid.rows.length - 1) commitGrid(addRow(grid))
                          focusCell(r + 1, c)
                        } else if (e.key === 'ArrowDown' && r < grid.rows.length - 1) {
                          e.preventDefault()
                          focusCell(r + 1, c)
                        } else if (e.key === 'ArrowUp' && r > 0) {
                          e.preventDefault()
                          focusCell(r - 1, c)
                        }
                      }}
                    />
                  </td>
                ))}
                <td className="nf-cb-gutter">
                  <button
                    type="button"
                    className="nf-cb-del"
                    title="Supprimer la ligne"
                    onClick={() => commitGrid(removeRow(grid, r))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )

  const showSmooth = spec.type === 'line' || spec.type === 'func' || spec.type === 'scatter'
  const showPoints = spec.type === 'line' || spec.type === 'scatter' || spec.type === 'func'
  const showValuesToggle = spec.type !== 'func' && spec.type !== 'normal'
  const currentPalette = PALETTES.find(
    (p) =>
      p.primary === spec.primaryColor.toLowerCase() &&
      p.secondary === spec.secondaryColor.toLowerCase()
  )

  return (
    <Modal
      labelledBy="nf-cb-title"
      onClose={onClose}
      closeOnBackdrop={false}
      overlayStyle={{ zIndex: 2147483000 }}
      panelStyle={{ width: 1120, maxWidth: '97vw', height: '90vh', maxHeight: 820 }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          submit()
        }
      }}
    >
      <style>{CSS}</style>
      <div className="nf-cb">
        <div className="nf-cb-head">
          <div>
            <h2 id="nf-cb-title">{isEditing ? 'Modifier le graphique' : 'Nouveau graphique'}</h2>
            <p>{typeInfo.hint}</p>
          </div>
          <button type="button" className="nf-cb-x" onClick={onClose} aria-label="Fermer">
            <XIcon size={16} />
          </button>
        </div>

        <div className="nf-cb-body">
          {/* Aperçu */}
          <div className="nf-cb-stage">
            <div className="nf-cb-canvas">
              <div style={{ width: '100%' }} dangerouslySetInnerHTML={{ __html: preview.svg }} />
              {spec.showStats && preview.statsHtml && (
                <div
                  className="nf-cb-stats"
                  dangerouslySetInnerHTML={{ __html: preview.statsHtml }}
                />
              )}
            </div>
            <div className="nf-cb-row" style={{ justifyContent: 'space-between' }}>
              <div className="nf-cb-seg" role="group" aria-label="Taille">
                {SIZES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className={spec.width === s.w && spec.height === s.h ? 'on' : ''}
                    onClick={() => setSpec((prev) => ({ ...prev, width: s.w, height: s.h }))}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <span className="nf-cb-note">
                {spec.width} × {spec.height} px · se redimensionne aussi dans la note
              </span>
            </div>
          </div>

          {/* Réglages */}
          <div className="nf-cb-side">
            <section className="nf-cb-sec">
              <h3>Type</h3>
              {TYPE_GROUPS.map((g) => (
                <div key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div className="nf-cb-group">{g.title}</div>
                  <div className="nf-cb-types">
                    {g.types.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={'nf-cb-type' + (spec.type === t.id ? ' on' : '')}
                        aria-pressed={spec.type === t.id}
                        title={t.hint}
                        onClick={() => update('type', t.id)}
                      >
                        {t.icon}
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            <section className="nf-cb-sec">
              <h3>Données</h3>
              {spec.type === 'func' ? (
                <>
                  <div className="nf-cb-row">
                    {FUNC_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="nf-cb-btn"
                        onClick={() => update('funcExprs', p.expr)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={4}
                    className="nf-cb-in nf-cb-mono"
                    value={spec.funcExprs}
                    onChange={(e) => update('funcExprs', e.target.value)}
                    placeholder={'x^2 - 2\nsin(x)\n2*x + 1'}
                    aria-label="Fonctions, une par ligne"
                  />
                  <p className="nf-cb-note">
                    Une fonction par ligne. + − * / ^, sin, cos, tan, exp, ln, log, sqrt, abs, pi, e
                  </p>
                  <Toggle
                    label="Hachurer l’intégrale de f₁ sur [a ; b]"
                    checked={spec.shadeIntegral}
                    onChange={(v) => update('shadeIntegral', v)}
                  />
                  {spec.shadeIntegral && (
                    <div className="nf-cb-2">
                      <label className="nf-cb-field">
                        a
                        <input
                          className="nf-cb-in"
                          type="number"
                          step="any"
                          value={spec.integralFrom}
                          onChange={(e) => update('integralFrom', Number(e.target.value) || 0)}
                        />
                      </label>
                      <label className="nf-cb-field">
                        b
                        <input
                          className="nf-cb-in"
                          type="number"
                          step="any"
                          value={spec.integralTo}
                          onChange={(e) => update('integralTo', Number(e.target.value) || 0)}
                        />
                      </label>
                    </div>
                  )}
                </>
              ) : spec.type === 'normal' ? (
                <div className="nf-cb-2">
                  <label className="nf-cb-field">
                    Moyenne μ
                    <input
                      className="nf-cb-in"
                      type="number"
                      step="any"
                      value={spec.normalMu}
                      onChange={(e) => update('normalMu', Number(e.target.value) || 0)}
                    />
                  </label>
                  <label className="nf-cb-field">
                    Écart-type σ
                    <input
                      className="nf-cb-in"
                      type="number"
                      step="any"
                      min="0.001"
                      value={spec.normalSigma}
                      onChange={(e) =>
                        update('normalSigma', Math.max(0.001, Number(e.target.value) || 1))
                      }
                    />
                  </label>
                  <label className="nf-cb-field">
                    De a
                    <input
                      className="nf-cb-in"
                      type="number"
                      step="any"
                      value={spec.normalFrom}
                      onChange={(e) => update('normalFrom', Number(e.target.value) || 0)}
                    />
                  </label>
                  <label className="nf-cb-field">
                    À b
                    <input
                      className="nf-cb-in"
                      type="number"
                      step="any"
                      value={spec.normalTo}
                      onChange={(e) => update('normalTo', Number(e.target.value) || 0)}
                    />
                  </label>
                </div>
              ) : (
                <>
                  <div className="nf-cb-row" style={{ justifyContent: 'space-between' }}>
                    <div className="nf-cb-seg" role="group" aria-label="Saisie des données">
                      <button
                        type="button"
                        className={dataMode === 'table' ? 'on' : ''}
                        onClick={() => {
                          setGrid(gridFromText(spec.rawData))
                          setDataMode('table')
                        }}
                      >
                        Tableau
                      </button>
                      <button
                        type="button"
                        className={dataMode === 'text' ? 'on' : ''}
                        onClick={() => setDataMode('text')}
                      >
                        Texte
                      </button>
                    </div>
                    {detectedTables.length > 0 && (
                      <select
                        className="nf-cb-sel"
                        value=""
                        aria-label="Importer un tableau de la note"
                        onChange={(e) => {
                          const tbl = detectedTables[Number(e.target.value)]
                          if (!tbl) return
                          applyGuess({ ...tbl.suggested, rawData: tbl.rawData })
                        }}
                      >
                        <option value="">Importer un tableau de la note…</option>
                        {detectedTables.map((tbl, i) => (
                          <option key={i} value={String(i)}>
                            {tbl.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {dataMode === 'table' ? (
                    <>
                      {renderGrid()}
                      <div className="nf-cb-row">
                        <button
                          type="button"
                          className="nf-cb-btn"
                          onClick={() => {
                            commitGrid(addRow(grid))
                            focusCell(grid.rows.length, 0)
                          }}
                        >
                          + Ligne
                        </button>
                        <button
                          type="button"
                          className="nf-cb-btn"
                          onClick={() => commitGrid(addColumn(grid))}
                        >
                          + Colonne
                        </button>
                        <Toggle
                          label="1re ligne = noms"
                          checked={grid.hasHeader}
                          onChange={(v) => commitGrid({ ...grid, hasHeader: v })}
                        />
                      </div>
                      <p className="nf-cb-note">
                        Collez directement un tableau copié d’Excel ou d’une note dans une case.
                      </p>
                    </>
                  ) : (
                    <textarea
                      rows={7}
                      className="nf-cb-in nf-cb-mono"
                      value={spec.rawData}
                      onChange={(e) => setRawData(e.target.value, false)}
                      placeholder={'Jan; 10; 14\nFév; 15; 19\n\nou : 12, 15, 18, 22'}
                      aria-label="Données en texte"
                    />
                  )}

                  {suggestion && (
                    <button
                      type="button"
                      className="nf-cb-btn accent"
                      onClick={() => applyGuess(suggestion.guess)}
                      title="Appliquer le type et les axes adaptés à ces données"
                    >
                      Type conseillé pour ces données : {suggestion.info.label}
                    </button>
                  )}
                </>
              )}
            </section>

            <section className="nf-cb-sec">
              <h3>Titre et axes</h3>
              <input
                className="nf-cb-in"
                value={spec.title}
                onChange={(e) => update('title', e.target.value)}
                placeholder="Titre du graphique"
                aria-label="Titre"
              />
              {spec.type !== 'pie' && (
                <div className="nf-cb-2">
                  <input
                    className="nf-cb-in"
                    value={spec.xLabel}
                    onChange={(e) => update('xLabel', e.target.value)}
                    placeholder="Nom de l’axe X"
                    aria-label="Nom de l’axe X"
                  />
                  <input
                    className="nf-cb-in"
                    value={spec.yLabel}
                    onChange={(e) => update('yLabel', e.target.value)}
                    placeholder="Nom de l’axe Y"
                    aria-label="Nom de l’axe Y"
                  />
                </div>
              )}
            </section>

            <section className="nf-cb-sec">
              <h3>Apparence</h3>
              <div className="nf-cb-seg" role="group" aria-label="Fond">
                {(
                  [
                    { id: 'dark', label: 'Sombre' },
                    { id: 'light', label: 'Clair' },
                    { id: 'transparent', label: 'Transparent' }
                  ] as Array<{ id: ChartTheme; label: string }>
                ).map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    className={spec.theme === th.id ? 'on' : ''}
                    onClick={() => update('theme', th.id)}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
              <div className="nf-cb-pal">
                {PALETTES.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    className={'nf-cb-palbtn' + (currentPalette === p ? ' on' : '')}
                    onClick={() =>
                      setSpec((prev) => ({
                        ...prev,
                        primaryColor: p.primary,
                        secondaryColor: p.secondary
                      }))
                    }
                  >
                    <span className="sw">
                      <i style={{ background: p.primary }} />
                      <i style={{ background: p.secondary }} />
                    </span>
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="nf-cb-row" style={{ gap: 14 }}>
                <label className="nf-cb-color">
                  <input
                    type="color"
                    value={spec.primaryColor}
                    onChange={(e) => update('primaryColor', e.target.value)}
                  />
                  Couleur 1
                </label>
                <label className="nf-cb-color">
                  <input
                    type="color"
                    value={spec.secondaryColor}
                    onChange={(e) => update('secondaryColor', e.target.value)}
                  />
                  Couleur 2
                </label>
              </div>
              <div className="nf-cb-toggles">
                <Toggle
                  label="Grille"
                  checked={spec.showGrid}
                  onChange={(v) => update('showGrid', v)}
                />
                <Toggle
                  label="Légende"
                  checked={spec.showLegend}
                  onChange={(v) => update('showLegend', v)}
                />
                {showValuesToggle && (
                  <Toggle
                    label="Valeurs"
                    checked={spec.showValues}
                    onChange={(v) => update('showValues', v)}
                  />
                )}
                {showSmooth && (
                  <Toggle
                    label="Courbe lissée"
                    checked={spec.smoothCurve}
                    onChange={(v) => update('smoothCurve', v)}
                  />
                )}
                {usesData && (
                  <Toggle
                    label="Résumé statistique"
                    checked={spec.showStats}
                    onChange={(v) => update('showStats', v)}
                  />
                )}
              </div>
              {spec.type === 'scatter' && (
                <div className="nf-cb-toggles">
                  <Toggle
                    label="Régression"
                    checked={spec.showRegression}
                    onChange={(v) => update('showRegression', v)}
                  />
                  <Toggle
                    label="Point moyen G"
                    checked={spec.showMeanPoint}
                    onChange={(v) => update('showMeanPoint', v)}
                  />
                  <Toggle
                    label="Lignes x̄ et ȳ"
                    checked={spec.showMeanLines}
                    onChange={(v) => update('showMeanLines', v)}
                  />
                  <Toggle
                    label="Min et max"
                    checked={spec.showExtrema}
                    onChange={(v) => update('showExtrema', v)}
                  />
                </div>
              )}
            </section>

            <details className="nf-cb-sec">
              <summary>Réglages avancés</summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="nf-cb-2">
                  <div className="nf-cb-field">
                    Trait
                    <div className="nf-cb-seg">
                      <button
                        type="button"
                        className={spec.lineStyle === 'solid' ? 'on' : ''}
                        onClick={() => update('lineStyle', 'solid')}
                      >
                        Plein
                      </button>
                      <button
                        type="button"
                        className={spec.lineStyle === 'dashed' ? 'on' : ''}
                        onClick={() => update('lineStyle', 'dashed')}
                      >
                        Tirets
                      </button>
                    </div>
                  </div>
                  <label className="nf-cb-field">
                    Épaisseur ({spec.strokeWidth} px)
                    <input
                      className="nf-cb-range"
                      type="range"
                      min="1"
                      max="6"
                      step="0.2"
                      value={spec.strokeWidth}
                      onChange={(e) => update('strokeWidth', Number(e.target.value))}
                    />
                  </label>
                </div>
                <div className="nf-cb-2">
                  {showPoints && (
                    <label className="nf-cb-field">
                      Points ({spec.pointRadius} px)
                      <input
                        className="nf-cb-range"
                        type="range"
                        min="0"
                        max="10"
                        step="0.5"
                        value={spec.pointRadius}
                        onChange={(e) => update('pointRadius', Number(e.target.value))}
                      />
                    </label>
                  )}
                  {spec.type === 'hist' && (
                    <label className="nf-cb-field">
                      Classes (0 = auto)
                      <input
                        className="nf-cb-in"
                        type="number"
                        min="0"
                        max="50"
                        value={spec.bins}
                        onChange={(e) => update('bins', Math.max(0, Number(e.target.value) || 0))}
                      />
                    </label>
                  )}
                </div>
                {spec.type !== 'pie' && (
                  <>
                    <div className="nf-cb-row" style={{ justifyContent: 'space-between' }}>
                      <span className="nf-cb-note">Bornes des axes (vide = automatique)</span>
                      <button
                        type="button"
                        className="nf-cb-btn"
                        onClick={() =>
                          setSpec((prev) => ({
                            ...prev,
                            xMin: null,
                            xMax: null,
                            yMin: null,
                            yMax: null
                          }))
                        }
                      >
                        Tout automatique
                      </button>
                    </div>
                    <div className="nf-cb-2">
                      {(['xMin', 'xMax', 'yMin', 'yMax'] as const).map((k) => (
                        <label key={k} className="nf-cb-field">
                          {k === 'xMin'
                            ? 'X min'
                            : k === 'xMax'
                              ? 'X max'
                              : k === 'yMin'
                                ? 'Y min'
                                : 'Y max'}
                          <input
                            className="nf-cb-in"
                            type="number"
                            step="any"
                            value={spec[k] ?? ''}
                            placeholder={
                              spec.type === 'func' && k === 'xMin'
                                ? '-10'
                                : spec.type === 'func' && k === 'xMax'
                                  ? '10'
                                  : 'Auto'
                            }
                            onChange={(e) => updateBound(k, e.target.value)}
                          />
                        </label>
                      ))}
                    </div>
                  </>
                )}
                <div className="nf-cb-2">
                  <label className="nf-cb-field">
                    Largeur (px)
                    <input
                      className="nf-cb-in"
                      type="number"
                      min="300"
                      max="1200"
                      step="20"
                      value={spec.width}
                      onChange={(e) =>
                        update(
                          'width',
                          Math.min(1200, Math.max(300, Number(e.target.value) || 580))
                        )
                      }
                    />
                  </label>
                  <label className="nf-cb-field">
                    Hauteur (px)
                    <input
                      className="nf-cb-in"
                      type="number"
                      min="200"
                      max="800"
                      step="20"
                      value={spec.height}
                      onChange={(e) =>
                        update(
                          'height',
                          Math.min(800, Math.max(200, Number(e.target.value) || 330))
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </details>
          </div>
        </div>

        <div className="nf-cb-foot">
          <span className="nf-cb-note">
            <kbd>Ctrl</kbd> + <kbd>Entrée</kbd> pour {isEditing ? 'mettre à jour' : 'insérer'} ·{' '}
            <kbd>Échap</kbd> pour fermer
          </span>
          <div className="nf-cb-row">
            <button type="button" className="nf-cb-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="button" className="nf-cb-primary" onClick={submit}>
              {isEditing ? 'Mettre à jour' : 'Insérer le graphique'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function ChartBuilderModal({
  isOpen,
  initialSpec,
  noteHtml,
  isEditing,
  onClose,
  onSubmit
}: ChartBuilderModalProps): React.ReactElement | null {
  if (!isOpen) return null
  const resetKey = JSON.stringify(initialSpec ?? {})
  return (
    <ChartBuilderDialog
      key={resetKey}
      initialSpec={initialSpec}
      noteHtml={noteHtml}
      isEditing={isEditing}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  )
}
