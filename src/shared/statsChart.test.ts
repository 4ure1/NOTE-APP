import { describe, expect, it } from 'vitest'
import {
  computeLinearRegression,
  computeSummaryStats,
  evalMathExpr,
  extractTablesFromHtml,
  inferChartSpecFromRawData,
  inferChartSpecFromTableHtml,
  normalCdf,
  parseMultiSeriesInput,
  parseRawChartInput,
  renderChartFigureHtml,
  renderChartSvg,
  type ChartSpec
} from './statsChart'

describe('statsChart', () => {
  it('calcule correctement les indicateurs statistiques (moyenne, médiane, quartiles, écart-type)', () => {
    const s = computeSummaryStats([10, 12, 14, 16, 18])
    expect(s).not.toBeNull()
    expect(s!.n).toBe(5)
    expect(s!.mean).toBeCloseTo(14, 6)
    expect(s!.median).toBeCloseTo(14, 6)
    expect(s!.q1).toBeCloseTo(12, 6)
    expect(s!.q3).toBeCloseTo(16, 6)
    expect(s!.min).toBe(10)
    expect(s!.max).toBe(18)
    expect(s!.stdPop).toBeCloseTo(Math.sqrt(8), 5)
  })

  it('calcule la régression linéaire et R² pour un nuage de points', () => {
    const reg = computeLinearRegression([
      { x: 1, y: 3 },
      { x: 2, y: 5 },
      { x: 3, y: 7 },
      { x: 4, y: 9 }
    ])
    expect(reg).not.toBeNull()
    expect(reg!.slope).toBeCloseTo(2, 6)
    expect(reg!.intercept).toBeCloseTo(1, 6)
    expect(reg!.r2).toBeCloseTo(1, 6)
  })

  it('calcule la fonction de répartition de la loi normale N(0,1)', () => {
    expect(normalCdf(0, 0, 1)).toBeCloseTo(0.5, 5)
    expect(normalCdf(1.96, 0, 1) - normalCdf(-1.96, 0, 1)).toBeCloseTo(0.95, 2)
  })

  it('parse une saisie libre (nombres seuls, Label;Valeur, X;Y)', () => {
    expect(parseRawChartInput('12, 15, 18, 14')).toEqual({
      values: [12, 15, 18, 14],
      labels: ['1', '2', '3', '4'],
      points: [
        { x: 1, y: 12 },
        { x: 2, y: 15 },
        { x: 3, y: 18 },
        { x: 4, y: 14 }
      ]
    })
    const labeled = parseRawChartInput('Jan; 10\nFev; 20')
    expect(labeled.labels).toEqual(['Jan', 'Fev'])
    expect(labeled.values).toEqual([10, 20])
  })

  it('génère du SVG statique valide pour chacun des 8 types et échappe le HTML', () => {
    const types: ChartSpec['type'][] = [
      'bar',
      'hist',
      'line',
      'scatter',
      'boxplot',
      'normal',
      'pie',
      'stemleaf'
    ]
    for (const type of types) {
      const html = renderChartFigureHtml({
        type,
        title: 'Test <script>alert(1)</script>',
        rawData: type === 'scatter' ? '1;2\n2;4\n3;5\n4;8' : '10, 12, 15, 14, 18, 20',
        xLabel: 'X',
        yLabel: 'Y',
        showStats: true,
        normalMu: 0,
        normalSigma: 1,
        normalFrom: -1,
        normalTo: 1
      })
      expect(html).toContain('<figure class="figure nf-chart"')
      expect(html).toContain('<svg')
      expect(html).toContain('data-nf-chart=')
      expect(html).not.toContain('<script>')
    }
  })

  it('génère un diagramme tige et feuilles depuis des nombres ou des lignes "tige | feuilles"', () => {
    const autoHtml = renderChartFigureHtml({
      type: 'stemleaf',
      title: 'Notes',
      rawData: '12, 14, 17, 20, 23, 25, 28, 31',
      xLabel: '',
      yLabel: '',
      showStats: true,
      normalMu: 0,
      normalSigma: 1,
      normalFrom: -1,
      normalTo: 1
    })
    expect(autoHtml).toContain('Tige')
    expect(autoHtml).toContain('Feuilles')
    expect(autoHtml).toContain('2 4 7')
    expect(autoHtml).toContain('0 3 5 8')

    const manualHtml = renderChartFigureHtml({
      type: 'stemleaf',
      title: 'Manuel',
      rawData: '1 | 2 5\n2 | 0 4 9',
      xLabel: '',
      yLabel: '',
      showStats: false,
      normalMu: 0,
      normalSigma: 1,
      normalFrom: -1,
      normalTo: 1
    })
    expect(manualHtml).toContain('2 5')
    expect(manualHtml).toContain('0 4 9')
  })

  it('évalue des expressions mathématiques sans eval (priorité, multiplication implicite, fonctions)', () => {
    expect(evalMathExpr('2x + 1', 3)).toBeCloseTo(7, 6)
    expect(evalMathExpr('-x^2', 3)).toBeCloseTo(-9, 6)
    expect(evalMathExpr('(-x)^2', 3)).toBeCloseTo(9, 6)
    expect(evalMathExpr('(x-1)(x+1)', 4)).toBeCloseTo(15, 6)
    expect(evalMathExpr('2sin(pi/2) + sqrt(16)', 0)).toBeCloseTo(6, 6)
    expect(evalMathExpr('ln(e^2)', 0)).toBeCloseTo(2, 6)
    expect(evalMathExpr('1/x', 0)).toBeNull()
    expect(evalMathExpr('sqrt(x)', -1)).toBeNull()
    expect(evalMathExpr('sin(', 0)).toBeNull()
  })

  it('trace des courbes f(x), divise les asymptotes et calcule l’intégrale hachurée', () => {
    const html = renderChartFigureHtml({
      type: 'func',
      title: 'Parabole & Inverse',
      rawData: '',
      funcExprs: 'x^2\n1/x',
      xLabel: 'x',
      yLabel: 'y',
      showStats: true,
      normalMu: 0,
      normalSigma: 1,
      normalFrom: -1,
      normalTo: 1,
      xMin: -4,
      xMax: 4,
      yMin: -5,
      yMax: 16,
      shadeIntegral: true,
      integralFrom: 0,
      integralTo: 3
    })
    expect(html).toContain('<figure class="figure nf-chart"')
    expect(html).toContain('clip-path=')
    expect(html).toContain('<polygon points=')
    // ∫_0^3 x^2 dx = 9
    expect(html).toContain('<strong>9</strong>')
    expect(html).toContain('&quot;shadeIntegral&quot;:true')
  })

  it('supporte les données multi-séries et les options de personnalisation (thème, couleurs, classes, lissage)', () => {
    const multiRaw = 'Mois; Ventes; Couts\nJan; 10; 6\nFev; 18; 9\nMar; 24; 11'
    const parsedMulti = parseMultiSeriesInput(multiRaw)
    expect(parsedMulti).not.toBeNull()
    expect(parsedMulti!.categories).toEqual(['Jan', 'Fev', 'Mar'])
    expect(parsedMulti!.seriesNames).toEqual(['Ventes', 'Couts'])
    expect(parsedMulti!.seriesValues).toEqual([
      [10, 18, 24],
      [6, 9, 11]
    ])

    const lineOut = renderChartSvg({
      type: 'line',
      title: 'Tendance',
      rawData: multiRaw,
      theme: 'light',
      primaryColor: '#10b981',
      secondaryColor: '#ef4444',
      smoothCurve: true,
      lineStyle: 'dashed',
      width: 640,
      height: 360
    })
    expect(lineOut.svg).toContain('viewBox="0 0 640 360"')
    expect(lineOut.svg).toContain('fill="#ffffff"')
    expect(lineOut.svg).toContain('#10b981')
    expect(lineOut.svg).toContain('#ef4444')
    expect(lineOut.svg).toContain('stroke-dasharray="7 4"')
    expect(lineOut.svg).toContain(' C ')

    const histOut = renderChartSvg({
      type: 'hist',
      title: 'Histo custom',
      rawData: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10',
      bins: 5
    })
    expect(histOut.statsHtml).toContain('(5 classes)')
  })

  it('devine automatiquement le type de graphe, les axes X/Y et transpose les tableaux horizontaux', () => {
    const verticalHtml =
      '<table><tr><th><mjx-container data-nf-tex="$x_i$"><svg></svg></mjx-container></th><th>n_i</th></tr>' +
      '<tr><td>10</td><td>4</td></tr><tr><td>12</td><td>7</td></tr><tr><td>15</td><td>3</td></tr></table>'
    const vSpec = inferChartSpecFromTableHtml(verticalHtml)
    expect(vSpec.type).toBe('scatter')
    expect(vSpec.xLabel).toBe('x_i')
    expect(vSpec.yLabel).toBe('n_i')
    expect(vSpec.rawData).toBe('10; 4\n12; 7\n15; 3')

    const horizHtml =
      '<table><tr><th>X</th><td>1</td><td>2</td><td>3</td></tr>' +
      '<tr><th>Y</th><td>2</td><td>5</td><td>8</td></tr></table>'
    const extracted = extractTablesFromHtml(horizHtml)
    expect(extracted.length).toBe(1)
    expect(extracted[0].suggested.type).toBe('scatter')
    expect(extracted[0].suggested.xLabel).toBe('X')
    expect(extracted[0].suggested.yLabel).toBe('Y')
    expect(extracted[0].rawData).toBe('1; 2\n2; 5\n3; 8')

    const multiTable =
      '<table><tr><th>Mois</th><th>Ventes</th><th>Couts</th></tr><tr><td>Jan</td><td>10</td><td>6</td></tr><tr><td>Fev</td><td>18</td><td>9</td></tr></table>'
    const mSpec = inferChartSpecFromTableHtml(multiTable)
    expect(mSpec.type).toBe('bar')
    expect(mSpec.xLabel).toBe('Mois')

    const rawGuess = inferChartSpecFromRawData('1 2\n2 5\n3 9')
    expect(rawGuess.type).toBe('scatter')
  })

  it('marque le point moyen G, les coordonnées au survol, les lignes moyennes et les extrema sur nuage', () => {
    const out = renderChartSvg({
      type: 'scatter',
      title: 'Nuage',
      rawData: '2; 4\n4; 8\n6; 12',
      showMeanPoint: true,
      showMeanLines: true,
      showExtrema: true
    })
    // Point moyen G(4 ; 8)
    expect(out.svg).toContain('data-nf-tip="G(4 ; 8)"')
    expect(out.statsHtml).toContain('G(4 ; 8)')
    expect(out.svg).toContain('data-nf-tip="(2 ; 4)"')
    expect(out.svg).toContain('Min (2 ; 4)')
    expect(out.svg).toContain('Max (6 ; 12)')
    expect(out.svg).toContain('class="nf-chart-legend"')
    expect(out.svg).toContain('svg:hover .nf-chart-legend')

    const noG = renderChartSvg({
      type: 'scatter',
      title: 'Sans G',
      rawData: '2; 4\n4; 8',
      showMeanPoint: false
    })
    expect(noG.svg).not.toContain('data-nf-tip="G(')
  })
})
