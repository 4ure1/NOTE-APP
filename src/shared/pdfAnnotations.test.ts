import { describe, expect, it } from 'vitest'
import { findAnnotationAt, type PdfAnnotation } from './pdfAnnotations'

const ann = (id: string, page: number, x: number, y: number): PdfAnnotation => ({
  id,
  pageNumber: page,
  text: id,
  color: 'yellow',
  rects: [{ x, y, width: 0.2, height: 0.05 }],
  createdAt: '2026-12-02T00:00:00.000Z'
})

describe('findAnnotationAt', () => {
  const list = [ann('a', 1, 0.1, 0.1), ann('b', 1, 0.2, 0.12), ann('c', 2, 0.1, 0.1)]

  it('trouve le surlignage sous le point, sur la bonne page', () => {
    expect(findAnnotationAt(list, 1, 0.15, 0.12)?.id).toBe('a')
    expect(findAnnotationAt(list, 2, 0.15, 0.12)?.id).toBe('c')
  })

  it('le dernier posé gagne quand ils se chevauchent', () => {
    expect(findAnnotationAt(list, 1, 0.25, 0.13)?.id).toBe('b')
  })

  it('rien hors des rectangles', () => {
    expect(findAnnotationAt(list, 1, 0.9, 0.9)).toBeNull()
    expect(findAnnotationAt(list, 3, 0.15, 0.12)).toBeNull()
  })
})
