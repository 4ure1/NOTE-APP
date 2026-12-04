export type ChartType =
  | 'func'
  | 'bar'
  | 'hist'
  | 'line'
  | 'scatter'
  | 'boxplot'
  | 'normal'
  | 'pie'
  | 'stemleaf'

export type ChartTheme = 'dark' | 'light' | 'transparent'
export type ChartLineStyle = 'solid' | 'dashed'

export interface ChartSpec {
  type: ChartType
  title: string
  rawData: string
  xLabel: string
  yLabel: string
  showStats: boolean
  normalMu: number
  normalSigma: number
  normalFrom: number
  normalTo: number
  funcExprs?: string
  primaryColor?: string
  secondaryColor?: string
  theme?: ChartTheme
  showGrid?: boolean
  showValues?: boolean
  showLegend?: boolean
  showRegression?: boolean
  showMeanPoint?: boolean
  showMeanLines?: boolean
  showExtrema?: boolean
  smoothCurve?: boolean
  lineStyle?: ChartLineStyle
  strokeWidth?: number
  pointRadius?: number
  bins?: number
  xMin?: number | null
  xMax?: number | null
  yMin?: number | null
  yMax?: number | null
  width?: number
  height?: number
  shadeIntegral?: boolean
  integralFrom?: number
  integralTo?: number
}

export type NormalizedChartSpec = Required<ChartSpec>

export const DEFAULT_CHART_SPEC: NormalizedChartSpec = {
  type: 'bar',
  title: 'Distribution',
  rawData: 'A; 12\nB; 19\nC; 7\nD; 15',
  xLabel: 'X',
  yLabel: 'Y',
  showStats: true,
  normalMu: 0,
  normalSigma: 1,
  normalFrom: -1.96,
  normalTo: 1.96,
  funcExprs: 'x^2 - 2\n0.5*x + 1',
  primaryColor: '#569cd6',
  secondaryColor: '#f59e0b',
  theme: 'dark',
  showGrid: true,
  showValues: true,
  showLegend: true,
  showRegression: true,
  showMeanPoint: true,
  showMeanLines: false,
  showExtrema: false,
  smoothCurve: false,
  lineStyle: 'solid',
  strokeWidth: 2.4,
  pointRadius: 4,
  bins: 0,
  xMin: null,
  xMax: null,
  yMin: null,
  yMax: null,
  width: 580,
  height: 330,
  shadeIntegral: false,
  integralFrom: 0,
  integralTo: 2
}

const EXTRA_PALETTE = ['#34d399', '#f472b6', '#a78bfa', '#38bdf8', '#fb7185', '#facc15']

function sanitizeBound(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  return Number.isFinite(num) ? num : null
}

function sanitizePositive(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, num))
}

export function normalizeChartSpec(spec: Partial<ChartSpec>): NormalizedChartSpec {
  const theme: ChartTheme =
    spec.theme === 'light' || spec.theme === 'transparent' || spec.theme === 'dark'
      ? spec.theme
      : DEFAULT_CHART_SPEC.theme
  const lineStyle: ChartLineStyle =
    spec.lineStyle === 'dashed' || spec.lineStyle === 'solid'
      ? spec.lineStyle
      : DEFAULT_CHART_SPEC.lineStyle
  const colorRe = /^#[0-9a-fA-F]{3,8}$/
  const primaryColor =
    typeof spec.primaryColor === 'string' && colorRe.test(spec.primaryColor.trim())
      ? spec.primaryColor.trim()
      : DEFAULT_CHART_SPEC.primaryColor
  const secondaryColor =
    typeof spec.secondaryColor === 'string' && colorRe.test(spec.secondaryColor.trim())
      ? spec.secondaryColor.trim()
      : DEFAULT_CHART_SPEC.secondaryColor

  return {
    type: spec.type ?? DEFAULT_CHART_SPEC.type,
    title: typeof spec.title === 'string' ? spec.title : DEFAULT_CHART_SPEC.title,
    rawData: typeof spec.rawData === 'string' ? spec.rawData : DEFAULT_CHART_SPEC.rawData,
    xLabel: typeof spec.xLabel === 'string' ? spec.xLabel : DEFAULT_CHART_SPEC.xLabel,
    yLabel: typeof spec.yLabel === 'string' ? spec.yLabel : DEFAULT_CHART_SPEC.yLabel,
    showStats: spec.showStats ?? DEFAULT_CHART_SPEC.showStats,
    normalMu: Number.isFinite(Number(spec.normalMu)) ? Number(spec.normalMu) : 0,
    normalSigma: sanitizePositive(spec.normalSigma, 1, 0.0001, 1e6),
    normalFrom: Number.isFinite(Number(spec.normalFrom)) ? Number(spec.normalFrom) : -1.96,
    normalTo: Number.isFinite(Number(spec.normalTo)) ? Number(spec.normalTo) : 1.96,
    funcExprs: typeof spec.funcExprs === 'string' ? spec.funcExprs : DEFAULT_CHART_SPEC.funcExprs,
    primaryColor,
    secondaryColor,
    theme,
    showGrid: spec.showGrid ?? DEFAULT_CHART_SPEC.showGrid,
    showValues: spec.showValues ?? DEFAULT_CHART_SPEC.showValues,
    showLegend: spec.showLegend ?? DEFAULT_CHART_SPEC.showLegend,
    showRegression: spec.showRegression ?? DEFAULT_CHART_SPEC.showRegression,
    showMeanPoint: spec.showMeanPoint ?? DEFAULT_CHART_SPEC.showMeanPoint,
    showMeanLines: spec.showMeanLines ?? DEFAULT_CHART_SPEC.showMeanLines,
    showExtrema: spec.showExtrema ?? DEFAULT_CHART_SPEC.showExtrema,
    smoothCurve: spec.smoothCurve ?? DEFAULT_CHART_SPEC.smoothCurve,
    lineStyle,
    strokeWidth: sanitizePositive(spec.strokeWidth, DEFAULT_CHART_SPEC.strokeWidth, 0.8, 8),
    pointRadius: sanitizePositive(spec.pointRadius, DEFAULT_CHART_SPEC.pointRadius, 0, 12),
    bins: sanitizePositive(spec.bins, 0, 0, 50),
    xMin: sanitizeBound(spec.xMin),
    xMax: sanitizeBound(spec.xMax),
    yMin: sanitizeBound(spec.yMin),
    yMax: sanitizeBound(spec.yMax),
    width: Math.round(sanitizePositive(spec.width, DEFAULT_CHART_SPEC.width, 300, 1200)),
    height: Math.round(sanitizePositive(spec.height, DEFAULT_CHART_SPEC.height, 200, 800)),
    shadeIntegral: spec.shadeIntegral ?? DEFAULT_CHART_SPEC.shadeIntegral,
    integralFrom: Number.isFinite(Number(spec.integralFrom)) ? Number(spec.integralFrom) : 0,
    integralTo: Number.isFinite(Number(spec.integralTo)) ? Number(spec.integralTo) : 2
  }
}

export interface SummaryStats {
  n: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  mean: number
  std: number
  stdPop: number
  sum: number
}

export interface LinearRegressionResult {
  slope: number
  intercept: number
  r: number
  r2: number
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '0'
  if (Math.abs(value) >= 10000 || (Math.abs(value) > 0 && Math.abs(value) < 0.001)) {
    return value.toExponential(2)
  }
  const rounded = Math.round(value * 1000) / 1000
  return Number.isInteger(rounded) ? String(rounded) : String(rounded)
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]
  const pos = (sorted.length - 1) * p
  const base = Math.floor(pos)
  const rest = pos - base
  const next = sorted[base + 1] ?? sorted[base]
  return sorted[base] + rest * (next - sorted[base])
}

export function computeSummaryStats(values: number[]): SummaryStats | null {
  const clean = values.filter((v) => Number.isFinite(v))
  if (clean.length === 0) return null
  const sorted = [...clean].sort((a, b) => a - b)
  const n = sorted.length
  const sum = sorted.reduce((acc, v) => acc + v, 0)
  const mean = sum / n
  const variancePop = sorted.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n
  const variance = n > 1 ? (variancePop * n) / (n - 1) : 0
  return {
    n,
    min: sorted[0],
    q1: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    q3: quantile(sorted, 0.75),
    max: sorted[n - 1],
    mean,
    std: Math.sqrt(variance),
    stdPop: Math.sqrt(variancePop),
    sum
  }
}

export function computeLinearRegression(
  points: Array<{ x: number; y: number }>
): LinearRegressionResult | null {
  if (points.length < 2) return null
  const n = points.length
  let sumX = 0
  let sumY = 0
  let sumXX = 0
  let sumYY = 0
  let sumXY = 0
  for (const pt of points) {
    sumX += pt.x
    sumY += pt.y
    sumXX += pt.x * pt.x
    sumYY += pt.y * pt.y
    sumXY += pt.x * pt.y
  }
  const denomX = n * sumXX - sumX * sumX
  const denomY = n * sumYY - sumY * sumY
  if (denomX === 0) return null
  const slope = (n * sumXY - sumX * sumY) / denomX
  const intercept = (sumY - slope * sumX) / n
  const r = denomY === 0 ? 0 : (n * sumXY - sumX * sumY) / Math.sqrt(denomX * denomY)
  return { slope, intercept, r, r2: r * r }
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const absX = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * absX)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-absX * absX)
  return sign * y
}

export function normalPdf(x: number, mu: number, sigma: number): number {
  const safeSigma = Math.max(1e-6, sigma)
  const z = (x - mu) / safeSigma
  return Math.exp(-0.5 * z * z) / (safeSigma * Math.sqrt(2 * Math.PI))
}

export function normalCdf(x: number, mu: number, sigma: number): number {
  const safeSigma = Math.max(1e-6, sigma)
  return 0.5 * (1 + erf((x - mu) / (safeSigma * Math.SQRT2)))
}

export interface ParsedChartData {
  values: number[]
  labels: string[]
  points: Array<{ x: number; y: number }>
}

export interface MultiSeriesData {
  categories: string[]
  seriesNames: string[]
  seriesValues: number[][]
}

