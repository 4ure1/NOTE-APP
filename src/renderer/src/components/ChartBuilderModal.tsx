import React, { useMemo, useState } from 'react'
import {
  DEFAULT_CHART_SPEC,
  extractTablesFromHtml,
  normalizeChartSpec,
  renderChartFigureHtml,
  renderChartSvg,
  type ChartSpec,
  type ChartTheme,
  type ChartType,
  type NormalizedChartSpec
} from '../utils/statsChart'

interface ChartBuilderModalProps {
  isOpen: boolean
  initialSpec?: Partial<ChartSpec> | null
  noteHtml?: string
  isEditing?: boolean
  onClose: () => void
  onSubmit: (html: string) => void
}

type ModalTab = 'data' | 'style' | 'axes'

const CHART_TYPES: Array<{ id: ChartType; label: string }> = [
  { id: 'func', label: 'Courbe f(x)' },
  { id: 'bar', label: 'Barres' },
  { id: 'hist', label: 'Histogramme' },
  { id: 'line', label: 'Courbe' },
  { id: 'scatter', label: 'Nuage (X,Y)' },
  { id: 'boxplot', label: 'Boîte' },
  { id: 'normal', label: 'Loi Normale' },
  { id: 'pie', label: 'Camembert' },
  { id: 'stemleaf', label: 'Tige/Feuilles' }
]

const COLOR_SWATCHES = ['#569cd6', '#38bdf8', '#34d399', '#f59e0b', '#f472b6', '#a78bfa', '#ef4444']

const FUNC_PRESETS: Array<{ label: string; expr: string }> = [
  { label: 'x² & droite', expr: 'x^2 - 2\n0.5*x + 1' },
  { label: 'sin & cos', expr: 'sin(x)\ncos(x)' },
  { label: 'Gaussienne', expr: 'exp(-x^2 / 2)' },
  { label: '1/x', expr: '1/x' }
]

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  marginTop: 3,
  padding: '5px 8px',
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,0.12)',
  background: '#27272a',
  color: '#f4f4f5',
  fontSize: 12
}

