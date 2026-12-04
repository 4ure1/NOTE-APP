import { describe, expect, it } from 'vitest'
import {
  addColumn,
  addRow,
  columnNames,
  gridFromText,
  gridToText,
  pasteIntoGrid,
  removeColumn,
  removeRow,
  setCell
} from './chartGrid'
import { parseMultiSeriesInput, parseRawChartInput } from './statsChart'

describe('tableau de données des graphiques', () => {
  it('lit le texte enregistré et le réécrit à l’identique', () => {
    for (const raw of [
      'A; 12\nB; 19\nC; 7',
      'Mois; Ventes; Coûts\nJan; 10; 4\nFév; 15; 6',
      '1; 2\n2; 4'
    ]) {
      expect(gridToText(gridFromText(raw))).toBe(raw)
    }
  })

  it('reconnaît une ligne d’en-tête', () => {
    expect(gridFromText('Mois; Ventes\nJan; 10').hasHeader).toBe(true)
    expect(gridFromText('Jan; 10\nFév; 12').hasHeader).toBe(false)
  })

  it('une ligne de nombres devient une colonne, relue de la même façon par les graphiques', () => {
    const g = gridFromText('12, 15, 18, 22')
    expect(g.rows).toEqual([['12'], ['15'], ['18'], ['22']])
    expect(parseRawChartInput(gridToText(g)).values).toEqual([12, 15, 18, 22])
  })

  it('garde les décimales à la française (3,5)', () => {
    const g = gridFromText('A; 3,5\nB; 4')
    expect(g.rows[0]).toEqual(['A', '3,5'])
    expect(parseRawChartInput(gridToText(g)).values).toEqual([3.5, 4])
  })

  it('texte libre : virgule suivie d’une espace, tabulations, paires séparées par une espace', () => {
    expect(gridFromText('Lundi, 12').rows).toEqual([['Lundi', '12']])
    expect(gridFromText('a\t1\nb\t2').rows).toEqual([
      ['a', '1'],
      ['b', '2']
    ])
    expect(gridFromText('1 2\n3 4').rows).toEqual([
      ['1', '2'],
      ['3', '4']
    ])
  })

  it('plusieurs séries : relues par parseMultiSeriesInput', () => {
    let g = gridFromText('Mois; A; B\nJan; 1; 2')
    g = addRow(g)
    g = setCell(g, 2, 0, 'Fév')
    g = setCell(g, 2, 1, '3')
    g = setCell(g, 2, 2, '4')
    const multi = parseMultiSeriesInput(gridToText(g))
    expect(multi?.seriesNames).toEqual(['A', 'B'])
    expect(multi?.categories).toEqual(['Jan', 'Fév'])
  })

  it('lignes et cases vides ignorées, caractères séparateurs retirés des cases', () => {
    let g = gridFromText('A; 1')
    g = addRow(g)
    g = setCell(g, 0, 0, 'A;B')
    expect(gridToText(g)).toBe('A B; 1')
  })

  it('ajoute et retire lignes et colonnes sans jamais tout supprimer', () => {
    let g = gridFromText('A; 1')
    g = addColumn(g)
    expect(g.rows[0].length).toBe(3)
    g = removeColumn(g, 2)
    g = removeColumn(g, 1)
    expect(removeColumn(g, 0).rows[0].length).toBe(1)
    expect(removeRow(g, 0).rows).toEqual([['']])
  })

  it('colle un bloc copié d’Excel et agrandit le tableau', () => {
    const g = gridFromText('A; 1')
    const pasted = pasteIntoGrid(g, 0, 0, 'X\tY\tZ\n1\t2\t3\n4\t5\t6\n')
    expect(pasted?.rows).toEqual([
      ['X', 'Y', 'Z'],
      ['1', '2', '3'],
      ['4', '5', '6']
    ])
    // Un simple mot : collage normal dans la case
    expect(pasteIntoGrid(g, 0, 0, 'bonjour')).toBeNull()
  })

  it('noms de colonnes selon le type', () => {
    expect(columnNames(gridFromText('1; 2\n3; 4'), 'scatter')).toEqual(['X', 'Y'])
    expect(columnNames(gridFromText('A; 1'), 'bar')).toEqual(['Étiquette', 'Valeur'])
    expect(columnNames(gridFromText('Mois; Ventes\nJan; 1'), 'bar')).toEqual(['Mois', 'Ventes'])
    expect(columnNames(gridFromText('1\n2'), 'hist')).toEqual(['Valeurs'])
  })
})