function parseLocaleNumber(token: string): number | null {
  const cleaned = token.trim().replace(/\s+/g, '').replace(',', '.')
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

export function parseRawChartInput(raw: string): ParsedChartData {
  const values: number[] = []
  const labels: string[] = []
  const points: Array<{ x: number; y: number }> = []

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  for (const line of lines) {
    const hasDelim = /[;\t|]/.test(line)
    if (hasDelim) {
      const parts = line
        .split(/[;\t|]/)
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
      if (parts.length >= 2) {
        const firstNum = parseLocaleNumber(parts[0])
        const secondNum = parseLocaleNumber(parts[1])
        if (firstNum !== null && secondNum !== null) {
          points.push({ x: firstNum, y: secondNum })
          values.push(secondNum)
          labels.push(parts[0])
          continue
        }
        if (firstNum === null && secondNum !== null) {
          values.push(secondNum)
          labels.push(parts[0])
          points.push({ x: values.length, y: secondNum })
          continue
        }
      }
    }

    const commaMatch = line.match(/^([^,]+),\s*(-?\d+(?:[.,]\d+)?)$/)
    if (commaMatch && parseLocaleNumber(commaMatch[1]) === null) {
      const val = parseLocaleNumber(commaMatch[2])
      if (val !== null) {
        values.push(val)
        labels.push(commaMatch[1].trim())
        points.push({ x: values.length, y: val })
        continue
      }
    }

    const tokens = line.split(/[,\s;|\t]+/).filter(Boolean)
    if (tokens.length === 2) {
      const a = parseLocaleNumber(tokens[0])
      const b = parseLocaleNumber(tokens[1])
      if (a !== null && b !== null && !/,/.test(line)) {
        points.push({ x: a, y: b })
        values.push(b)
        labels.push(tokens[0])
        continue
      }
    }

    for (const token of tokens) {
      const num = parseLocaleNumber(token)
      if (num !== null) {
        values.push(num)
        labels.push(String(values.length))
        points.push({ x: values.length, y: num })
      }
    }
  }

  return { values, labels, points }
}

export function parseMultiSeriesInput(raw: string): MultiSeriesData | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return null

  const splitRows = lines
    .map((line) =>
      line
        .split(/[;\t|]/)
        .map((c) => c.trim())
        .filter((c) => c.length > 0)
    )
    .filter((row) => row.length >= 2)

  if (splitRows.length === 0) return null

  let headerNames: string[] | null = null
  let dataStart = 0

  // Check if first row is a header: first col non-numeric and remaining cols all non-numeric
  const firstRow = splitRows[0]
  if (
    splitRows.length >= 2 &&
    firstRow.length >= 2 &&
    parseLocaleNumber(firstRow[0]) === null &&
    firstRow.slice(1).every((cell) => parseLocaleNumber(cell) === null)
  ) {
    headerNames = firstRow.slice(1)
    dataStart = 1
  }

  const dataRows = splitRows.slice(dataStart)
  if (dataRows.length === 0) return null

  const categories: string[] = []
  const parsedRows: number[][] = []
  let maxCols = 0

  for (const row of dataRows) {
    if (parseLocaleNumber(row[0]) !== null) {
      // Pure numeric row like (x; y) -> leave to standard pair parsing unless explicit header
      if (!headerNames) return null
    }
    const nums = row.slice(1).map((cell) => parseLocaleNumber(cell))
    if (nums.length === 0 || nums.some((v) => v === null)) continue
    const cleanNums = nums as number[]
    if (!headerNames && cleanNums.length < 2) return null
    categories.push(row[0])
    parsedRows.push(cleanNums)
    maxCols = Math.max(maxCols, cleanNums.length)
  }

  if (parsedRows.length === 0 || maxCols < 1) return null
  if (maxCols < 2) return null

  const seriesNames = Array.from({ length: maxCols }, (_, idx) =>
    headerNames && headerNames[idx] ? headerNames[idx] : `Série ${idx + 1}`
  )
  const seriesValues = Array.from({ length: maxCols }, (_, colIdx) =>
    parsedRows.map((r) => r[colIdx] ?? 0)
  )

  return { categories, seriesNames, seriesValues }
}

function cleanTableCellHtml(cellHtml: string): string {
  const withTex = cellHtml.replace(
    /<mjx-container[^>]*data-nf-tex="([^"]*)"[^>]*>[\s\S]*?<\/mjx-container>/gi,
    (_m, tex: string) =>
      tex
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/^\$\$|\$\$$/g, '')
        .replace(/^\$|\$$/g, '')
        .trim()
  )
  return withTex
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&times;/gi, '×')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseTableHtmlToMatrix(tableHtml: string): string[][] {
  const rows = tableHtml.match(/<tr[\s\S]*?<\/tr>/gi) ?? []
  const matrix: string[][] = []
  for (const row of rows) {
    const cells = row.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) ?? []
    const textCells = cells.map(cleanTableCellHtml)
    if (textCells.some((c) => c.length > 0)) {
      matrix.push(textCells)
    }
  }
  return matrix
}

export function inferChartSpecFromRows(rawMatrix: string[][]): Partial<ChartSpec> {
  const rows = rawMatrix.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c.length > 0))
  if (rows.length === 0) return {}

  // Détecter les tableaux horizontaux (ex: | X | 1 | 2 | 3 | / | Y | 4 | 5 | 6 |) et transposer
  let matrix = rows
  if (rows.length >= 2 && rows.length <= 6 && rows[0].length >= 3) {
    const colCount = Math.max(...rows.map((r) => r.length))
    const col0NonNumeric = rows.every((r) => parseLocaleNumber(r[0] || '') === null)
    const restMostlyNumeric = rows.slice(1).every((r) => {
      const vals = r.slice(1).filter((c) => c.length > 0)
      return vals.length >= 2 && vals.every((c) => parseLocaleNumber(c) !== null)
    })
    if (col0NonNumeric && restMostlyNumeric) {
      const transposed: string[][] = []
      for (let c = 0; c < colCount; c += 1) {
        transposed.push(rows.map((r) => r[c] ?? ''))
      }
      matrix = transposed
    }
  }

  let headers: string[] | null = null
  let dataRows = matrix
  if (
    matrix.length >= 2 &&
    matrix[0].some((c) => c.length > 0 && parseLocaleNumber(c) === null) &&
    matrix.slice(1).some((r) => r.some((c) => parseLocaleNumber(c) !== null))
  ) {
    headers = matrix[0]
    dataRows = matrix.slice(1)
  }

  const maxCols = Math.max(...dataRows.map((r) => r.length))
  if (maxCols >= 2) {
    const twoColRows = dataRows.filter((r) => r.length >= 2)
    const col0AllNum =
      twoColRows.length >= 2 && twoColRows.every((r) => parseLocaleNumber(r[0]) !== null)
    const col1AllNum =
      twoColRows.length >= 2 && twoColRows.every((r) => parseLocaleNumber(r[1]) !== null)

    if (col0AllNum && col1AllNum && maxCols === 2) {
      const xLbl = headers?.[0] || 'X'
      const yLbl = headers?.[1] || 'Y'
      return {
        type: 'scatter',
        xLabel: xLbl,
        yLabel: yLbl,
        title: headers ? `${yLbl} en fonction de ${xLbl}` : 'Nuage de points',
        rawData: twoColRows.map((r) => `${r[0]}; ${r[1]}`).join('\n')
      }
    }

    if (maxCols >= 3) {
      const multiRows = dataRows.filter(
        (r) => r.length >= 3 && r.slice(1).every((c) => parseLocaleNumber(c) !== null)
      )
      if (multiRows.length >= 1) {
        const allNumCol0 = multiRows.every((r) => parseLocaleNumber(r[0]) !== null)
        const linesToJoin = headers ? [headers, ...multiRows] : multiRows
        return {
          type: allNumCol0 ? 'line' : 'bar',
          xLabel: headers?.[0] || '',
          yLabel: '',
          title: headers ? headers.slice(1).join(' / ') : 'Comparaison',
          rawData: linesToJoin.map((r) => r.join('; ')).join('\n')
        }
      }
    }

    if (!col0AllNum && col1AllNum) {
      const xLbl = headers?.[0] || ''
      const yLbl = headers?.[1] || ''
      return {
        type: 'bar',
        xLabel: xLbl,
        yLabel: yLbl,
        title: headers && yLbl ? `${yLbl} par ${xLbl || 'catégorie'}` : 'Distribution',
        rawData: twoColRows.map((r) => `${r[0]}; ${r[1]}`).join('\n')
      }
    }
  }

  // Cas 1D : liste de valeurs numériques
  const flatNums: number[] = []
  for (const r of dataRows) {
    for (const c of r) {
      const n = parseLocaleNumber(c)
      if (n !== null) flatNums.push(n)
    }
  }
  if (flatNums.length > 0) {
    return {
      type: flatNums.length >= 6 ? 'hist' : 'bar',
      xLabel: headers?.[0] || 'Valeur',
      yLabel: 'Effectif',
      title: headers?.[0] || 'Distribution',
      rawData: flatNums.join(', ')
    }
  }

  return {
    rawData: dataRows.map((r) => r.join('; ')).join('\n')
  }
}

export function inferChartSpecFromTableHtml(tableHtml: string): Partial<ChartSpec> {
  return inferChartSpecFromRows(parseTableHtmlToMatrix(tableHtml))
}

export function inferChartSpecFromRawData(rawData: string): Partial<ChartSpec> {
  const lines = rawData
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return {}

  const hasMultiColDelim = lines.some((l) => /[;\t|]/.test(l))
  if (hasMultiColDelim) {
    const matrix = lines.map((l) => l.split(/[;\t|]/).map((c) => c.trim()))
    return inferChartSpecFromRows(matrix)
  }

  // Paires simples séparées par espace sur chaque ligne (ex: "1 2\n2 4\n3 6")
  const spaceRows = lines.map((l) => l.split(/\s+/).filter(Boolean))
  if (
    spaceRows.length >= 2 &&
    spaceRows.every((r) => r.length === 2 && parseLocaleNumber(r[0]) !== null && parseLocaleNumber(r[1]) !== null)
  ) {
    return inferChartSpecFromRows(spaceRows)
  }

  const parsed = parseRawChartInput(rawData)
  if (parsed.values.length > 0) {
    return {
      type: parsed.values.length >= 6 ? 'hist' : 'bar',
      xLabel: 'Valeur',
      yLabel: 'Effectif'
    }
  }
  return {}
}

export function extractTablesFromHtml(
  html: string
): Array<{ label: string; rawData: string; suggested: Partial<ChartSpec> }> {
  const results: Array<{ label: string; rawData: string; suggested: Partial<ChartSpec> }> = []
  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) ?? []
  tableMatches.forEach((tableHtml, idx) => {
    const matrix = parseTableHtmlToMatrix(tableHtml)
    if (matrix.length === 0) return
    const suggested = inferChartSpecFromRows(matrix)
    const rawData =
      suggested.rawData ||
      matrix
        .map((r) => (r.length >= 2 ? r.join('; ') : r[0]))
        .filter(Boolean)
        .join('\n')
    if (rawData) {
      const kindLabel =
        suggested.type === 'scatter'
          ? 'Nuage X,Y'
          : suggested.type === 'hist'
            ? 'Histogramme'
            : suggested.type === 'line'
              ? 'Courbe'
              : 'Barres'
      results.push({
        label: `Tableau #${idx + 1} · ${kindLabel} (${matrix.length} lignes)`,
        rawData,
        suggested: { ...suggested, rawData }
      })
    }
  })
  return results
}

