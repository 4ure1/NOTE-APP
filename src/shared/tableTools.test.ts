import { describe, it, expect, beforeEach, vi } from 'vitest'
import { installTableTools } from './tableTools'
import { cleanPreviewDocument } from './previewClean'

// Une seule installation : les écouteurs sont posés sur la fenêtre, partagée entre les tests
const onChange = vi.fn()
const beforeChange = vi.fn()
const tools = installTableTools(document, { onChange, beforeChange, isEnabled: () => true })

beforeEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML =
    '<table>\n' +
    '  <tbody>\n' +
    '    <tr><th>A</th><th>B</th><th>C</th></tr>\n' +
    '    <tr><td>1</td><td>2</td><td>3</td></tr>\n' +
    '    <tr><td>4</td><td>5</td><td>6</td></tr>\n' +
    '  </tbody>\n' +
    '</table>'
  onChange.mockClear()
  beforeChange.mockClear()
})

const cells = (): Element[] => Array.from(document.querySelectorAll('td, th'))
const cell = (text: string): Element => cells().find((c) => c.textContent === text)!
const texts = (): string[][] =>
  Array.from(document.querySelectorAll('tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent || '')
  )

describe('installTableTools : modèle', () => {
  it('rectangle de cases entre deux cases', () => {
    expect(tools.cellsBetween(cell('2'), cell('6')).map((c) => c.textContent)).toEqual([
      '2',
      '3',
      '5',
      '6'
    ])
    expect(tools.cellsBetween(cell('C'), cell('1')).map((c) => c.textContent)).toEqual([
      'A',
      'B',
      'C',
      '1',
      '2',
      '3'
    ])
  })

  it('fond de case par classe, remplacé ou retiré proprement', () => {
    tools.setBackground([cell('1'), cell('2')], 'red')
    expect(cell('1').className).toBe('bg-red')
    tools.setBackground([cell('1')], 'teal')
    expect(cell('1').className).toBe('bg-teal')
    tools.setBackground([cell('1'), cell('2')], '')
    expect(cell('1').hasAttribute('class')).toBe(false)
    expect(cell('2').hasAttribute('class')).toBe(false)
  })

  it('insère une ligne (indentée) et une colonne', () => {
    tools.insertRow(cell('2'), 'below')
    expect(texts()).toEqual([
      ['A', 'B', 'C'],
      ['1', '2', '3'],
      ['', '', ''],
      ['4', '5', '6']
    ])
    expect(document.querySelector('tbody')!.innerHTML).toContain(
      '</tr>\n    <tr><td></td><td></td><td></td></tr>'
    )
    tools.insertColumn(cell('B'), 'left')
    expect(texts()[0]).toEqual(['A', '', 'B', 'C'])
    expect(document.querySelector('tr')!.children[1].nodeName).toBe('TH')
  })

  it('supprime une ligne, une colonne ; la dernière supprime le tableau', () => {
    tools.deleteRow(cell('5'))
    expect(texts()).toEqual([
      ['A', 'B', 'C'],
      ['1', '2', '3']
    ])
    tools.deleteColumn(cell('B'))
    expect(texts()).toEqual([
      ['A', 'C'],
      ['1', '3']
    ])
    tools.deleteRow(cell('1'))
    tools.deleteRow(cell('A'))
    expect(document.querySelector('table')).toBeNull()
  })

  it('couleur de carte : .node et .step', () => {
    document.body.innerHTML = '<div class="node red"></div><div class="step purple"></div>'
    const node = document.querySelector('.node')!
    const step = document.querySelector('.step')!
    tools.setCardColor(node, 'teal')
    expect(node.className).toBe('node teal')
    tools.setCardColor(node, '')
    expect(node.className).toBe('node')
    tools.setCardColor(step, 'green')
    expect(step.className).toBe('step green')
    tools.setCardColor(step, 'teal') // pas une couleur de .step : retirée
    expect(step.className).toBe('step')
  })
})

describe('installTableTools : sélection et menu', () => {
  it('Ctrl+clic ajoute des cases à la sélection, puis le clic droit colore toutes les cases', () => {
    cell('1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    cell('5').dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, ctrlKey: true })
    )
    cell('6').dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, ctrlKey: true })
    )
    expect(tools.selection().map((c) => c.textContent)).toEqual(['1', '5', '6'])

    cell('5').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    const menu = document.querySelector('.nf-ctx')!
    expect(menu.textContent).toContain('Fond des 3 cases')
    const green = Array.from(menu.querySelectorAll('.nf-ctx-swatch')).find(
      (s) => (s as HTMLElement).title === 'green'
    )!
    green.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(['1', '5', '6'].map((t) => cell(t).className)).toEqual([
      'bg-green',
      'bg-green',
      'bg-green'
    ])
    expect(cell('2').hasAttribute('class')).toBe(false)
    expect(beforeChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.nf-ctx')).toBeNull()
  })

  it('clic droit sur une carte : couleur de la carte', () => {
    document.body.insertAdjacentHTML('beforeend', '<div class="node"><p>x</p></div>')
    document
      .querySelector('.node p')!
      .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    const menu = document.querySelector('.nf-ctx')!
    expect(menu.textContent).toContain('Couleur de la carte')
    const red = Array.from(menu.querySelectorAll('.nf-ctx-swatch')).find(
      (s) => (s as HTMLElement).title === 'red'
    )!
    red.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(document.querySelector('.node')!.className).toBe('node red')
  })

  it('menu, repères de sélection : jamais enregistrés', () => {
    cell('1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    cell('2').dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, ctrlKey: true })
    )
    cell('2').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    const html = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(html).not.toContain('nf-')
  })

  it('reste autonome une fois sérialisé', () => {
    const rebuilt = new Function(
      `return (${installTableTools.toString()})`
    )() as typeof installTableTools
    const t = rebuilt(document, { onChange, isEnabled: () => false })
    expect(t.cellsBetween(cell('1'), cell('5'))).toHaveLength(4)
  })
})