const labelStyle: React.CSSProperties = {
  fontSize: 11.5,
  color: '#a1a1aa',
  display: 'block'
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
  const [activeTab, setActiveTab] = useState<ModalTab>('data')

  const detectedTables = useMemo(() => extractTablesFromHtml(noteHtml || ''), [noteHtml])
  const preview = useMemo(() => renderChartSvg(spec), [spec])

  const update = <K extends keyof NormalizedChartSpec>(
    key: K,
    val: NormalizedChartSpec[K]
  ): void => {
    setSpec((prev) => ({ ...prev, [key]: val }))
  }

  const updateBound = (key: 'xMin' | 'xMax' | 'yMin' | 'yMax', raw: string): void => {
    if (raw.trim() === '') {
      update(key, null)
      return
    }
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) {
      update(key, parsed)
    }
  }

  const renderTabButton = (tab: ModalTab, label: string): React.ReactElement => {
    const active = activeTab === tab
    return (
      <button
        type="button"
        onClick={() => setActiveTab(tab)}
        style={{
          flex: 1,
          padding: '5px 8px',
          fontSize: 11.5,
          fontWeight: active ? 600 : 500,
          borderRadius: 6,
          border: active ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
          background: active ? 'rgba(56,189,248,0.16)' : '#232328',
          color: active ? '#7dd3fc' : '#a1a1aa',
          cursor: 'pointer'
        }}
      >
        {label}
      </button>
    )
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
        padding: 16
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div
        style={{
          width: 940,
          maxWidth: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#18181b',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: 12,
          boxShadow: '0 24px 60px rgba(0,0,0,0.7)',
          color: '#e4e4e7',
          fontFamily: "'Segoe UI', system-ui, sans-serif",
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <strong style={{ fontSize: 15 }}>
            {isEditing ? 'Modifier le graphique' : 'Moteur de tracé & graphiques'}
          </strong>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#a1a1aa',
              fontSize: 18,
              cursor: 'pointer'
            }}
          >
            ✕
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '320px 1fr',
            gap: 16,
            padding: 16,
            overflowY: 'auto'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <div style={{ fontSize: 11.5, color: '#a1a1aa', marginBottom: 4 }}>Type de tracé</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {CHART_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update('type', t.id)}
                    style={{
                      padding: '4px 8px',
                      fontSize: 11.5,
                      borderRadius: 6,
                      border:
                        spec.type === t.id
                          ? '1px solid #38bdf8'
                          : '1px solid rgba(255,255,255,0.1)',
                      background: spec.type === t.id ? 'rgba(56,189,248,0.18)' : '#27272a',
                      color: spec.type === t.id ? '#7dd3fc' : '#d4d4d8',
                      cursor: 'pointer'
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              {renderTabButton('data', 'Données')}
              {renderTabButton('style', 'Style')}
              {renderTabButton('axes', 'Axes & Taille')}
            </div>

            {activeTab === 'data' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={labelStyle}>
                  Titre
                  <input
                    value={spec.title}
                    onChange={(e) => update('title', e.target.value)}
                    placeholder="Titre du graphique"
                    style={inputStyle}
                  />
                </label>

                {spec.type === 'func' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 4
                        }}
                      >
                        <span style={{ fontSize: 11.5, color: '#a1a1aa' }}>
                          Fonctions y = f(x) (1 par ligne)
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                        {FUNC_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => update('funcExprs', p.expr)}
                            style={{
                              padding: '2px 7px',
                              fontSize: 10.5,
                              borderRadius: 5,
                              border: '1px solid rgba(255,255,255,0.12)',
                              background: '#27272a',
                              color: '#d4d4d8',
                              cursor: 'pointer'
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={4}
                        value={spec.funcExprs}
                        onChange={(e) => update('funcExprs', e.target.value)}
                        placeholder={'Ex:\nx^2 - 2\nsin(x)\n2*x + 1'}
                        style={{
                          ...inputStyle,
                          marginTop: 0,
                          fontFamily: 'Consolas, monospace',
                          resize: 'vertical'
                        }}
                      />
                      <div style={{ fontSize: 10.5, color: '#71717a', marginTop: 3 }}>
                        Opérateurs : +, -, *, /, ^, sin, cos, tan, exp, ln, log, sqrt, abs, pi, e
                      </div>
                    </div>

                    <div
                      style={{
                        padding: 8,
                        borderRadius: 6,
                        background: '#222227',
                        border: '1px solid rgba(255,255,255,0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={spec.shadeIntegral}
                          onChange={(e) => update('shadeIntegral', e.target.checked)}
                        />
                        Hachurer l&apos;intégrale de f₁(x) sur [a ; b]
                      </label>
                      {spec.shadeIntegral && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          <label style={labelStyle}>
                            Borne a
                            <input
                              type="number"
                              step="any"
                              value={spec.integralFrom}
                              onChange={(e) => update('integralFrom', Number(e.target.value) || 0)}
                              style={inputStyle}
                            />
                          </label>
                          <label style={labelStyle}>
                            Borne b
                            <input
                              type="number"
                              step="any"
                              value={spec.integralTo}
                              onChange={(e) => update('integralTo', Number(e.target.value) || 0)}
                              style={inputStyle}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                ) : spec.type === 'normal' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={labelStyle}>
                      Moyenne (μ)
                      <input
                        type="number"
                        step="any"
                        value={spec.normalMu}
                        onChange={(e) => update('normalMu', Number(e.target.value) || 0)}
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      Écart-type (σ)
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        value={spec.normalSigma}
                        onChange={(e) =>
                          update('normalSigma', Math.max(0.001, Number(e.target.value) || 1))
                        }
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      Borne gauche (a)
                      <input
                        type="number"
                        step="any"
                        value={spec.normalFrom}
                        onChange={(e) => update('normalFrom', Number(e.target.value) || 0)}
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      Borne droite (b)
                      <input
                        type="number"
                        step="any"
                        value={spec.normalTo}
                        onChange={(e) => update('normalTo', Number(e.target.value) || 0)}
                        style={inputStyle}
                      />
                    </label>
                  </div>
                ) : (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 4
                      }}
                    >
                      <span style={{ fontSize: 11.5, color: '#a1a1aa' }}>
                        Données (liste, Label; Val, ou multi-séries)
                      </span>
                      {detectedTables.length > 0 && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) update('rawData', e.target.value)
                          }}
                          style={{
                            padding: '2px 6px',
                            fontSize: 11,
                            borderRadius: 5,
                            background: '#27272a',
                            color: '#7dd3fc',
                            border: '1px solid rgba(56,189,248,0.4)'
                          }}
                        >
                          <option value="">Importer tableau…</option>
                          {detectedTables.map((tbl, i) => (
                            <option key={i} value={tbl.rawData}>
                              {tbl.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <textarea
                      rows={5}
                      value={spec.rawData}
                      onChange={(e) => update('rawData', e.target.value)}
                      placeholder={'Ex:\n12, 15, 18, 22\nou:\nJan; 10; 14\nFév; 15; 19'}
                      style={{
                        ...inputStyle,
                        marginTop: 0,
                        fontFamily: 'Consolas, monospace',
                        resize: 'vertical'
                      }}
                    />
                  </div>
                )}

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={spec.showStats}
                    onChange={(e) => update('showStats', e.target.checked)}
                  />
                  Afficher le résumé statistique sous le graphe
                </label>
              </div>
            )}

            {activeTab === 'style' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11.5, color: '#a1a1aa', marginBottom: 4 }}>Thème</div>
                  <div style={{ display: 'flex', gap: 6 }}>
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
                        onClick={() => update('theme', th.id)}
                        style={{
                          flex: 1,
                          padding: '4px 8px',
                          fontSize: 11.5,
                          borderRadius: 6,
                          border:
                            spec.theme === th.id
                              ? '1px solid #38bdf8'
                              : '1px solid rgba(255,255,255,0.1)',
                          background: spec.theme === th.id ? 'rgba(56,189,248,0.18)' : '#27272a',
                          color: spec.theme === th.id ? '#7dd3fc' : '#d4d4d8',
                          cursor: 'pointer'
                        }}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: '#a1a1aa', marginBottom: 4 }}>
                    Couleur principale
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="color"
                      value={spec.primaryColor}
                      onChange={(e) => update('primaryColor', e.target.value)}
                      style={{
                        width: 30,
                        height: 24,
                        padding: 0,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer'
                      }}
                    />
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => update('primaryColor', c)}
                        title={c}
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: c,
                          border:
                            spec.primaryColor.toLowerCase() === c
                              ? '2px solid #ffffff'
                              : '1px solid rgba(255,255,255,0.2)',
                          cursor: 'pointer'
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: '#a1a1aa', marginBottom: 4 }}>
                    Couleur secondaire (Série 2 / régression / médiane)
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="color"
                      value={spec.secondaryColor}
                      onChange={(e) => update('secondaryColor', e.target.value)}
                      style={{
                        width: 30,
                        height: 24,
                        padding: 0,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer'
                      }}
                    />
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => update('secondaryColor', c)}
                        title={c}
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: c,
                          border:
                            spec.secondaryColor.toLowerCase() === c
                              ? '2px solid #ffffff'
                              : '1px solid rgba(255,255,255,0.2)',
                          cursor: 'pointer'
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11.5,
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={spec.showGrid}
                      onChange={(e) => update('showGrid', e.target.checked)}
                    />
                    Grille
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11.5,
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={spec.showValues}
                      onChange={(e) => update('showValues', e.target.checked)}
                    />
                    Valeurs affichées
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11.5,
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={spec.showLegend}
                      onChange={(e) => update('showLegend', e.target.checked)}
                    />
                    Légende
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11.5,
                      cursor: 'pointer'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={spec.smoothCurve}
                      onChange={(e) => update('smoothCurve', e.target.checked)}
                    />
                    Courbe lissée
                  </label>
                  {spec.type === 'scatter' && (
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 11.5,
                        cursor: 'pointer',
                        gridColumn: 'span 2'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={spec.showRegression}
                        onChange={(e) => update('showRegression', e.target.checked)}
                      />
                      Droite de régression linéaire
                    </label>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={labelStyle}>
                    Style de trait
                    <select
                      value={spec.lineStyle}
                      onChange={(e) =>
                        update('lineStyle', e.target.value === 'dashed' ? 'dashed' : 'solid')
                      }
                      style={inputStyle}
                    >
                      <option value="solid">Plein</option>
                      <option value="dashed">Pointillé</option>
                    </select>
                  </label>
                  <label style={labelStyle}>
                    Épaisseur ({spec.strokeWidth}px)
                    <input
                      type="range"
                      min="1"
                      max="6"
                      step="0.2"
                      value={spec.strokeWidth}
                      onChange={(e) => update('strokeWidth', Number(e.target.value))}
                      style={{ width: '100%', marginTop: 8 }}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={labelStyle}>
                    Rayon points ({spec.pointRadius}px)
                    <input
                      type="range"
                      min="0"
                      max="10"
                      step="0.5"
                      value={spec.pointRadius}
                      onChange={(e) => update('pointRadius', Number(e.target.value))}
                      style={{ width: '100%', marginTop: 8 }}
                    />
                  </label>
                  {spec.type === 'hist' && (
                    <label style={labelStyle}>
                      Classes (0 = Auto)
                      <input
                        type="number"
                        min="0"
                        max="50"
                        value={spec.bins}
                        onChange={(e) => update('bins', Math.max(0, Number(e.target.value) || 0))}
                        style={inputStyle}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'axes' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={labelStyle}>
                    Label Axe X
                    <input
                      value={spec.xLabel}
                      onChange={(e) => update('xLabel', e.target.value)}
                      placeholder="Optionnel"
                      style={inputStyle}
                    />
                  </label>
                  <label style={labelStyle}>
                    Label Axe Y
                    <input
                      value={spec.yLabel}
                      onChange={(e) => update('yLabel', e.target.value)}
                      placeholder="Optionnel"
                      style={inputStyle}
                    />
                  </label>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 4
                    }}
                  >
                    <span style={{ fontSize: 11.5, color: '#a1a1aa' }}>
                      Bornes manuelles (vide = Auto)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSpec((prev) => ({
                          ...prev,
                          xMin: null,
                          xMax: null,
                          yMin: null,
                          yMax: null
                        }))
                      }
                      style={{
                        padding: '2px 7px',
                        fontSize: 10.5,
                        borderRadius: 5,
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#27272a',
                        color: '#7dd3fc',
                        cursor: 'pointer'
                      }}
                    >
                      Réinitialiser auto
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={labelStyle}>
                      X min
                      <input
                        type="number"
                        step="any"
                        value={spec.xMin ?? ''}
                        onChange={(e) => updateBound('xMin', e.target.value)}
                        placeholder={spec.type === 'func' ? '-10' : 'Auto'}
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      X max
                      <input
                        type="number"
                        step="any"
                        value={spec.xMax ?? ''}
                        onChange={(e) => updateBound('xMax', e.target.value)}
                        placeholder={spec.type === 'func' ? '10' : 'Auto'}
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      Y min
                      <input
                        type="number"
                        step="any"
                        value={spec.yMin ?? ''}
                        onChange={(e) => updateBound('yMin', e.target.value)}
                        placeholder="Auto"
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      Y max
                      <input
                        type="number"
                        step="any"
                        value={spec.yMax ?? ''}
                        onChange={(e) => updateBound('yMax', e.target.value)}
                        placeholder="Auto"
                        style={inputStyle}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11.5, color: '#a1a1aa', marginBottom: 4 }}>
                    Dimensions du graphe
                  </div>
                  <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                    {[
                      { label: 'Compact', w: 460, h: 260 },
                      { label: 'Standard', w: 580, h: 330 },
                      { label: 'Large', w: 760, h: 420 }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setSpec((prev) => ({ ...prev, width: preset.w, height: preset.h }))
                        }
                        style={{
                          flex: 1,
                          padding: '3px 6px',
                          fontSize: 10.5,
                          borderRadius: 5,
                          border: '1px solid rgba(255,255,255,0.12)',
                          background: '#27272a',
                          color: '#d4d4d8',
                          cursor: 'pointer'
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={labelStyle}>
                      Largeur (px)
                      <input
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
                        style={inputStyle}
                      />
                    </label>
                    <label style={labelStyle}>
                      Hauteur (px)
                      <input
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
                        style={inputStyle}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              background: '#111113',
              borderRadius: 8,
              padding: 12,
              border: '1px solid rgba(255,255,255,0.08)',
              minHeight: 360
            }}
          >
            <div style={{ width: '100%' }} dangerouslySetInnerHTML={{ __html: preview.svg }} />
            {spec.showStats && preview.statsHtml && (
              <div
                style={{ marginTop: 8, fontSize: 12, color: '#a1a1aa', textAlign: 'center' }}
                dangerouslySetInnerHTML={{ __html: preview.statsHtml }}
              />
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            padding: '10px 16px',
            borderTop: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'transparent',
              color: '#d4d4d8',
              cursor: 'pointer'
            }}
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => onSubmit(renderChartFigureHtml(spec))}
            style={{
              padding: '6px 16px',
              borderRadius: 6,
              border: 'none',
              background: '#0ea5e9',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {isEditing ? 'Mettre à jour' : 'Insérer le graphique'}
          </button>
        </div>
      </div>
    </div>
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