// ---------------------------------------------------------------------------
// Safe recursive-descent mathematical expression evaluator (no eval / Function)
// ---------------------------------------------------------------------------

type MathToken =
  | { kind: 'num'; value: number }
  | { kind: 'ident'; name: string }
  | { kind: 'op'; op: string }
  | { kind: 'lparen' }
  | { kind: 'rparen' }
  | { kind: 'comma' }

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2
}

const MATH_FUNCS_1: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  arcsin: Math.asin,
  acos: Math.acos,
  arccos: Math.acos,
  atan: Math.atan,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  asinh: Math.asinh,
  acosh: Math.acosh,
  atanh: Math.atanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  log2: Math.log2,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  frac: (v: number): number => v - Math.floor(v)
}

const MATH_FUNCS_N: Record<string, (args: number[]) => number> = {
  min: (args: number[]): number => (args.length > 0 ? Math.min(...args) : NaN),
  max: (args: number[]): number => (args.length > 0 ? Math.max(...args) : NaN),
  pow: (args: number[]): number => (args.length === 2 ? Math.pow(args[0], args[1]) : NaN)
}

function isKnownFunctionName(name: string): boolean {
  return Boolean(MATH_FUNCS_1[name] || MATH_FUNCS_N[name])
}

function tokenizeMathExpr(rawExpr: string): MathToken[] | null {
  const expr = rawExpr
    .replace(/\*\*/g, '^')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√/g, 'sqrt')
    .trim()
  if (!expr) return null

  const tokens: MathToken[] = []
  let i = 0

  const maybeInsertImplicitMul = (nextStartsValue: boolean): void => {
    if (!nextStartsValue || tokens.length === 0) return
    const prev = tokens[tokens.length - 1]
    if (prev.kind === 'num' || prev.kind === 'rparen') {
      tokens.push({ kind: 'op', op: '*' })
      return
    }
    if (prev.kind === 'ident' && !isKnownFunctionName(prev.name)) {
      tokens.push({ kind: 'op', op: '*' })
    }
  }

  while (i < expr.length) {
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i += 1
      continue
    }

    if (/[0-9.]/.test(ch)) {
      const slice = expr.slice(i)
      const numMatch = slice.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/)
      if (!numMatch) return null
      const val = Number(numMatch[0])
      if (!Number.isFinite(val)) return null
      maybeInsertImplicitMul(true)
      tokens.push({ kind: 'num', value: val })
      i += numMatch[0].length
      continue
    }

    if (/[a-zA-Z_π]/.test(ch)) {
      const slice = expr.slice(i)
      const idMatch = slice.match(/^[a-zA-Z_π][a-zA-Z0-9_]*/)
      if (!idMatch) return null
      const name = idMatch[0].toLowerCase()
      maybeInsertImplicitMul(true)
      tokens.push({ kind: 'ident', name })
      i += idMatch[0].length
      continue
    }

    if (ch === '(') {
      maybeInsertImplicitMul(true)
      tokens.push({ kind: 'lparen' })
      i += 1
      continue
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' })
      i += 1
      continue
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma' })
      i += 1
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ kind: 'op', op: ch })
      i += 1
      continue
    }
    return null
  }

  return tokens
}

export function evalMathExpr(rawExpr: string, x: number): number | null {
  const tokens = tokenizeMathExpr(rawExpr)
  if (!tokens || tokens.length === 0) return null
  let pos = 0

  const peek = (): MathToken | undefined => tokens[pos]
  const consume = (): MathToken => tokens[pos++]

  const parseExpr = (): number => {
    let left = parseTerm()
    while (true) {
      const tok = peek()
      if (tok && tok.kind === 'op' && (tok.op === '+' || tok.op === '-')) {
        consume()
        const right = parseTerm()
        left = tok.op === '+' ? left + right : left - right
      } else {
        break
      }
    }
    return left
  }

  const parseTerm = (): number => {
    let left = parseUnary()
    while (true) {
      const tok = peek()
      if (tok && tok.kind === 'op' && (tok.op === '*' || tok.op === '/' || tok.op === '%')) {
        consume()
        const right = parseUnary()
        if (tok.op === '*') left = left * right
        else if (tok.op === '/') left = right === 0 ? NaN : left / right
        else left = right === 0 ? NaN : left % right
      } else {
        break
      }
    }
    return left
  }

  const parseUnary = (): number => {
    const tok = peek()
    if (tok && tok.kind === 'op' && (tok.op === '+' || tok.op === '-')) {
      consume()
      const val = parseUnary()
      return tok.op === '-' ? -val : val
    }
    return parsePower()
  }

  const parsePower = (): number => {
    const base = parsePrimary()
    const tok = peek()
    if (tok && tok.kind === 'op' && tok.op === '^') {
      consume()
      // Right-associative and allows unary minus in exponent (e.g. e^-x)
      const exponent = parseUnary()
      return Math.pow(base, exponent)
    }
    return base
  }

  const parsePrimary = (): number => {
    const tok = peek()
    if (!tok) return NaN

    if (tok.kind === 'num') {
      consume()
      return tok.value
    }

    if (tok.kind === 'lparen') {
      consume()
      const val = parseExpr()
      const close = peek()
      if (!close || close.kind !== 'rparen') return NaN
      consume()
      return val
    }

    if (tok.kind === 'ident') {
      consume()
      if (tok.name === 'x') return x
      if (tok.name in MATH_CONSTANTS) return MATH_CONSTANTS[tok.name]

      const next = peek()
      if (next && next.kind === 'lparen') {
        consume()
        const args: number[] = []
        if (peek()?.kind !== 'rparen') {
          args.push(parseExpr())
          while (peek()?.kind === 'comma') {
            consume()
            args.push(parseExpr())
          }
        }
        const close = peek()
        if (!close || close.kind !== 'rparen') return NaN
        consume()

        const fn1 = MATH_FUNCS_1[tok.name]
        if (fn1) {
          return args.length === 1 ? fn1(args[0]) : NaN
        }
        const fnN = MATH_FUNCS_N[tok.name]
        if (fnN) return fnN(args)
        return NaN
      }

      return NaN
    }

    return NaN
  }

  const result = parseExpr()
  if (pos !== tokens.length || !Number.isFinite(result)) return null
  return result
}

function parseFunctionLines(raw: string): Array<{ label: string; expr: string }> {
  const lines = raw
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
  const parsed: Array<{ label: string; expr: string }> = []
  lines.forEach((line, idx) => {
    const assignMatch = line.match(/^([a-zA-Z]\w*(?:\s*\(\s*x\s*\))?)\s*=\s*(.+)$/)
    if (assignMatch) {
      const lhs = assignMatch[1].replace(/\s+/g, '')
      const rhs = assignMatch[2].trim()
      parsed.push({ label: `${lhs} = ${rhs}`, expr: rhs })
    } else {
      parsed.push({ label: `f${idx + 1}(x) = ${line}`, expr: line })
    }
  })
  return parsed
}

function integrateSimpson(expr: string, a: number, b: number, steps = 120): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  if (a === b) return 0
  const n = steps % 2 === 0 ? steps : steps + 1
  const h = (b - a) / n
  const y0 = evalMathExpr(expr, a)
  const yn = evalMathExpr(expr, b)
  if (y0 === null || yn === null) return null
  let sum = y0 + yn
  for (let i = 1; i < n; i += 1) {
    const yi = evalMathExpr(expr, a + i * h)
    if (yi === null) return null
    sum += (i % 2 === 0 ? 2 : 4) * yi
  }
  return (h / 3) * sum
}

// ---------------------------------------------------------------------------
// Theme, Palette & Geometry Helpers
// ---------------------------------------------------------------------------

interface ThemeColors {
  bgFill: string
  borderStroke: string
  axisStroke: string
  zeroAxisStroke: string
  gridStroke: string
  textFill: string
  mutedFill: string
  legendBg: string
}

function getThemeColors(theme: ChartTheme): ThemeColors {
  if (theme === 'light') {
    return {
      bgFill: '#ffffff',
      borderStroke: '#d1d5db',
      axisStroke: '#4b5563',
      zeroAxisStroke: '#374151',
      gridStroke: '#e5e7eb',
      textFill: '#111827',
      mutedFill: '#6b7280',
      legendBg: 'rgba(255,255,255,0.88)'
    }
  }
  if (theme === 'transparent') {
    return {
      bgFill: 'none',
      borderStroke: 'rgba(148,163,184,0.3)',
      axisStroke: '#94a3b8',
      zeroAxisStroke: '#64748b',
      gridStroke: 'rgba(148,163,184,0.2)',
      textFill: 'currentColor',
      mutedFill: '#94a3b8',
      legendBg: 'rgba(24,26,31,0.55)'
    }
  }
  return {
    bgFill: '#181a1f',
    borderStroke: '#2c313c',
    axisStroke: '#8892a6',
    zeroAxisStroke: '#64748b',
    gridStroke: '#272b34',
    textFill: '#e5e7eb',
    mutedFill: '#9ca3af',
    legendBg: 'rgba(24,26,31,0.86)'
  }
}

function getPalette(spec: NormalizedChartSpec): string[] {
  return [spec.primaryColor, spec.secondaryColor, ...EXTRA_PALETTE]
}

function hashSeed(input: string): string {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`
  }
  const parts = [`M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`]
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    parts.push(
      `C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
    )
  }
  return parts.join(' ')
}

function renderLegend(
  items: Array<{ label: string; color: string }>,
  width: number,
  padT: number,
  tc: ThemeColors
): string {
  if (items.length === 0) return ''
  const maxLabelLen = Math.max(...items.map((it) => it.label.length), 6)
  const boxW = Math.min(width - 40, Math.max(115, maxLabelLen * 6.4 + 34))
  const rowH = 18
  const boxH = items.length * rowH + 10
  const x0 = width - 16 - boxW
  const y0 = padT + 4
  const rows = items
    .map((it, idx) => {
      const ry = y0 + 16 + idx * rowH
      const shortLabel = it.label.length > 26 ? `${it.label.slice(0, 24)}…` : it.label
      return `<rect x="${x0 + 8}" y="${ry - 8}" width="10" height="10" rx="2" fill="${escapeXml(it.color)}" /><text x="${x0 + 24}" y="${ry}" fill="${tc.textFill}" font-size="11">${escapeXml(shortLabel)}</text>`
    })
    .join('')
  return `<g class="nf-chart-legend"><rect x="${x0}" y="${y0}" width="${boxW}" height="${boxH}" rx="6" fill="${tc.legendBg}" stroke="${tc.borderStroke}" stroke-width="1" />${rows}</g>`
}