describe('installTableTools : Tab', () => {
  it('passe à la case suivante, y compris à la ligne d’après', () => {
    expect(tools.cellAfterTab(cell('1'), false)).toBe(cell('2'))
    expect(tools.cellAfterTab(cell('3'), false)).toBe(cell('4'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('Maj+Tab revient à la case précédente, sans sortir du tableau', () => {
    expect(tools.cellAfterTab(cell('4'), true)).toBe(cell('3'))
    expect(tools.cellAfterTab(cell('A'), true)).toBeNull()
  })

  it('ajoute une ligne après la dernière case et va à sa première case', () => {
    const next = tools.cellAfterTab(cell('6'), false)
    const rows = document.querySelectorAll('tr')
    expect(rows).toHaveLength(4)
    expect(next).toBe(rows[3].children[0])
    expect(rows[3].children).toHaveLength(3)
    expect(beforeChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

describe('installTableTools : diviser et fusionner', () => {
  const html = (): string =>
    Array.from(document.querySelectorAll('tr'))
      .map((tr) =>
        Array.from(tr.children)
          .map((c) => {
            const cs = c.getAttribute('colspan')
            const rs = c.getAttribute('rowspan')
            return (c.textContent || '_') + (cs ? '/c' + cs : '') + (rs ? '/r' + rs : '')
          })
          .join(' ')
      )
      .join(' | ')

  function oneColumn(): void {
    document.body.innerHTML =
      '<table><tbody><tr><th>T</th></tr><tr><td>a</td></tr><tr><td>b</td></tr></tbody></table>'
  }

  it('tableau d’une colonne : diviser la colonne en deux, puis encore', () => {
    oneColumn()
    tools.splitColumn(cell('a'))
    expect(html()).toBe('T _ | a _ | b _')
    expect(document.querySelector('tr')!.children[1].nodeName).toBe('TH')
    tools.splitColumn(cell('a'))
    expect(html()).toBe('T _ _ | a _ _ | b _ _')
  })

  it('diviser une seule case : les autres lignes s’élargissent', () => {
    oneColumn()
    const n = tools.splitCell(cell('a'))!
    expect(n.nodeName).toBe('TD')
    expect(html()).toBe('T/c2 | a _ | b/c2')
  })

  it('diviser une case élargie lui rend une colonne', () => {
    oneColumn()
    tools.splitCell(cell('a'))
    tools.splitCell(cell('b'))
    expect(html()).toBe('T/c2 | a _ | b _')
  })

  it('insérer une colonne à côté d’une case fusionnée', () => {
    oneColumn()
    tools.splitCell(cell('a'))
    // Après « a » : la case fusionnée T couvre la nouvelle colonne
    tools.insertColumn(cell('a'), 'right')
    expect(html()).toBe('T/c3 | a _ _ | b/c3')
    // Tout à droite : une nouvelle case dans chaque ligne
    tools.insertColumn(cell('T'), 'right')
    expect(html()).toBe('T/c3 _ | a _ _ _ | b/c3 _')
  })

  it('supprimer une colonne réduit les cases fusionnées', () => {
    oneColumn()
    tools.splitCell(cell('a'))
    tools.deleteColumn(cell('a'))
    expect(html()).toBe('T | _ | b')
  })

  it('fusionner des cases d’une ligne, puis les rediviser', () => {
    expect(tools.canMerge([cell('1'), cell('2')])).toBe(true)
    const merged = tools.mergeCells([cell('2'), cell('1')])!
    expect(html()).toBe('A B C | 12/c2 3 | 4 5 6')
    expect(merged.innerHTML).toBe('1<br>2')
    tools.splitCell(merged)
    expect(html()).toBe('A B C | 12 _ 3 | 4 5 6')
  })

  it('fusionner un rectangle sur deux lignes', () => {
    tools.mergeCells(tools.cellsBetween(cell('1'), cell('5')))
    expect(html()).toBe('A B C | 1245/c2/r2 3 | 6')
  })

  it('refuse de fusionner ce qui n’est pas un rectangle', () => {
    expect(tools.canMerge([cell('1'), cell('5')])).toBe(false)
    expect(tools.canMerge([cell('1')])).toBe(false)
    expect(tools.mergeCells([cell('1'), cell('5')])).toBeNull()
  })

  it('rectangle de sélection autour d’une case fusionnée', () => {
    tools.mergeCells([cell('1'), cell('2')])
    expect(tools.cellsBetween(cell('B'), cell('5')).map((c) => c.textContent)).toEqual([
      'B',
      '12',
      '5'
    ])
  })
})

describe('installTableTools : listes', () => {
  const setList = (html: string): Element => {
    document.body.innerHTML = html
    return document.querySelector('ul, ol')!
  }

  it('forme des puces : classe du thème, rien pour la forme par défaut', () => {
    const ul = setList('<ul><li>a</li><li>b</li></ul>')
    const same = tools.setListStyle(ul, 'square')
    expect(same).toBe(ul)
    expect(ul.className).toBe('ls-square')
    tools.setListStyle(ul, 'disc')
    expect(ul.hasAttribute('class')).toBe(false)
  })

  it('une forme numérotée change <ul> en <ol> en gardant attributs et éléments', () => {
    const ul = setList('<ul id="x" class="mk-red"><li>a</li><li><b>b</b></li></ul>')
    const ol = tools.setListStyle(ul, 'upper-alpha')
    expect(ol.nodeName).toBe('OL')
    expect(ol.id).toBe('x')
    expect(ol.className).toBe('mk-red ls-upper-alpha')
    expect(ol.innerHTML).toBe('<li>a</li><li><b>b</b></li>')
    expect(document.querySelector('ul')).toBeNull()
    const back = tools.setListStyle(ol, 'circle')
    expect(back.nodeName).toBe('UL')
    expect(back.className).toBe('mk-red ls-circle')
  })

  it('couleur des puces : une seule classe .mk-*, retirée avec ""', () => {
    const ul = setList('<ul><li>a</li></ul>')
    tools.setListMarkerColor(ul, 'blue')
    tools.setListMarkerColor(ul, 'green')
    expect(ul.className).toBe('mk-green')
    tools.setListMarkerColor(ul, 'inconnue')
    expect(ul.hasAttribute('class')).toBe(false)
  })

  it('clic droit dans une liste : menu de forme, choix appliqué et annulable', () => {
    setList('<ul><li>un</li><li>deux</li></ul>')
    document
      .querySelector('li')!
      .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    const menu = document.querySelector('.nf-ctx')!
    expect(menu.textContent).toContain('Forme de la liste')
    const items = Array.from(menu.querySelectorAll('.nf-ctx-item'))
    const current = items.find((i) => i.classList.contains('nf-on'))!
    expect(current.textContent).toContain('Puce pleine')
    items
      .find((i) => (i.textContent || '').includes('Chiffres romains'))!
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(beforeChange).toHaveBeenCalled()
    expect(onChange).toHaveBeenCalled()
    expect(document.querySelector('ol.ls-lower-roman')).not.toBeNull()
    expect(document.querySelector('.nf-ctx')).toBeNull()
  })

  it('dans une case de tableau, le menu des cases reste seul', () => {
    document.body.innerHTML = '<table><tr><td><ul><li>x</li></ul></td></tr></table>'
    document
      .querySelector('li')!
      .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    const menu = document.querySelector('.nf-ctx')!
    expect(menu.textContent).not.toContain('Forme de la liste')
    menu.remove()
  })
})

describe('installTableTools : boutons + / − du bord', () => {
  // happy-dom ne calcule pas la mise en page : le tableau reçoit une taille
  const sizeTable = (): void => {
    const table = document.querySelector('table')!
    table.getBoundingClientRect = (): DOMRect =>
      ({ left: 0, top: 0, right: 300, bottom: 90, width: 300, height: 90, x: 0, y: 0 }) as DOMRect
  }
  const move = (target: EventTarget, x: number, y: number): void => {
    target.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, buttons: 0 })
    )
  }
  const edgeButtons = (): HTMLButtonElement[] =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('.nf-tt-edge-btn'))

  it('restent affichés entre le tableau et eux, disparaissent plus loin', () => {
    sizeTable()
    move(cell('3'), 290, 40)
    expect(edgeButtons()).toHaveLength(4)
    // Dans l'espace de 4 px avant les boutons : rien ne disparaît
    move(document.body, 302, 40)
    expect(edgeButtons()).toHaveLength(4)
    move(document.body, 600, 400)
    expect(edgeButtons()).toHaveLength(0)
  })

  it('+ ajoute une colonne et − retire la dernière ligne, annulables et enregistrés', () => {
    sizeTable()
    move(cell('3'), 290, 40)
    const addCol = edgeButtons().find((b) => b.title === 'Ajouter une colonne à droite')!
    addCol.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    expect(texts()[0]).toHaveLength(4)
    expect(beforeChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)

    const delRow = edgeButtons().find((b) => b.title === 'Supprimer la dernière ligne')!
    delRow.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    expect(texts()).toHaveLength(2)
    expect(beforeChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenCalledTimes(2)
  })
})
