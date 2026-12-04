import { Window } from 'happy-dom'
import { describe, expect, it, vi } from 'vitest'
import { createMathAst } from './mathAst'
import { MATH_CATALOG, searchMathItems } from './mathCatalog'
import { createMathEditor } from './mathEditor'

function setup(html = '<p>Soit </p>'): {
  doc: Document
  p: HTMLParagraphElement
  editor: ReturnType<typeof createMathEditor>
  beforeChange: ReturnType<typeof vi.fn>
  onChange: ReturnType<typeof vi.fn>
  rendered: Array<{ tex: string; display: boolean }>
} {
  const win = new Window()
  const doc = win.document as unknown as Document
  doc.body.innerHTML = html
  const p = doc.querySelector('p')!
  const sel = doc.getSelection()!
  const range = doc.createRange()
  range.selectNodeContents(p)
  range.collapse(false)
  sel.removeAllRanges()
  sel.addRange(range)

  const beforeChange = vi.fn()
  const onChange = vi.fn()
  const rendered: Array<{ tex: string; display: boolean }> = []
  const editor = createMathEditor(doc, {
    ast: createMathAst(),
    catalog: MATH_CATALOG,
    search: searchMathItems,
    isEnabled: () => true,
    beforeChange,
    onChange,
    renderMath: (tex, display, container) => {
      rendered.push({ tex, display })
      container.setAttribute('data-nf-tex', display ? `$$${tex}$$` : `$${tex}$`)
    }
  })
  return { doc, p, editor, beforeChange, onChange, rendered }
}