function renderAxes(
  width: number,
  height: number,
  padL: number,
  padR: number,
  padT: number,
  padB: number,
  title: string,
  xLabel: string,
  yLabel: string,
  tc: ThemeColors
): string {
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const parts: string[] = [
    `<rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${tc.bgFill}" stroke="${tc.borderStroke}" stroke-width="1" />`
  ]
  if (title.trim()) {
    parts.push(
      `<text x="${width / 2}" y="24" text-anchor="middle" fill="${tc.textFill}" font-size="14" font-weight="600">${escapeXml(title)}</text>`
    )
  }
  parts.push(
    `<line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="${tc.axisStroke}" stroke-width="1.2" />`
  )
  parts.push(
    `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${tc.axisStroke}" stroke-width="1.2" />`
  )
  if (xLabel.trim()) {
    parts.push(
      `<text x="${padL + plotW / 2}" y="${height - 10}" text-anchor="middle" fill="${tc.mutedFill}" font-size="11.5">${escapeXml(xLabel)}</text>`
    )
  }
  if (yLabel.trim()) {
    parts.push(
      `<text x="16" y="${padT + plotH / 2}" text-anchor="middle" transform="rotate(-90 16 ${padT + plotH / 2})" fill="${tc.mutedFill}" font-size="11.5">${escapeXml(yLabel)}</text>`
    )
  }
  return parts.join('')
}

function renderEmptySvg(
  width: number,
  height: number,
  title: string,
  tc: ThemeColors,
  message: string
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" style="width:100%;max-width:${width}px;height:auto;display:block;font-family:Inter,system-ui,sans-serif;"><rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${tc.bgFill}" stroke="${tc.borderStroke}" /><text x="${width / 2}" y="24" text-anchor="middle" fill="${tc.textFill}" font-size="14" font-weight="600">${escapeXml(title)}</text><text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="${tc.mutedFill}" font-size="12.5">${escapeXml(message)}</text></svg>`
}

function buildNumericBounds(
  autoMin: number,
  autoMax: number,
  userMin: number | null,
  userMax: number | null
): { min: number; max: number } {
  let min = userMin !== null ? userMin : autoMin
  let max = userMax !== null ? userMax : autoMax
  if (!Number.isFinite(min)) min = -10
  if (!Number.isFinite(max)) max = 10
  if (min >= max) {
    max = min + 1
  }
  return { min, max }
}

function renderGridAndTicksY(
  padL: number,
  padT: number,
  plotW: number,
  plotH: number,
  yMin: number,
  yMax: number,
  showGrid: boolean,
  tc: ThemeColors,
  steps = 4
): string {
  const parts: string[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const val = yMin + t * (yMax - yMin)
    const py = padT + plotH - t * plotH
    if (showGrid && i > 0) {
      parts.push(
        `<line x1="${padL}" y1="${py.toFixed(1)}" x2="${padL + plotW}" y2="${py.toFixed(1)}" stroke="${tc.gridStroke}" stroke-width="1" />`
      )
    }
    parts.push(
      `<text x="${padL - 7}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" fill="${tc.mutedFill}" font-size="10.5">${formatNum(val)}</text>`
    )
  }
  return parts.join('')
}

function renderGridAndTicksX(
  padL: number,
  padT: number,
  plotW: number,
  plotH: number,
  xMin: number,
  xMax: number,
  showGrid: boolean,
  tc: ThemeColors,
  steps = 4
): string {
  const parts: string[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const val = xMin + t * (xMax - xMin)
    const px = padL + t * plotW
    if (showGrid && i > 0 && i < steps) {
      parts.push(
        `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${padT + plotH}" stroke="${tc.gridStroke}" stroke-width="1" />`
      )
    }
    parts.push(
      `<text x="${px.toFixed(1)}" y="${padT + plotH + 16}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">${formatNum(val)}</text>`
    )
  }
  return parts.join('')
}

// ---------------------------------------------------------------------------
// Main SVG Renderer
// ---------------------------------------------------------------------------

