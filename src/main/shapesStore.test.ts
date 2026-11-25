import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readShapes, writeShapes } from './shapesStore'

let dir: string
beforeEach(() => {
  dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nf-shapes-')), '.snippets')
})
afterEach(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }))

const shape = {
  id: 's1',
  name: 'N',
  type: 'rect',
  w: 100,
  h: 50,
  color: 'blue',
  mods: [],
  text: ''
}

describe('Mes formes', () => {
  it('absent : liste vide ; écrit puis relu', () => {
    expect(readShapes(dir)).toEqual([])
    expect(writeShapes(dir, [shape])).toEqual([shape])
    expect(readShapes(dir)).toEqual([shape])
    expect(fs.readdirSync(dir)).toEqual(['shapes.json'])
  })

  it('fichier illisible : mis de côté, jamais écrasé', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, 'shapes.json'), '{oups')
    expect(readShapes(dir)).toEqual([])
    writeShapes(dir, [shape], 42)
    expect(fs.readFileSync(path.join(dir, 'shapes.corrupt-42.json'), 'utf8')).toBe('{oups')
    expect(readShapes(dir)).toEqual([shape])
  })

  it('liste invalide refusée, fichier intact', () => {
    writeShapes(dir, [shape])
    expect(() => writeShapes(dir, { a: 1 })).toThrow()
    expect(readShapes(dir)).toEqual([shape])
  })
})