describe('mathEditor', () => {
  it('ouvre une fraction en commençant en haut, passe en bas avec Tab/Entrée/↓ et revient en haut avec ↑', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((i) => i.id === 'frac')!
    editor.openItem(frac)

    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    expect(ed).not.toBeNull()
    const slots = Array.from(ed.querySelectorAll('.nf-m-slot:not(.nf-m-trail)')) as HTMLElement[]
    expect(slots.length).toBe(2)

    // Curseur initial en haut (numérateur)
    expect(doc.activeElement).toBe(slots[0])
    slots[0].textContent = 'a + 1'
    slots[0].dispatchEvent(new Event('input', { bubbles: true }))

    // Tab ou Entrée envoie en bas (dénominateur)
    slots[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(doc.activeElement).toBe(slots[1])
    slots[1].textContent = 'n'
    slots[1].dispatchEvent(new Event('input', { bubbles: true }))

    // Flèche haut ou Maj+Tab revient modifier le haut
    slots[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    expect(doc.activeElement).toBe(slots[0])
    expect(ed.getAttribute('data-nf-tex')).toBe('$\\frac{a + 1}{n}$')
  })

  it('valide sur Échap et appelle renderMath avec le TeX généré', () => {
    const { doc, editor, rendered, onChange } = setup()
    const sum = MATH_CATALOG.find((i) => i.id === 'sum')!
    editor.openItem(sum)

    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(doc.querySelector('.nf-m-ed')).toBeNull()
    expect(rendered.length).toBe(1)
    expect(rendered[0].tex).toContain('\\sum')
    expect(onChange).toHaveBeenCalled()
  })

  it('réouvre une formule rendue au clic pour modifier ses cases', () => {
    const { doc, p, editor } = setup()
    const box = doc.createElement('mjx-container')
    box.setAttribute('data-nf-tex', '$\\frac{x}{2}$')
    p.appendChild(box)

    editor.openFromContainer(box)
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    expect(ed).not.toBeNull()
    const slots = Array.from(ed.querySelectorAll('.nf-m-slot:not(.nf-m-trail)')) as HTMLElement[]
    expect(slots[0].textContent).toBe('x')
    expect(slots[1].textContent).toBe('2')
  })

  it('enveloppe une sélection en puissance ou barre via wrapSelection', () => {
    const { doc, editor } = setup()
    editor.wrapSelection('sup', 'x')
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    const slots = Array.from(ed.querySelectorAll('.nf-m-slot:not(.nf-m-trail)')) as HTMLElement[]
    expect(slots[0].textContent).toBe('x')
    // Le curseur démarre directement dans la case exposant
    expect(doc.activeElement).toBe(slots[1])
  })

  it('ouvre la palette mathématique et filtre par "indice"', () => {
    const { doc, editor } = setup()
    editor.openPalette({ left: 40, top: 40 })
    const menu = doc.querySelector('.nf-math-menu') as HTMLElement
    expect(menu).not.toBeNull()
    const input = menu.querySelector('input') as HTMLInputElement
    input.value = 'indice'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    const first = menu.querySelector('.nf-mm-item') as HTMLElement
    expect(first.getAttribute('data-math-id')).toBe('sub')
  })

  it('Ctrl+Z annule étape par étape dans la formule et ne supprime l’élément que s’il est vide', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    editor.openItem(frac)

    const num = doc.querySelector('.nf-m-num') as HTMLElement
    num.textContent = 'a'
    num.dispatchEvent(new Event('input', { bubbles: true }))
    num.textContent = 'ab'
    num.dispatchEvent(new Event('input', { bubbles: true }))

    // 1er Ctrl+Z : revient de "ab" à "a" sans supprimer la fraction
    const ctrlZ = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })
    num.dispatchEvent(ctrlZ)
    expect(doc.querySelector('.nf-m-ed')).not.toBeNull()
    expect((doc.querySelector('.nf-m-num') as HTMLElement).textContent).toBe('a')

    // 2e Ctrl+Z : revient à vide ("") sans encore supprimer
    doc.querySelector('.nf-m-num')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })
    )
    expect(doc.querySelector('.nf-m-ed')).not.toBeNull()
    expect((doc.querySelector('.nf-m-num') as HTMLElement).textContent).toBe('')

    // 3e Ctrl+Z alors que l'élément est vide : supprime l'élément
    doc.querySelector('.nf-m-num')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })
    )
    expect(doc.querySelector('.nf-m-ed')).toBeNull()
  })

  it('permet de mettre une barre sur une barre (\\overline{\\bar{x}})', () => {
    const { doc, editor } = setup()
    editor.wrapSelection('bar', '$\\bar{x}$')
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    expect(ed.getAttribute('data-nf-tex')).toBe('$\\overline{\\bar{x}}$')
  })

  it('ajoute une case de suite (.nf-m-trail) pour écrire après une somme ou un indice', () => {
    const { doc, editor } = setup()
    const sum = MATH_CATALOG.find((m) => m.id === 'sum')!
    editor.openItem(sum)
    const trail = doc.querySelector('.nf-m-trail') as HTMLElement
    expect(trail).not.toBeNull()
    trail.textContent = '* x_j'
    trail.dispatchEvent(new Event('input', { bubbles: true }))
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    expect(ed.getAttribute('data-nf-tex')).toContain('* x_j')
  })

  it('Tab sort d’une somme imbriquée vers le numérateur de la fraction sans forcer xi, puis passe au dénominateur', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    const sum = MATH_CATALOG.find((m) => m.id === 'sum')!
    editor.openItem(frac)
    // Curseur dans le numérateur -> on y insère une somme (pas de xi forcé !)
    editor.openItem(sum)
    expect(doc.querySelector('.nf-m-body')).toBeNull()
    const tab = (): boolean =>
      doc.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      )
    // Haut -> Bas (i=1) -> Numérateur (toujours sur la barre !) -> Dénominateur
    expect(doc.activeElement).toBe(doc.querySelector('.nf-m-up'))
    tab()
    expect(doc.activeElement).toBe(doc.querySelector('.nf-m-low'))
    tab()
    const num = doc.querySelector('.nf-m-num') as HTMLElement
    expect(doc.activeElement).toBe(num)
    tab()
    const den = doc.querySelector('.nf-m-den') as HTMLElement
    expect(doc.activeElement).toBe(den)
  })

  it('insérer une fraction dans un indice ou une case non vide garde le contenu existant au lieu d’avaler le parent', () => {
    const { doc, editor } = setup()
    const sub = MATH_CATALOG.find((m) => m.id === 'sub')!
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    editor.openItem(sub)
    const subSlot = doc.querySelector('.nf-m-sub') as HTMLElement
    subSlot.focus()
    subSlot.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    subSlot.textContent = '1+'
    const r = doc.createRange()
    r.setStart(subSlot.firstChild!, 2)
    r.collapse(true)
    const sel = doc.getSelection()!
    sel.removeAllRanges()
    sel.addRange(r)
    editor.openItem(frac)
    expect(subSlot.querySelector('.nf-m-frac')).not.toBeNull()
    expect(subSlot.textContent).toContain('1+')
  })

  it('remplace directement un symbole simple (≥ par ≤) et ne s’ouvre pas sur un glisser (drag)', () => {
    const { doc, editor } = setup()
    const box = doc.createElement('mjx-container')
    box.setAttribute('data-nf-tex', '$\\geq$')
    doc.querySelector('p')!.appendChild(box)

    // Glisser > 4px : ne doit pas ouvrir l'éditeur
    box.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 10, clientY: 10, bubbles: true }))
    box.dispatchEvent(new MouseEvent('click', { button: 0, clientX: 40, clientY: 10, bubbles: true }))
    expect(doc.querySelector('.nf-m-ed')).toBeNull()

    // Clic normal : ouvre l'éditeur sur ≥ puis remplace par ≤ via le catalogue
    box.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 10, clientY: 10, bubbles: true }))
    box.dispatchEvent(new MouseEvent('click', { button: 0, clientX: 10, clientY: 10, bubbles: true }))
    expect(doc.querySelector('.nf-m-ed')).not.toBeNull()
    const leq = MATH_CATALOG.find((m) => m.id === 'leq')!
    editor.openItem(leq)
    const updated = doc.querySelector('mjx-container[data-nf-tex]') as HTMLElement
    expect(updated.getAttribute('data-nf-tex')).toBe('$\\leq$')
  })

  it('permet d’écrire après i/4 dans un numérateur et navigue linéairement sans boucle avec les flèches', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    editor.openItem(frac)
    const outerNum = doc.querySelector('.nf-m-num') as HTMLElement
    const outerDen = doc.querySelector('.nf-m-den') as HTMLElement
    outerNum.textContent = 'n * '
    const r = doc.createRange()
    r.setStart(outerNum.firstChild!, 4)
    r.collapse(true)
    const sel = doc.getSelection()!
    sel.removeAllRanges()
    sel.addRange(r)
    editor.openItem(frac)

    const innerDen = outerNum.querySelector('.nf-m-den') as HTMLElement
    innerDen.focus()
    innerDen.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    innerDen.textContent = '4'
    const dr = doc.createRange()
    dr.setStart(innerDen.firstChild!, 1)
    dr.collapse(true)
    sel.removeAllRanges()
    sel.addRange(dr)

    // Flèche droite depuis "4" sort juste après i/4 dans outerNum (pas vers "bas" tout de suite !)
    innerDen.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(doc.activeElement).toBe(outerNum)

    // Flèche droite encore à la fin de outerNum va à outerDen ("bas") sans ré-entrer dans i/4
    outerNum.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(doc.activeElement).toBe(outerDen)

    // Flèche gauche depuis le début de outerDen revient dans outerNum (après i/4)
    const br = doc.createRange()
    br.setStart(outerDen, 0)
    br.collapse(true)
    sel.removeAllRanges()
    sel.addRange(br)
    outerDen.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    expect(doc.activeElement).toBe(outerNum)
  })

  it('ferme automatiquement [, (, { en délimiteurs extensibles SVG et sort sur ], ), }', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    editor.openItem(frac)
    const num = doc.querySelector('.nf-m-num') as HTMLElement

    num.dispatchEvent(new KeyboardEvent('keydown', { key: '[', bubbles: true, cancelable: true }))
    const delim = num.querySelector('.nf-m-node[data-kind="delim"]') as HTMLElement
    expect(delim).not.toBeNull()
    expect(delim.getAttribute('data-left')).toBe('[')
    expect(delim.getAttribute('data-right')).toBe(']')
    expect(delim.querySelectorAll('.nf-m-delim-ch > svg').length).toBe(2)

    const body = delim.querySelector('.nf-m-body') as HTMLElement
    expect(doc.activeElement).toBe(body)
    body.textContent = 'x'
    body.dispatchEvent(new Event('input', { bubbles: true }))
    const r = doc.createRange()
    r.setStart(body.firstChild!, 1)
    r.collapse(true)
    const sel = doc.getSelection()!
    sel.removeAllRanges()
    sel.addRange(r)

    // Taper ']' sort du délimiteur au lieu d'ajouter un second ']'
    body.dispatchEvent(new KeyboardEvent('keydown', { key: ']', bubbles: true, cancelable: true }))
    expect(doc.activeElement).toBe(num)
    expect((doc.querySelector('.nf-m-ed') as HTMLElement).getAttribute('data-nf-tex')).toContain('\\left[x\\right]')
  })

  it('copie et colle des éléments mathématiques dans l’éditeur visuel', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    editor.openItem(frac)
    const num = doc.querySelector('.nf-m-num') as HTMLElement
    const ok = editor.pasteContent(
      '<mjx-container data-nf-tex="$\\frac{i}{4}$">$\\frac{i}{4}$</mjx-container>',
      '$\\frac{i}{4}$'
    )
    expect(ok).toBe(true)
    expect(num.querySelector('.nf-m-frac')).not.toBeNull()
    expect((doc.querySelector('.nf-m-ed') as HTMLElement).getAttribute('data-nf-tex')).toBe(
      '$\\frac{\\frac{i}{4}}{}$'
    )

    // Sélectionner tout l'éditeur et copier
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    const r = doc.createRange()
    r.selectNodeContents(ed)
    const sel = doc.getSelection()!
    sel.removeAllRanges()
    sel.addRange(r)
    const data: Record<string, string> = {}
    const copyEvt = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      clipboardData: {
        setData: (type: string, val: string) => {
          data[type] = val
        }
      }
    } as unknown as ClipboardEvent
    expect(editor.copySelection(copyEvt, false)).toBe(true)
    expect(data['text/plain']).toContain('\\frac{i}{4}')
    expect(data['text/html']).toContain('data-nf-tex=')
  })

  it('insère le signe de multiplication × dans une case mathématique et hors éditeur', () => {
    const { doc, editor } = setup()
    const frac = MATH_CATALOG.find((m) => m.id === 'frac')!
    editor.openItem(frac)
    editor.insertSymbol('\\times', '×')
    expect((doc.querySelector('.nf-m-ed') as HTMLElement).getAttribute('data-nf-tex')).toBe(
      '$\\frac{\\times}{}$'
    )
    editor.commit()
    editor.insertSymbol('\\times', '×')
    const boxes = doc.querySelectorAll('mjx-container[data-nf-tex]')
    expect(boxes[boxes.length - 1].getAttribute('data-nf-tex')).toBe('$\\times$')
  })

  const ctrlZ = (): KeyboardEvent =>
    new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })

  it('formule avec \\sin ou \\mid : s’ouvre en cases, pas en TeX brut', () => {
    const { doc, p, editor } = setup()
    const box = doc.createElement('mjx-container')
    box.setAttribute('data-nf-tex', '$\\frac{\\sin x}{x} \\mid y$')
    p.appendChild(box)
    editor.openFromContainer(box)
    expect(doc.querySelector('.nf-m-raw')).toBeNull()
    expect(doc.querySelector('.nf-m-frac')).not.toBeNull()
    expect((doc.querySelector('.nf-m-ed') as HTMLElement).getAttribute('data-nf-tex')).toBe(
      '$\\frac{\\sin x}{x} \\mid y$'
    )
  })

  it('Ctrl+Z vers une version illisible en cases : TeX brut au lieu de vider la formule', () => {
    const { doc, editor, rendered } = setup()
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'frac')!)
    const num = doc.querySelector('.nf-m-num') as HTMLElement
    // Accolade non fermée tapée dans une case : la version enregistrée ne se relit pas en cases
    num.textContent = '{a'
    num.dispatchEvent(new Event('input', { bubbles: true }))
    num.textContent = '{ab'
    num.dispatchEvent(new Event('input', { bubbles: true }))
    num.dispatchEvent(ctrlZ())
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    expect(ed).not.toBeNull()
    expect(ed.querySelector('.nf-m-raw')?.textContent).toBe('\\frac{{a}{}')
    editor.commit()
    expect(rendered[rendered.length - 1].tex).toBe('\\frac{{a}{}')
  })

  it('palette dans une formule en TeX brut : insère le TeX de l’élément, sans cases visuelles', () => {
    const { doc, p, editor } = setup()
    const box = doc.createElement('mjx-container')
    box.setAttribute('data-nf-tex', '$\\begin{align}x\\end{align}$')
    p.appendChild(box)
    editor.openFromContainer(box)
    const raw = doc.querySelector('.nf-m-raw') as HTMLElement
    expect(raw).not.toBeNull()
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'frac')!)
    expect(raw.querySelector('.nf-m-node')).toBeNull()
    expect(raw.textContent).toContain('\\frac')
  })

  it('élément illisible en cases choisi dans une formule ouverte : un symbole dans la case, pas de formule imbriquée', () => {
    const { doc, editor } = setup()
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'frac')!)
    const fake = {
      ...MATH_CATALOG.find((m) => m.id === 'frac')!,
      id: 'essai-brut',
      structured: true,
      tex: '\\begin{align}x\\end{align}',
      preview: 'align'
    }
    editor.openItem(fake)
    const ed = doc.querySelector('.nf-m-ed') as HTMLElement
    expect(ed.querySelector('mjx-container')).toBeNull()
    expect(ed.getAttribute('data-nf-tex')).toBe('$\\frac{\\begin{align}x\\end{align}}{}$')
  })

  it('nœuds non modifiables, seules leurs cases le sont (pas de texte perdu entre deux cases)', () => {
    const { doc, editor } = setup()
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'frac')!)
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'sup')!)
    const frac = doc.querySelector('.nf-m-frac') as HTMLElement
    const script = doc.querySelector('.nf-m-script') as HTMLElement
    expect(frac.getAttribute('contenteditable')).toBe('false')
    expect(script.getAttribute('contenteditable')).toBe('false')
    expect((script.querySelector('.nf-m-sup') as HTMLElement).getAttribute('contenteditable')).toBe(
      'true'
    )
  })

  it('clic sur un nœud hors de ses cases : curseur à côté de lui dans la case parente', () => {
    const { doc, editor } = setup()
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'frac')!)
    editor.openItem(MATH_CATALOG.find((m) => m.id === 'sup')!)
    const num = doc.querySelector('.nf-m-num') as HTMLElement
    const script = num.querySelector('.nf-m-script') as HTMLElement
    script.getBoundingClientRect = () =>
      ({ left: 100, right: 140, top: 0, bottom: 20, width: 40, height: 20 }) as DOMRect
    const scripts = script.querySelector('.nf-m-scripts') as HTMLElement
    scripts.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, clientX: 139, clientY: 5 })
    )
    const sel = doc.getSelection()!
    const r = sel.getRangeAt(0)
    expect(num.contains(r.startContainer)).toBe(true)
    expect(script.contains(r.startContainer)).toBe(false)
    // Le texte tapé là va dans le numérateur, après l'exposant
    expect(r.startContainer.previousSibling).toBe(script)
  })

  it('palette fermée par Échap : le × suivant ne part pas à l’ancienne position', () => {
    const { doc, p, editor } = setup('<p>Soit </p><p id="b">Ici</p>')
    editor.openPalette({ left: 10, top: 10 })
    const input = doc.querySelector('.nf-math-menu input') as HTMLInputElement
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(doc.querySelector('.nf-math-menu')).toBeNull()
    // Le curseur est maintenant dans le second paragraphe
    const b = doc.getElementById('b')!
    const r = doc.createRange()
    r.selectNodeContents(b)
    r.collapse(false)
    doc.getSelection()!.removeAllRanges()
    doc.getSelection()!.addRange(r)
    editor.insertSymbol('\\times', '×')
    expect(b.querySelector('mjx-container')).not.toBeNull()
    expect(p.querySelector('mjx-container')).toBeNull()
  })
})