export function renderChartSvg(rawSpec: ChartSpec | Partial<ChartSpec>): {
  svg: string
  statsHtml: string
} {
  const spec = normalizeChartSpec(rawSpec)
  const tc = getThemeColors(spec.theme)
  const palette = getPalette(spec)
  const width = spec.width
  const height = spec.height
  const padL = 56
  const padR = 24
  const padT = 44
  const padB = 46
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const dashAttr = spec.lineStyle === 'dashed' ? ' stroke-dasharray="7 4"' : ''
  const clipId = `nf-clip-${hashSeed(`${spec.type}|${spec.title}|${spec.funcExprs}|${spec.rawData}|${width}x${height}`)}`

  const svgHeader = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" style="width:100%;max-width:${width}px;height:auto;display:block;font-family:Inter,system-ui,sans-serif;"><defs><style>.nf-chart-legend{transition:opacity .15s ease;}svg:hover .nf-chart-legend{opacity:0;pointer-events:none;}.nf-chart-pt{cursor:crosshair;transition:opacity .12s ease;}.nf-chart-pt:hover{opacity:1;}</style><clipPath id="${clipId}"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" /></clipPath></defs>`

  // --- 1. FUNCTION PLOTTER (Courbe f(x)) ---
  if (spec.type === 'func') {
    const fns = parseFunctionLines(spec.funcExprs)
    if (fns.length === 0) {
      return {
        svg: renderEmptySvg(
          width,
          height,
          spec.title || 'Courbe f(x)',
          tc,
          'Entrez une expression (ex: x^2 - 2, sin(x), 2*x + 1).'
        ),
        statsHtml: ''
      }
    }

    const xBounds = buildNumericBounds(-10, 10, spec.xMin, spec.xMax)
    const sampleCount = 360
    const samples: Array<{
      label: string
      expr: string
      pts: Array<{ x: number; y: number | null }>
    }> = fns.map((fn) => {
      const pts: Array<{ x: number; y: number | null }> = []
      for (let i = 0; i <= sampleCount; i += 1) {
        const xv = xBounds.min + (i / sampleCount) * (xBounds.max - xBounds.min)
        pts.push({ x: xv, y: evalMathExpr(fn.expr, xv) })
      }
      return { ...fn, pts }
    })

    const allFiniteY = samples
      .flatMap((s) => s.pts.map((p) => p.y))
      .filter((v): v is number => v !== null && Number.isFinite(v))

    if (allFiniteY.length === 0) {
      return {
        svg: renderEmptySvg(
          width,
          height,
          spec.title || 'Courbe f(x)',
          tc,
          'Aucune valeur réelle sur cet intervalle [xMin, xMax].'
        ),
        statsHtml: ''
      }
    }

    // Robust auto Y bounds so vertical asymptotes (1/x, tan(x)) stay readable
    const sortedY = [...allFiniteY].sort((a, b) => a - b)
    const rawMinY = sortedY[0]
    const rawMaxY = sortedY[sortedY.length - 1]
    const q1 = quantile(sortedY, 0.2)
    const q3 = quantile(sortedY, 0.8)
    const iqr = Math.max(1e-6, q3 - q1)
    let autoMinY = rawMinY
    let autoMaxY = rawMaxY
    if (sortedY.length >= 20 && rawMaxY - rawMinY > iqr * 12) {
      autoMinY = Math.max(rawMinY, q1 - iqr * 2.5)
      autoMaxY = Math.min(rawMaxY, q3 + iqr * 2.5)
    }
    if (Math.abs(autoMaxY - autoMinY) < 1e-6) {
      autoMinY -= 1
      autoMaxY += 1
    } else {
      const yMargin = (autoMaxY - autoMinY) * 0.1
      autoMinY -= yMargin
      autoMaxY += yMargin
    }

    const yBounds = buildNumericBounds(autoMinY, autoMaxY, spec.yMin, spec.yMax)
    const xSpan = xBounds.max - xBounds.min
    const ySpan = yBounds.max - yBounds.min
    const mapX = (xv: number): number => padL + ((xv - xBounds.min) / xSpan) * plotW
    const mapY = (yv: number): number => padT + plotH - ((yv - yBounds.min) / ySpan) * plotH

    const axes = renderAxes(
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      spec.title,
      spec.xLabel,
      spec.yLabel,
      tc
    )
    const gridY = renderGridAndTicksY(
      padL,
      padT,
      plotW,
      plotH,
      yBounds.min,
      yBounds.max,
      spec.showGrid,
      tc,
      5
    )
    const gridX = renderGridAndTicksX(
      padL,
      padT,
      plotW,
      plotH,
      xBounds.min,
      xBounds.max,
      spec.showGrid,
      tc,
      5
    )

    // Cartesian zero axes when 0 lies inside viewport
    let zeroAxes = ''
    if (xBounds.min < 0 && xBounds.max > 0) {
      const zx = mapX(0)
      zeroAxes += `<line x1="${zx.toFixed(1)}" y1="${padT}" x2="${zx.toFixed(1)}" y2="${padT + plotH}" stroke="${tc.zeroAxisStroke}" stroke-width="1.3" />`
    }
    if (yBounds.min < 0 && yBounds.max > 0) {
      const zy = mapY(0)
      zeroAxes += `<line x1="${padL}" y1="${zy.toFixed(1)}" x2="${padL + plotW}" y2="${zy.toFixed(1)}" stroke="${tc.zeroAxisStroke}" stroke-width="1.3" />`
    }

    // Optional shaded integral for f1(x)
    let integralHtml = ''
    let integralValText = ''
    if (spec.shadeIntegral && samples[0]) {
      const a = Math.min(spec.integralFrom, spec.integralTo)
      const b = Math.max(spec.integralFrom, spec.integralTo)
      const baseZeroY = Math.min(padT + plotH, Math.max(padT, mapY(0)))
      const areaPts: string[] = [`${mapX(a).toFixed(1)},${baseZeroY.toFixed(1)}`]
      const areaSteps = 80
      for (let i = 0; i <= areaSteps; i += 1) {
        const xv = a + (i / areaSteps) * (b - a)
        const yv = evalMathExpr(samples[0].expr, xv)
        if (yv !== null) {
          areaPts.push(`${mapX(xv).toFixed(1)},${mapY(yv).toFixed(1)}`)
        }
      }
      areaPts.push(`${mapX(b).toFixed(1)},${baseZeroY.toFixed(1)}`)
      integralHtml = `<polygon points="${areaPts.join(' ')}" fill="${palette[0]}" fill-opacity="0.24" />`
      const areaVal = integrateSimpson(samples[0].expr, spec.integralFrom, spec.integralTo)
      if (areaVal !== null) {
        integralValText = ` · ∫[${formatNum(spec.integralFrom)}; ${formatNum(spec.integralTo)}] f₁(x)dx = <strong>${formatNum(areaVal)}</strong>`
      }
    }

    const curvesHtml = samples
      .map((s, sIdx) => {
        const color = palette[sIdx % palette.length]
        const subPaths: string[] = []
        let currentSegment: Array<{ x: number; y: number }> = []

        const flushSegment = (): void => {
          if (currentSegment.length >= 2) {
            if (spec.smoothCurve) {
              subPaths.push(buildSmoothPath(currentSegment))
            } else {
              subPaths.push(
                currentSegment
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                  .join(' ')
              )
            }
          }
          currentSegment = []
        }

        let prevY: number | null = null
        for (const pt of s.pts) {
          if (pt.y === null) {
            flushSegment()
            prevY = null
            continue
          }
          // Split across huge jumps / asymptotes (e.g. tan(x), 1/x)
          if (prevY !== null && Math.abs(pt.y - prevY) > ySpan * 2.2) {
            flushSegment()
          }
          currentSegment.push({ x: mapX(pt.x), y: mapY(pt.y) })
          prevY = pt.y
        }
        flushSegment()

        return subPaths
          .map(
            (d) =>
              `<path d="${d}" fill="none" stroke="${escapeXml(color)}" stroke-width="${spec.strokeWidth}"${dashAttr} stroke-linecap="round" stroke-linejoin="round" />`
          )
          .join('')
      })
      .join('')

    const legend = spec.showLegend
      ? renderLegend(
          samples.map((s, i) => ({ label: s.label, color: palette[i % palette.length] })),
          width,
          padT,
          tc
        )
      : ''

    const svg = `${svgHeader}${axes}${gridY}${gridX}${zeroAxes}<g clip-path="url(#${clipId})">${integralHtml}${curvesHtml}</g>${legend}</svg>`
    const firstStats = computeSummaryStats(
      samples[0].pts.map((p) => p.y).filter((v): v is number => v !== null)
    )
    const statsHtml = firstStats
      ? `f₁ sur [${formatNum(xBounds.min)}; ${formatNum(xBounds.max)}] : min = <strong>${formatNum(firstStats.min)}</strong> · max = <strong>${formatNum(firstStats.max)}</strong>${integralValText}`
      : ''
    return { svg, statsHtml }
  }

  // --- 2. NORMAL DISTRIBUTION ---
  if (spec.type === 'normal') {
    const mu = spec.normalMu
    const sigma = spec.normalSigma
    const autoXMin = mu - 4 * sigma
    const autoXMax = mu + 4 * sigma
    const xBounds = buildNumericBounds(autoXMin, autoXMax, spec.xMin, spec.xMax)
    const a = Math.min(spec.normalFrom, spec.normalTo)
    const b = Math.max(spec.normalFrom, spec.normalTo)
    const peakY = normalPdf(mu, mu, sigma)
    const yBounds = buildNumericBounds(0, peakY * 1.15, spec.yMin, spec.yMax)
    const yMax = yBounds.max

    const pts: string[] = []
    const steps = 160
    for (let i = 0; i <= steps; i += 1) {
      const xv = xBounds.min + (i / steps) * (xBounds.max - xBounds.min)
      const yv = normalPdf(xv, mu, sigma)
      const px = padL + ((xv - xBounds.min) / (xBounds.max - xBounds.min)) * plotW
      const py = padT + plotH - ((yv - yBounds.min) / (yMax - yBounds.min)) * plotH
      pts.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }

    const areaPts: string[] = []
    const clampedA = Math.max(xBounds.min, a)
    const clampedB = Math.min(xBounds.max, b)
    if (clampedB > clampedA) {
      const baseZeroY = padT + plotH
      areaPts.push(
        `${(padL + ((clampedA - xBounds.min) / (xBounds.max - xBounds.min)) * plotW).toFixed(1)},${baseZeroY}`
      )
      for (let i = 0; i <= 80; i += 1) {
        const xv = clampedA + (i / 80) * (clampedB - clampedA)
        const yv = normalPdf(xv, mu, sigma)
        const px = padL + ((xv - xBounds.min) / (xBounds.max - xBounds.min)) * plotW
        const py = padT + plotH - ((yv - yBounds.min) / (yMax - yBounds.min)) * plotH
        areaPts.push(`${px.toFixed(1)},${py.toFixed(1)}`)
      }
      areaPts.push(
        `${(padL + ((clampedB - xBounds.min) / (xBounds.max - xBounds.min)) * plotW).toFixed(1)},${baseZeroY}`
      )
    }

    const prob = Math.max(0, normalCdf(b, mu, sigma) - normalCdf(a, mu, sigma))
    const gridY = renderGridAndTicksY(
      padL,
      padT,
      plotW,
      plotH,
      yBounds.min,
      yMax,
      spec.showGrid,
      tc,
      4
    )
    const xTicks = [-3, -2, -1, 0, 1, 2, 3]
      .map((z) => mu + z * sigma)
      .filter((xv) => xv >= xBounds.min && xv <= xBounds.max)
      .map((xv) => {
        const px = padL + ((xv - xBounds.min) / (xBounds.max - xBounds.min)) * plotW
        const gridLine = spec.showGrid
          ? `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${padT + plotH}" stroke="${tc.gridStroke}" stroke-width="1" />`
          : ''
        return `${gridLine}<text x="${px.toFixed(1)}" y="${padT + plotH + 16}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">${formatNum(xv)}</text>`
      })
      .join('')

    const axes = renderAxes(
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      spec.title || `Loi Normale N(${formatNum(mu)}, ${formatNum(sigma)}²)`,
      spec.xLabel || 'x',
      spec.yLabel || 'f(x)',
      tc
    )

    const pctLabel = spec.showValues
      ? `<text x="${padL + plotW / 2}" y="${padT + 20}" text-anchor="middle" fill="${escapeXml(spec.secondaryColor)}" font-size="12.5" font-weight="600">P(${formatNum(a)} ≤ X ≤ ${formatNum(b)}) = ${(prob * 100).toFixed(2)}%</text>`
      : ''

    const svg = `${svgHeader}${axes}${gridY}${xTicks}<g clip-path="url(#${clipId})">${areaPts.length ? `<polygon points="${areaPts.join(' ')}" fill="${escapeXml(spec.primaryColor)}" fill-opacity="0.28" />` : ''}<polyline fill="none" stroke="${escapeXml(spec.primaryColor)}" stroke-width="${spec.strokeWidth}"${dashAttr} points="${pts.join(' ')}" /></g>${pctLabel}</svg>`
    const statsHtml = `N(μ = ${formatNum(mu)}, σ = ${formatNum(sigma)}) · Aire [${formatNum(a)}; ${formatNum(b)}] = <strong>${(prob * 100).toFixed(2)}%</strong>`
    return { svg, statsHtml }
  }

  // Parse tabular / numeric input for statistical charts
  const multi =
    spec.type === 'bar' || spec.type === 'line' ? parseMultiSeriesInput(spec.rawData) : null
  const parsed = parseRawChartInput(spec.rawData)

  if (parsed.values.length === 0 && !multi) {
    return {
      svg: renderEmptySvg(
        width,
        height,
        spec.title,
        tc,
        'Entrez des données numériques valides pour afficher le graphique.'
      ),
      statsHtml: ''
    }
  }

  // --- 3. BAR CHART (Single or Multi-Series) ---
  if (spec.type === 'bar') {
    if (multi && multi.seriesValues.length >= 2) {
      const cats = multi.categories
      const sCount = multi.seriesValues.length
      const allVals = multi.seriesValues.flat()
      const maxAuto = Math.max(1, ...allVals)
      const minAuto = Math.min(0, ...allVals)
      const yBounds = buildNumericBounds(minAuto, maxAuto, spec.yMin, spec.yMax)
      const ySpan = yBounds.max - yBounds.min
      const zeroY =
        padT +
        plotH -
        ((Math.max(yBounds.min, Math.min(yBounds.max, 0)) - yBounds.min) / ySpan) * plotH
      const axes = renderAxes(
        width,
        height,
        padL,
        padR,
        padT,
        padB,
        spec.title,
        spec.xLabel,
        spec.yLabel,
        tc
      )
      const gridY = renderGridAndTicksY(
        padL,
        padT,
        plotW,
        plotH,
        yBounds.min,
        yBounds.max,
        spec.showGrid,
        tc,
        4
      )

      const groupStep = plotW / cats.length
      const groupW = groupStep * 0.72
      const barW = Math.max(4, (groupW - (sCount - 1) * 3) / sCount)

      const barsHtml = cats
        .map((cat, cIdx) => {
          const gx = padL + cIdx * groupStep + (groupStep - groupW) / 2
          const rectGroup = multi.seriesValues
            .map((series, sIdx) => {
              const v = series[cIdx] ?? 0
              const color = palette[sIdx % palette.length]
              const bx = gx + sIdx * (barW + 3)
              const vy = padT + plotH - ((v - yBounds.min) / ySpan) * plotH
              const top = Math.min(vy, zeroY)
              const h = Math.max(2, Math.abs(zeroY - vy))
              const valText = spec.showValues
                ? `<text x="${(bx + barW / 2).toFixed(1)}" y="${(top - 4).toFixed(1)}" text-anchor="middle" fill="${tc.textFill}" font-size="9.5">${formatNum(v)}</text>`
                : ''
              return `<rect x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${escapeXml(color)}" />${valText}`
            })
            .join('')
          return `${rectGroup}<text x="${(gx + groupW / 2).toFixed(1)}" y="${padT + plotH + 16}" text-anchor="middle" fill="${tc.mutedFill}" font-size="11">${escapeXml(cat.slice(0, 12))}</text>`
        })
        .join('')

      const legend = spec.showLegend
        ? renderLegend(
            multi.seriesNames.map((name, i) => ({
              label: name,
              color: palette[i % palette.length]
            })),
            width,
            padT,
            tc
          )
        : ''

      const svg = `${svgHeader}${axes}${gridY}<g clip-path="url(#${clipId})">${barsHtml}</g>${legend}</svg>`
      const statsHtml = `${cats.length} catégories · ${sCount} séries (${multi.seriesNames.map(escapeXml).join(', ')})`
      return { svg, statsHtml }
    }

    const items = parsed.values.map((v, idx) => ({
      label: parsed.labels[idx] || String(idx + 1),
      value: v
    }))
    const autoMax = Math.max(1, ...items.map((it) => it.value))
    const autoMin = Math.min(0, ...items.map((it) => it.value))
    const yBounds = buildNumericBounds(autoMin, autoMax, spec.yMin, spec.yMax)
    const ySpan = yBounds.max - yBounds.min
    const zeroY =
      padT +
      plotH -
      ((Math.max(yBounds.min, Math.min(yBounds.max, 0)) - yBounds.min) / ySpan) * plotH
    const barStep = plotW / items.length
    const barW = Math.max(8, barStep * 0.62)
    const gridY = renderGridAndTicksY(
      padL,
      padT,
      plotW,
      plotH,
      yBounds.min,
      yBounds.max,
      spec.showGrid,
      tc,
      4
    )

    const bars = items
      .map((item, idx) => {
        const vy = padT + plotH - ((item.value - yBounds.min) / ySpan) * plotH
        const top = Math.min(vy, zeroY)
        const h = Math.max(2, Math.abs(zeroY - vy))
        const x = padL + idx * barStep + (barStep - barW) / 2
        const color =
          palette[idx % palette.length] === spec.secondaryColor && items.length > 2
            ? spec.primaryColor
            : items.length <= 6
              ? spec.primaryColor
              : palette[idx % palette.length]
        const valText = spec.showValues
          ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(top - 4).toFixed(1)}" text-anchor="middle" fill="${tc.textFill}" font-size="10.5">${formatNum(item.value)}</text>`
          : ''
        return `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${escapeXml(color)}" />${valText}<text x="${(x + barW / 2).toFixed(1)}" y="${padT + plotH + 16}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">${escapeXml(item.label.slice(0, 12))}</text>`
      })
      .join('')

    const axes = renderAxes(
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      spec.title,
      spec.xLabel,
      spec.yLabel,
      tc
    )
    const svg = `${svgHeader}${axes}${gridY}<g clip-path="url(#${clipId})">${bars}</g></svg>`
    const stats = computeSummaryStats(items.map((it) => it.value))
    const statsHtml = stats
      ? `n = ${stats.n} · total = ${formatNum(stats.sum)} · moyenne = <strong>${formatNum(stats.mean)}</strong> · médiane = ${formatNum(stats.median)}`
      : ''
    return { svg, statsHtml }
  }

  // --- 4. HISTOGRAM ---
  if (spec.type === 'hist') {
    const stats = computeSummaryStats(parsed.values)!
    const binCount =
      spec.bins >= 2
        ? Math.round(spec.bins)
        : Math.max(4, Math.min(12, Math.ceil(Math.log2(stats.n) + 1)))
    const autoMin = stats.min
    const autoMax = stats.max === stats.min ? stats.min + 1 : stats.max
    const xBounds = buildNumericBounds(autoMin, autoMax, spec.xMin, spec.xMax)
    const span = xBounds.max - xBounds.min
    const binW = span / binCount
    const counts = new Array<number>(binCount).fill(0)
    for (const v of parsed.values) {
      if (v < xBounds.min || v > xBounds.max) continue
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - xBounds.min) / binW)))
      counts[idx] += 1
    }
    const maxCount = Math.max(1, ...counts)
    const yBounds = buildNumericBounds(0, maxCount, spec.yMin, spec.yMax)
    const ySpan = yBounds.max - yBounds.min
    const colW = plotW / binCount
    const gridY = renderGridAndTicksY(
      padL,
      padT,
      plotW,
      plotH,
      yBounds.min,
      yBounds.max,
      spec.showGrid,
      tc,
      4
    )

    const bars = counts
      .map((c, idx) => {
        const h = Math.max(0, ((c - yBounds.min) / ySpan) * plotH)
        const x = padL + idx * colW
        const y = padT + plotH - h
        const valText =
          spec.showValues && c > 0
            ? `<text x="${(x + colW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" fill="${tc.textFill}" font-size="10.5">${c}</text>`
            : ''
        const tick = `<text x="${x.toFixed(1)}" y="${padT + plotH + 15}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10">${formatNum(xBounds.min + idx * binW)}</text>`
        return `<rect x="${(x + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(2, colW - 2).toFixed(1)}" height="${h.toFixed(1)}" fill="${escapeXml(spec.primaryColor)}" rx="2" />${valText}${tick}`
      })
      .join('')
    const lastTick = `<text x="${(padL + plotW).toFixed(1)}" y="${padT + plotH + 15}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10">${formatNum(xBounds.max)}</text>`
    const axes = renderAxes(
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      spec.title,
      spec.xLabel,
      spec.yLabel || 'Effectif',
      tc
    )
    const svg = `${svgHeader}${axes}${gridY}${bars}${lastTick}</svg>`
    const statsHtml = `n = ${stats.n} (${binCount} classes) · μ = <strong>${formatNum(stats.mean)}</strong> · σ = ${formatNum(stats.std)} · médiane = ${formatNum(stats.median)}`
    return { svg, statsHtml }
  }

  // --- 5. BOXPLOT ---
  if (spec.type === 'boxplot') {
    const stats = computeSummaryStats(parsed.values)!
    const span = stats.max - stats.min || 1
    const autoMin = stats.min - span * 0.1
    const autoMax = stats.max + span * 0.1
    const xBounds = buildNumericBounds(autoMin, autoMax, spec.xMin, spec.xMax)
    const mapX = (v: number): number =>
      padL + ((v - xBounds.min) / (xBounds.max - xBounds.min)) * plotW
    const cy = padT + plotH / 2
    const boxH = Math.min(72, plotH * 0.36)
    const xMinP = mapX(stats.min)
    const xQ1 = mapX(stats.q1)
    const xMed = mapX(stats.median)
    const xQ3 = mapX(stats.q3)
    const xMaxP = mapX(stats.max)
    const gridX = renderGridAndTicksX(
      padL,
      padT,
      plotW,
      plotH,
      xBounds.min,
      xBounds.max,
      spec.showGrid,
      tc,
      4
    )

    const labelsHtml = spec.showValues
      ? `<text x="${xMinP.toFixed(1)}" y="${cy + 34}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">${formatNum(stats.min)}</text><text x="${xQ1.toFixed(1)}" y="${cy - boxH / 2 - 8}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">Q1=${formatNum(stats.q1)}</text><text x="${xMed.toFixed(1)}" y="${cy - boxH / 2 - 22}" text-anchor="middle" fill="${escapeXml(spec.secondaryColor)}" font-size="11" font-weight="600">Med=${formatNum(stats.median)}</text><text x="${xQ3.toFixed(1)}" y="${cy - boxH / 2 - 8}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">Q3=${formatNum(stats.q3)}</text><text x="${xMaxP.toFixed(1)}" y="${cy + 34}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">${formatNum(stats.max)}</text>`
      : ''

    const body = `<g clip-path="url(#${clipId})"><line x1="${xMinP.toFixed(1)}" y1="${cy}" x2="${xQ1.toFixed(1)}" y2="${cy}" stroke="${tc.axisStroke}" stroke-width="${spec.strokeWidth}" /><line x1="${xQ3.toFixed(1)}" y1="${cy}" x2="${xMaxP.toFixed(1)}" y2="${cy}" stroke="${tc.axisStroke}" stroke-width="${spec.strokeWidth}" /><line x1="${xMinP.toFixed(1)}" y1="${cy - 18}" x2="${xMinP.toFixed(1)}" y2="${cy + 18}" stroke="${tc.axisStroke}" stroke-width="${spec.strokeWidth}" /><line x1="${xMaxP.toFixed(1)}" y1="${cy - 18}" x2="${xMaxP.toFixed(1)}" y2="${cy + 18}" stroke="${tc.axisStroke}" stroke-width="${spec.strokeWidth}" /><rect x="${xQ1.toFixed(1)}" y="${cy - boxH / 2}" width="${Math.max(4, xQ3 - xQ1).toFixed(1)}" height="${boxH}" rx="4" fill="${escapeXml(spec.primaryColor)}" fill-opacity="0.32" stroke="${escapeXml(spec.primaryColor)}" stroke-width="${spec.strokeWidth}" /><line x1="${xMed.toFixed(1)}" y1="${cy - boxH / 2}" x2="${xMed.toFixed(1)}" y2="${cy + boxH / 2}" stroke="${escapeXml(spec.secondaryColor)}" stroke-width="${spec.strokeWidth + 0.6}" /></g>${labelsHtml}`
    const axes = renderAxes(
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      spec.title,
      spec.xLabel,
      spec.yLabel,
      tc
    )
    const svg = `${svgHeader}${axes}${gridX}${body}</svg>`
    const statsHtml = `Min = ${formatNum(stats.min)} · Q1 = ${formatNum(stats.q1)} · Médiane = <strong>${formatNum(stats.median)}</strong> · Q3 = ${formatNum(stats.q3)} · Max = ${formatNum(stats.max)} (IQR = ${formatNum(stats.q3 - stats.q1)})`
    return { svg, statsHtml }
  }

  // --- 6. PIE / DONUT CHART ---
  if (spec.type === 'pie') {
    const items = parsed.values.map((v, idx) => ({
      label: parsed.labels[idx] || `#${idx + 1}`,
      value: v
    }))
    const positive = items.filter((it) => it.value > 0)
    const total = positive.reduce((acc, it) => acc + it.value, 0)
    if (total <= 0) {
      return {
        svg: renderEmptySvg(
          width,
          height,
          spec.title,
          tc,
          'Valeurs positives requises pour un diagramme circulaire.'
        ),
        statsHtml: ''
      }
    }
    const cx = spec.showLegend ? width * 0.36 : width * 0.5
    const cy = height * 0.54
    const radius = Math.min(width, height) * 0.34
    let angle = -Math.PI / 2
    const slices: string[] = []
    const legendItems: Array<{ label: string; color: string }> = []

    positive.forEach((it, idx) => {
      const frac = it.value / total
      const nextAngle = angle + frac * Math.PI * 2
      const color = palette[idx % palette.length]
      legendItems.push({ label: `${it.label} (${(frac * 100).toFixed(1)}%)`, color })
      if (positive.length === 1) {
        slices.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${escapeXml(color)}" />`)
      } else {
        const x1 = cx + radius * Math.cos(angle)
        const y1 = cy + radius * Math.sin(angle)
        const x2 = cx + radius * Math.cos(nextAngle)
        const y2 = cy + radius * Math.sin(nextAngle)
        const largeArc = frac > 0.5 ? 1 : 0
        slices.push(
          `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${escapeXml(color)}" stroke="${tc.bgFill === 'none' ? '#181a1f' : tc.bgFill}" stroke-width="1.5" />`
        )
      }
      if (spec.showValues && frac >= 0.05) {
        const midAngle = (angle + nextAngle) / 2
        const lx = cx + radius * 0.65 * Math.cos(midAngle)
        const ly = cy + radius * 0.65 * Math.sin(midAngle)
        slices.push(
          `<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600">${(frac * 100).toFixed(0)}%</text>`
        )
      }
      angle = nextAngle
    })

    const legend = spec.showLegend ? renderLegend(legendItems, width, padT, tc) : ''
    const titleSvg = spec.title.trim()
      ? `<text x="${width / 2}" y="24" text-anchor="middle" fill="${tc.textFill}" font-size="14" font-weight="600">${escapeXml(spec.title)}</text>`
      : ''
    const svg = `${svgHeader}<rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${tc.bgFill}" stroke="${tc.borderStroke}" />${titleSvg}${slices.join('')}${legend}</svg>`
    const statsHtml = `${positive.length} parts · total = <strong>${formatNum(total)}</strong>`
    return { svg, statsHtml }
  }

  // --- 7. STEM-AND-LEAF PLOT ---
  if (spec.type === 'stemleaf') {
    const rawLines = spec.rawData
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const manualLines = rawLines
      .map((line) => line.match(/^(-?\d+)\s*[|;:]\s*(.+)$/))
      .filter((m): m is RegExpMatchArray => m !== null)

    const stemRows: Array<{ stem: string; leaves: string[] }> = []
    const numericValues: number[] = []
    let leafScale = 1

    if (manualLines.length > 0 && manualLines.length === rawLines.length) {
      for (const m of manualLines) {
        const stemNum = Number(m[1])
        const leafTokens = m[2]
          .split(/[\s,]+/)
          .map((t) => t.trim())
          .filter(Boolean)
        stemRows.push({ stem: m[1], leaves: leafTokens })
        for (const lt of leafTokens) {
          const lNum = Number(lt)
          if (Number.isFinite(lNum)) {
            numericValues.push(stemNum < 0 ? stemNum * 10 - lNum : stemNum * 10 + lNum)
          }
        }
      }
    } else {
      const clean = parsed.values.filter((v) => Number.isFinite(v))
      numericValues.push(...clean)
      const allInts = clean.every((v) => Math.abs(v - Math.round(v)) < 1e-9)
      leafScale = allInts ? 1 : 10
      const scaled = clean.map((v) => Math.round(v * leafScale)).sort((a, b) => a - b)

      const stemMap = new Map<number, number[]>()
      for (const val of scaled) {
        const stem = val < 0 ? Math.ceil(val / 10) : Math.floor(val / 10)
        const leaf = Math.abs(val % 10)
        const existing = stemMap.get(stem)
        if (existing) existing.push(leaf)
        else stemMap.set(stem, [leaf])
      }

      const stems = Array.from(stemMap.keys()).sort((a, b) => a - b)
      const minStem = stems[0]
      const maxStem = stems[stems.length - 1]
      const fullStems: number[] = []
      if (maxStem - minStem <= 35) {
        for (let s = minStem; s <= maxStem; s += 1) fullStems.push(s)
      } else {
        fullStems.push(...stems)
      }
      for (const s of fullStems) {
        stemRows.push({ stem: String(s), leaves: (stemMap.get(s) ?? []).map(String) })
      }
    }

    const rowHeight = 22
    const topY = 56
    const bottomPad = 42
    const svgH = Math.max(height, topY + stemRows.length * rowHeight + bottomPad)
    const stemColX = 96
    const sepX = 112
    const leafStartX = 128

    const rowsHtml = stemRows
      .map((row, idx) => {
        const y = topY + idx * rowHeight
        const leaves = row.leaves.join(' ')
        const rowBg =
          idx % 2 === 0
            ? `<rect x="20" y="${y - 14}" width="${width - 40}" height="${rowHeight}" rx="3" fill="${tc.gridStroke}" fill-opacity="0.45" />`
            : ''
        return `${rowBg}<text x="${stemColX}" y="${y}" text-anchor="end" fill="${escapeXml(spec.primaryColor)}" font-size="13" font-weight="600" font-family="Consolas, monospace">${escapeXml(row.stem)}</text><text x="${leafStartX}" y="${y}" text-anchor="start" fill="${tc.textFill}" font-size="13" font-family="Consolas, monospace">${escapeXml(leaves)}</text>`
      })
      .join('')

    const firstWithLeaf = stemRows.find((r) => r.leaves.length > 0)
    const keyText = firstWithLeaf
      ? `Légende : ${firstWithLeaf.stem} | ${firstWithLeaf.leaves[0]} = ${formatNum((Number(firstWithLeaf.stem) * 10 + (Number(firstWithLeaf.stem) < 0 ? -Number(firstWithLeaf.leaves[0]) : Number(firstWithLeaf.leaves[0]))) / leafScale)}`
      : ''
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${svgH}" style="width:100%;max-width:${width}px;height:auto;display:block;font-family:Inter,system-ui,sans-serif;"><rect x="0" y="0" width="${width}" height="${svgH}" rx="8" fill="${tc.bgFill}" stroke="${tc.borderStroke}" /><text x="${width / 2}" y="24" text-anchor="middle" fill="${tc.textFill}" font-size="14" font-weight="600">${escapeXml(spec.title || 'Diagramme tige et feuilles')}</text><text x="${stemColX}" y="40" text-anchor="end" fill="${tc.mutedFill}" font-size="11" font-weight="600">Tige</text><text x="${leafStartX}" y="40" text-anchor="start" fill="${tc.mutedFill}" font-size="11" font-weight="600">Feuilles</text><line x1="${sepX}" y1="30" x2="${sepX}" y2="${svgH - 28}" stroke="${escapeXml(spec.primaryColor)}" stroke-width="1.5" stroke-opacity="0.7" />${rowsHtml}<text x="24" y="${svgH - 12}" text-anchor="start" fill="${tc.mutedFill}" font-size="11">${escapeXml(keyText)}</text></svg>`
    const stats = computeSummaryStats(numericValues)
    const statsHtml = stats
      ? `n = ${stats.n} · étendue = [${formatNum(stats.min)}; ${formatNum(stats.max)}] · médiane = <strong>${formatNum(stats.median)}</strong>`
      : ''
    return { svg, statsHtml }
  }

  // --- 8. LINE CHART (Single or Multi-Series) ---
  if (spec.type === 'line') {
    if (multi && multi.seriesValues.length >= 2) {
      const cats = multi.categories
      const allVals = multi.seriesValues.flat()
      const minAuto = Math.min(...allVals)
      const maxAuto = Math.max(...allVals)
      const yPadSpan = Math.max(1e-6, maxAuto - minAuto) * 0.08
      const yBounds = buildNumericBounds(
        minAuto - yPadSpan,
        maxAuto + yPadSpan,
        spec.yMin,
        spec.yMax
      )
      const ySpan = yBounds.max - yBounds.min
      const axes = renderAxes(
        width,
        height,
        padL,
        padR,
        padT,
        padB,
        spec.title,
        spec.xLabel,
        spec.yLabel,
        tc
      )
      const gridY = renderGridAndTicksY(
        padL,
        padT,
        plotW,
        plotH,
        yBounds.min,
        yBounds.max,
        spec.showGrid,
        tc,
        4
      )

      const xTicks = cats
        .map((c, idx) => {
          const px = cats.length === 1 ? padL + plotW / 2 : padL + (idx / (cats.length - 1)) * plotW
          const vGrid =
            spec.showGrid && idx > 0 && idx < cats.length - 1
              ? `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${padT + plotH}" stroke="${tc.gridStroke}" stroke-width="1" />`
              : ''
          return `${vGrid}<text x="${px.toFixed(1)}" y="${padT + plotH + 16}" text-anchor="middle" fill="${tc.mutedFill}" font-size="10.5">${escapeXml(c.slice(0, 10))}</text>`
        })
        .join('')

      const seriesSvg = multi.seriesValues
        .map((vals, sIdx) => {
          const color = palette[sIdx % palette.length]
          const coords = vals.map((v, idx) => ({
            x: cats.length === 1 ? padL + plotW / 2 : padL + (idx / (cats.length - 1)) * plotW,
            y: padT + plotH - ((v - yBounds.min) / ySpan) * plotH,
            v
          }))
          const pathD = spec.smoothCurve
            ? buildSmoothPath(coords)
            : coords
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ')
          const dots =
            spec.pointRadius > 0
              ? coords
                  .map((p, pIdx) => {
                    const tip = `${multi.seriesNames[sIdx]} (${cats[pIdx]}) : ${formatNum(p.v)}`
                    return `<circle class="nf-chart-pt" data-nf-tip="${escapeXml(tip)}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${spec.pointRadius}" fill="${escapeXml(color)}"><title>${escapeXml(tip)}</title></circle>`
                  })
                  .join('')
              : ''
          const valTexts = spec.showValues
            ? coords
                .map(
                  (p) =>
                    `<text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" fill="${tc.textFill}" font-size="9.5">${formatNum(p.v)}</text>`
                )
                .join('')
            : ''
          return `<path d="${pathD}" fill="none" stroke="${escapeXml(color)}" stroke-width="${spec.strokeWidth}"${dashAttr} />${dots}${valTexts}`
        })
        .join('')

      const legend = spec.showLegend
        ? renderLegend(
            multi.seriesNames.map((n, i) => ({ label: n, color: palette[i % palette.length] })),
            width,
            padT,
            tc
          )
        : ''

      const svg = `${svgHeader}${axes}${gridY}${xTicks}<g clip-path="url(#${clipId})">${seriesSvg}</g>${legend}</svg>`
      const statsHtml = `${cats.length} points · ${multi.seriesNames.length} séries (${multi.seriesNames.map(escapeXml).join(', ')})`
      return { svg, statsHtml }
    }

    const ptsData =
      parsed.points.length >= 2
        ? [...parsed.points].sort((a, b) => a.x - b.x)
        : parsed.values.map((v, idx) => ({ x: idx + 1, y: v }))

    const xs = ptsData.map((p) => p.x)
    const ys = ptsData.map((p) => p.y)
    const autoXMin = Math.min(...xs)
    const autoXMax = Math.max(...xs) === Math.min(...xs) ? Math.min(...xs) + 1 : Math.max(...xs)
    const autoYMin = Math.min(...ys)
    const autoYMax = Math.max(...ys) === Math.min(...ys) ? Math.min(...ys) + 1 : Math.max(...ys)
    const xBounds = buildNumericBounds(autoXMin, autoXMax, spec.xMin, spec.xMax)
    const yBounds = buildNumericBounds(autoYMin, autoYMax, spec.yMin, spec.yMax)
    const xSpan = xBounds.max - xBounds.min
    const ySpan = yBounds.max - yBounds.min
    const mapX = (x: number): number => padL + ((x - xBounds.min) / xSpan) * plotW
    const mapY = (y: number): number => padT + plotH - ((y - yBounds.min) / ySpan) * plotH

    const coords = ptsData.map((p) => ({ x: mapX(p.x), y: mapY(p.y), v: p.y }))
    const pathD = spec.smoothCurve
      ? buildSmoothPath(coords)
      : coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
    const dots =
      spec.pointRadius > 0
        ? coords
            .map((p, idx) => {
              const tip = `(${formatNum(ptsData[idx].x)} ; ${formatNum(ptsData[idx].y)})`
              return `<circle class="nf-chart-pt" data-nf-tip="${escapeXml(tip)}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${spec.pointRadius}" fill="${escapeXml(spec.secondaryColor)}"><title>${escapeXml(tip)}</title></circle>`
            })
            .join('')
        : ''
    const valTexts = spec.showValues
      ? coords
          .map(
            (p) =>
              `<text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" fill="${tc.textFill}" font-size="10">${formatNum(p.v)}</text>`
          )
          .join('')
      : ''

    const gridY = renderGridAndTicksY(
      padL,
      padT,
      plotW,
      plotH,
      yBounds.min,
      yBounds.max,
      spec.showGrid,
      tc,
      4
    )
    const gridX = renderGridAndTicksX(
      padL,
      padT,
      plotW,
      plotH,
      xBounds.min,
      xBounds.max,
      spec.showGrid,
      tc,
      4
    )
    const axes = renderAxes(
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      spec.title,
      spec.xLabel,
      spec.yLabel,
      tc
    )
    const svg = `${svgHeader}${axes}${gridY}${gridX}<g clip-path="url(#${clipId})"><path d="${pathD}" fill="none" stroke="${escapeXml(spec.primaryColor)}" stroke-width="${spec.strokeWidth}"${dashAttr} />${dots}${valTexts}</g></svg>`
    const stats = computeSummaryStats(ys)
    const statsHtml = stats
      ? `n = ${stats.n} · moyenne = <strong>${formatNum(stats.mean)}</strong> · min = ${formatNum(stats.min)} · max = ${formatNum(stats.max)}`
      : ''
    return { svg, statsHtml }
  }

  // --- 9. SCATTER (+ Optional Linear Regression) ---
  const scatterPts =
    parsed.points.length >= 2
      ? parsed.points
      : parsed.values.map((v, idx) => ({ x: idx + 1, y: v }))

  const xs = scatterPts.map((p) => p.x)
  const ys = scatterPts.map((p) => p.y)
  const rawMinX = Math.min(...xs)
  const rawMaxX = Math.max(...xs)
  const rawMinY = Math.min(...ys)
  const rawMaxY = Math.max(...ys)
  const padSpanX = rawMaxX === rawMinX ? 1 : (rawMaxX - rawMinX) * 0.06
  const padSpanY = rawMaxY === rawMinY ? 1 : (rawMaxY - rawMinY) * 0.08
  const autoXMin = rawMinX - padSpanX
  const autoXMax = rawMaxX + padSpanX
  const autoYMin = rawMinY - padSpanY
  const autoYMax = rawMaxY + padSpanY
  const xBounds = buildNumericBounds(autoXMin, autoXMax, spec.xMin, spec.xMax)
  const yBounds = buildNumericBounds(autoYMin, autoYMax, spec.yMin, spec.yMax)
  const mapX = (x: number): number =>
    padL + ((x - xBounds.min) / (xBounds.max - xBounds.min)) * plotW
  const mapY = (y: number): number =>
    padT + plotH - ((y - yBounds.min) / (yBounds.max - yBounds.min)) * plotH

  const reg = spec.showRegression ? computeLinearRegression(scatterPts) : null
  let regLine = ''
  if (reg) {
    const y1 = reg.slope * xBounds.min + reg.intercept
    const y2 = reg.slope * xBounds.max + reg.intercept
    regLine = `<line x1="${mapX(xBounds.min).toFixed(1)}" y1="${mapY(y1).toFixed(1)}" x2="${mapX(xBounds.max).toFixed(1)}" y2="${mapY(y2).toFixed(1)}" stroke="${escapeXml(spec.secondaryColor)}" stroke-width="${spec.strokeWidth}" stroke-dasharray="6 4" />`
  }

  const ptRadius = Math.max(2, spec.pointRadius)
  const dots = scatterPts
    .map((pt) => {
      const tip = `(${formatNum(pt.x)} ; ${formatNum(pt.y)})`
      return `<circle class="nf-chart-pt" data-nf-tip="${escapeXml(tip)}" cx="${mapX(pt.x).toFixed(1)}" cy="${mapY(pt.y).toFixed(1)}" r="${ptRadius}" fill="${escapeXml(spec.primaryColor)}" fill-opacity="0.9"><title>${escapeXml(tip)}</title></circle>`
    })
    .join('')

  const xBar = xs.reduce((a, b) => a + b, 0) / xs.length
  const yBar = ys.reduce((a, b) => a + b, 0) / ys.length
  const gx = mapX(xBar)
  const gy = mapY(yBar)
  const gTip = `G(${formatNum(xBar)} ; ${formatNum(yBar)})`
  const gColor = '#34d399'
  const meanLinesHtml =
    spec.showMeanLines && scatterPts.length >= 2
      ? `<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + plotH}" stroke="${gColor}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="4 4" /><line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="${gColor}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="4 4" />`
      : ''
  const gMarker =
    spec.showMeanPoint && scatterPts.length >= 2
      ? `<g class="nf-chart-pt" data-nf-tip="${escapeXml(gTip)}"><title>${escapeXml(gTip)}</title><line x1="${(gx - 7).toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(gx + 7).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="${gColor}" stroke-width="1.8" /><line x1="${gx.toFixed(1)}" y1="${(gy - 7).toFixed(1)}" x2="${gx.toFixed(1)}" y2="${(gy + 7).toFixed(1)}" stroke="${gColor}" stroke-width="1.8" /><circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${Math.max(4.5, ptRadius + 1.2)}" fill="${gColor}" fill-opacity="0.35" stroke="#ffffff" stroke-width="1.5" /><text x="${(gx + 9).toFixed(1)}" y="${(gy - 8).toFixed(1)}" fill="${gColor}" font-size="11.5" font-weight="700">G</text></g>`
      : ''
  let extremaHtml = ''
  if (spec.showExtrema && scatterPts.length >= 2) {
    let minPt = scatterPts[0]
    let maxPt = scatterPts[0]
    for (const pt of scatterPts) {
      if (pt.y < minPt.y) minPt = pt
      if (pt.y > maxPt.y) maxPt = pt
    }
    const minTip = `Min (${formatNum(minPt.x)} ; ${formatNum(minPt.y)})`
    const maxTip = `Max (${formatNum(maxPt.x)} ; ${formatNum(maxPt.y)})`
    extremaHtml =
      `<circle class="nf-chart-pt" data-nf-tip="${escapeXml(minTip)}" cx="${mapX(minPt.x).toFixed(1)}" cy="${mapY(minPt.y).toFixed(1)}" r="${ptRadius + 2.2}" fill="none" stroke="#38bdf8" stroke-width="1.8"><title>${escapeXml(minTip)}</title></circle>` +
      `<text x="${(mapX(minPt.x) + 7).toFixed(1)}" y="${(mapY(minPt.y) + 12).toFixed(1)}" fill="#38bdf8" font-size="10" font-weight="600">Min</text>` +
      `<circle class="nf-chart-pt" data-nf-tip="${escapeXml(maxTip)}" cx="${mapX(maxPt.x).toFixed(1)}" cy="${mapY(maxPt.y).toFixed(1)}" r="${ptRadius + 2.2}" fill="none" stroke="#f472b6" stroke-width="1.8"><title>${escapeXml(maxTip)}</title></circle>` +
      `<text x="${(mapX(maxPt.x) + 7).toFixed(1)}" y="${(mapY(maxPt.y) - 6).toFixed(1)}" fill="#f472b6" font-size="10" font-weight="600">Max</text>`
  }

  const gridY = renderGridAndTicksY(
    padL,
    padT,
    plotW,
    plotH,
    yBounds.min,
    yBounds.max,
    spec.showGrid,
    tc,
    4
  )
  const gridX = renderGridAndTicksX(
    padL,
    padT,
    plotW,
    plotH,
    xBounds.min,
    xBounds.max,
    spec.showGrid,
    tc,
    4
  )
  const axes = renderAxes(
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    spec.title,
    spec.xLabel,
    spec.yLabel,
    tc
  )
  const legendItems: Array<{ label: string; color: string }> = [
    { label: 'Observations', color: spec.primaryColor }
  ]
  if (spec.showMeanPoint && scatterPts.length >= 2) {
    legendItems.push({ label: `G(${formatNum(xBar)} ; ${formatNum(yBar)})`, color: gColor })
  }
  if (reg) {
    legendItems.push({
      label: `y = ${formatNum(reg.slope)}x + ${formatNum(reg.intercept)}`,
      color: spec.secondaryColor
    })
  }
  const legend = spec.showLegend ? renderLegend(legendItems, width, padT, tc) : ''

  const svg = `${svgHeader}${axes}${gridY}${gridX}<g clip-path="url(#${clipId})">${meanLinesHtml}${regLine}${dots}${extremaHtml}${gMarker}</g>${legend}</svg>`
  const gText =
    scatterPts.length >= 2
      ? `<strong>G(${formatNum(xBar)} ; ${formatNum(yBar)})</strong>`
      : ''
  const statsHtml = reg
    ? `${gText} · y = <strong>${formatNum(reg.slope)}x ${reg.intercept >= 0 ? '+' : '-'} ${formatNum(Math.abs(reg.intercept))}</strong> · r = ${reg.r.toFixed(3)} · R² = <strong>${reg.r2.toFixed(3)}</strong>`
    : gText || `n = ${scatterPts.length} points`
  return { svg, statsHtml }
}

export function renderChartFigureHtml(rawSpec: ChartSpec): string {
  const spec = normalizeChartSpec(rawSpec)
  const { svg, statsHtml } = renderChartSvg(spec)
  const encoded = escapeXml(JSON.stringify(spec))
  const caption = spec.showStats && statsHtml ? `<div class="caption">${statsHtml}</div>` : ''
  return `<figure class="figure nf-chart" data-nf-chart="${encoded}">${svg}${caption}</figure>`
}
