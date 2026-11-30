import React, { useEffect, useMemo, useRef, useState } from 'react'
import { MATH_CATEGORIES, searchMathCatalog, type MathCatalogItem } from '../utils/mathCatalog'

interface MathPaletteProps {
  isOpen: boolean
  onClose: () => void
  onSelect: (item: MathCatalogItem) => void
}

export const MathPalette: React.FC<MathPaletteProps> = ({ isOpen, onClose, onSelect }) => {
  if (!isOpen) return null
  return <MathPaletteDialog onClose={onClose} onSelect={onSelect} />
}

const MathPaletteDialog: React.FC<Omit<MathPaletteProps, 'isOpen'>> = ({ onClose, onSelect }) => {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Tout')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const items = useMemo(() => searchMathCatalog(query, category), [query, category])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!listRef.current) return
    const active = listRef.current.querySelector<HTMLElement>(`[data-idx="${selectedIndex}"]`)
    active?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0))
      return
    }
    if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault()
      onSelect(items[selectedIndex])
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: 72,
        background: 'rgba(0,0,0,0.42)'
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        style={{
          width: 460,
          maxWidth: 'calc(100vw - 24px)',
          background: '#18181b',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: 10,
          boxShadow: '0 20px 50px rgba(0,0,0,0.65)',
          overflow: 'hidden',
          color: '#e4e4e7',
          fontFamily: "'Segoe UI', system-ui, sans-serif"
        }}
      >
        <div style={{ padding: 10, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            placeholder="Chercher : indice, puissance, haut et bas, ro, ecart type, f fantaisie…"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              height: 32,
              padding: '0 10px',
              borderRadius: 6,
              border: '1px solid rgba(56,189,248,0.5)',
              background: '#27272a',
              color: '#f4f4f5',
              fontSize: 13,
              outline: 'none'
            }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
            {['Tout', ...MATH_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat)
                  setSelectedIndex(0)
                }}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '2px 9px',
                  fontSize: 11,
                  cursor: 'pointer',
                  background: category === cat ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.06)',
                  color: category === cat ? '#7dd3fc' : '#a1a1aa',
                  fontWeight: category === cat ? 600 : 400
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div ref={listRef} style={{ maxHeight: 300, overflowY: 'auto', padding: 4 }}>
          {items.length === 0 ? (
            <div style={{ padding: 18, textAlign: 'center', color: '#71717a', fontSize: 12 }}>
              Aucun élément trouvé
            </div>
          ) : (
            items.map((it, idx) => (
              <div
                key={it.id}
                data-idx={idx}
                onMouseEnter={() => setSelectedIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  onSelect(it)
                }}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '52px 1fr',
                  columnGap: 10,
                  alignItems: 'center',
                  padding: '6px 8px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  background: idx === selectedIndex ? 'rgba(56,189,248,0.16)' : 'transparent',
                  boxShadow: idx === selectedIndex ? 'inset 2px 0 0 #38bdf8' : 'none'
                }}
              >
                <span
                  style={{
                    display: 'grid',
                    placeItems: 'center',
                    height: 30,
                    borderRadius: 5,
                    background: 'rgba(255,255,255,0.05)',
                    color: '#7dd3fc',
                    fontFamily: 'Georgia, serif',
                    fontSize: 15
                  }}
                >
                  {it.preview}
                </span>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: '#f4f4f5' }}>{it.name}</div>
                  <div
                    style={{
                      fontSize: 11,
                      color: '#a1a1aa',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {it.description}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
