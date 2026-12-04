/**
 * Zoom centré sur la souris : défilement à appliquer après un changement d'échelle pour que le point
 * sous le curseur reste sous le curseur (lecteur PDF, Ctrl+molette).
 *
 * `mx`, `my` : position de la souris dans la zone qui défile ; `ratio` : nouvelle échelle / ancienne.
 */
export function anchoredScroll(
  scrollLeft: number,
  scrollTop: number,
  mx: number,
  my: number,
  ratio: number
): { left: number; top: number } {
  if (!Number.isFinite(ratio) || ratio <= 0) return { left: scrollLeft, top: scrollTop }
  return {
    left: Math.max(0, (scrollLeft + mx) * ratio - mx),
    top: Math.max(0, (scrollTop + my) * ratio - my)
  }
}

/** Pas de zoom des raccourcis Ctrl + / Ctrl − du lecteur PDF, bornés comme ses boutons. */
export function stepPdfScale(scale: number, direction: 'in' | 'out' | 'reset'): number {
  if (direction === 'reset') return 1
  const next = direction === 'in' ? scale + 0.15 : scale - 0.15
  return parseFloat(Math.min(Math.max(next, 0.25), 4.5).toFixed(2))
}
