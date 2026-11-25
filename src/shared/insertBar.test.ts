import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NOTE_ICONS, noteIconSvg, searchNoteIcons } from './noteIcons'
import {
  CARD_ITEMS,
  CODE_ITEMS,
  LIST_ITEMS,
  TEXT_ITEMS,
  findInsertSnippet,
  groupAllSnippets,
  tableItem
} from './insertItems'
import { extractNoteBlocks, noteLinkHtml, rebaseHref } from './noteBlocks'
import { PHONE_MARKER, buildStandaloneHtml } from './standaloneHtml'
import { createPreviewInsert, type PreviewInsertOptions } from './previewInsert'
import { installBlockDrag } from './blockDrag'
import { installCanvasEditor } from './canvasEditor'
import { createCanvasGeometry } from './canvasGeometry'
import { createPreviewEditing } from './previewEditing'
import { cleanPreviewDocument } from './previewClean'
import { sanitizePastedHtml } from './pasteSanitize'
import defaults from '../main/defaultSnippets.json'

const snippets = defaults.snippets as Array<{
  prefix: string
  name: string
  description: string
  category: string
  scope: string
  body: string[]
}>

describe('icônes', () => {
  it('identifiants uniques, tracés sans rien d’actif', () => {
    expect(new Set(NOTE_ICONS.map((i) => i.id)).size).toBe(NOTE_ICONS.length)
    for (const icon of NOTE_ICONS) {
      const doc = new DOMParser().parseFromString(noteIconSvg(icon.id, '', ''), 'text/html')
      expect(doc.querySelector('svg.ico')!.children.length).toBeGreaterThan(0)
      expect(icon.body).not.toMatch(/script|style|href|on\w+=/i)
    }
  })

  it('recherche tolérante : accents, majuscules, mots proches', () => {
    expect(searchNoteIcons('rooter').map((i) => i.id)).toEqual(['routeur'])
    expect(searchNoteIcons('TELEPHONE').map((i) => i.id)).toContain('telephone')
    expect(searchNoteIcons('')).toHaveLength(NOTE_ICONS.length)
  })

  it('taille et couleur en classes ; couleur inconnue ignorée', () => {
    expect(noteIconSvg('serveur', 'l', 'b')).toContain('class="ico ico-l b"')
    expect(noteIconSvg('serveur', '', '"><x')).toContain('class="ico"')
    expect(noteIconSvg('inconnue', '', '')).toBe('')
  })
})

describe('éléments de la barre', () => {
  it('chaque élément « snippet » existe', () => {
    for (const item of [
      ...TEXT_ITEMS,
      ...LIST_ITEMS,
      ...CARD_ITEMS,
      ...CODE_ITEMS,
      tableItem(4, 2)
    ]) {
      if (item.kind === 'snippet') expect(findInsertSnippet(item.prefix, snippets)).not.toBeNull()
    }
  })

  it('le snippet de l’utilisateur gagne, celui de Markdown est ignoré', () => {
    const own = { prefix: 'step', scope: 'html', body: ['<p>à moi</p>'] }
    expect(findInsertSnippet('step', [own])).toBe(own)
    expect(
      findInsertSnippet('table-2-2', [{ ...own, prefix: 'table-2-2', scope: 'markdown' }])
    ).not.toBeNull()
  })

  it('tous les snippets HTML sont là, les tiens compris, une seule fois', () => {
    const mine = {
      prefix: 'perso',
      name: 'Mon bloc',
      scope: 'html',
      category: 'À moi',
      body: ['x']
    }
    const all = groupAllSnippets([...snippets, mine], '')
    const prefixes = all.flatMap((g) => g.items.map((i) => i.prefix))
    for (const s of snippets) {
      if (s.scope !== 'markdown') expect(prefixes).toContain(s.prefix)
    }
    expect(prefixes).toContain('perso')
    expect(prefixes).toContain('qcm-3')
    expect(new Set(prefixes).size).toBe(prefixes.length)
    expect(groupAllSnippets([mine], '/PERSO')[0].items).toHaveLength(1)
  })
})

describe('blocs d’une note existante', () => {
  const parse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html')

  it('blocs dans l’ordre, sans répéter ce qu’ils contiennent', () => {
    const blocks = extractNoteBlocks(
      parse(
        '<div class="container"><h1>T</h1><div class="step"><span class="label">Règle</span><ul><li>a</li></ul></div>' +
          '<table><tr><th>Salle</th></tr></table><pre>int x;</pre><a class="nf-credit"><ul><li>x</li></ul></a></div>'
      ),
      'a.html',
      'b.html'
    )
    expect(blocks.map((b) => b.kind + ':' + b.label)).toEqual([
      'Carte:Règle',
      'Tableau:Salle',
      'Code:int x;'
    ])
  })

  it('rien d’actif dans la copie', () => {
    const [block] = extractNoteBlocks(
      parse(
        '<div class="step" id="x" onclick="a()">t<script>b()</script><iframe src="y"></iframe>' +
          '<a href=" java\nscript:c()">l</a><img src="i.png" onerror="d()"></div>'
      ),
      'a.html',
      'a.html'
    )
    expect(block.html).not.toMatch(/script|iframe|onclick|onerror|id=/)
    expect(block.html).toContain('<img src="i.png">')
  })

  it('liens relatifs recalculés pour la note d’arrivée', () => {
    expect(rebaseHref('img/a b.png', 'Cours/x.html', 'y.html')).toBe('Cours/img/a%20b.png')
    expect(rebaseHref('../z.html#t', 'Cours/x.html', 'Droit/y.html')).toBe('../z.html#t')
    expect(rebaseHref('https://a.fr', 'Cours/x.html', 'y.html')).toBe('https://a.fr')
    expect(rebaseHref('#ici', 'Cours/x.html', 'y.html')).toBe('#ici')
  })

  it('lien vers une note', () => {
    expect(noteLinkHtml('Cours/L’été.html', 'Droit/y.html')).toContain('>L’été</a>')
    expect(noteLinkHtml('Cours/a.pdf', 'Droit/y.html')).toContain('href="../Cours/a.pdf"')
  })
})

describe('fichier autonome pour téléphone', () => {
  const css = '.a{}\n' + PHONE_MARKER + '\n@media (max-width: 1px){ .b{} }'

  it('note complète : thème au début, règles téléphone après le style de la note', () => {
    const html = buildStandaloneHtml(
      'T',
      '<!DOCTYPE html><html><head><title>N</title><style>.n{}</style></head><body><header>h</header></body></html>',
      css
    )
    expect(html.indexOf('.a{}')).toBeLessThan(html.indexOf('.n{}'))
    expect(html.lastIndexOf('.b{}')).toBeGreaterThan(html.indexOf('.n{}'))
    expect(html).toContain('name="viewport"')
    expect(html.match(/<head>/g)).toHaveLength(1)
    expect(html).toContain('<body><header>h</header></body>')
  })

  it('viewport déjà là : pas doublé', () => {
    const html = buildStandaloneHtml(
      'T',
      '<html><head><meta name="viewport" content="x"></head><body></body></html>',
      css
    )
    expect(html.match(/viewport/g)).toHaveLength(1)
  })

  it('fragment ou note sans <head> : page complète', () => {
    const html = buildStandaloneHtml('A & <b>', '<p>x</p>', css)
    expect(html).toContain('<title>A &amp; &lt;b&gt;</title>')
    expect(html).toContain('<div class="container">\n<p>x</p>')
    const noHead = buildStandaloneHtml('T', '<html><body><p>x</p></body></html>', css)
    expect(noHead.indexOf('<head>')).toBeLessThan(noHead.indexOf('<body>'))
  })

  it('réglages de l’app après le style de la note, avant les règles téléphone', () => {
    const html = buildStandaloneHtml(
      'T',
      '<html><head><style>.n{}</style></head><body></body></html>',
      css,
      'body{font-family:X}'
    )
    expect(html.indexOf('.n{}')).toBeLessThan(html.indexOf('font-family:X'))
    expect(html.indexOf('font-family:X')).toBeLessThan(html.lastIndexOf('.b{}'))
    expect(buildStandaloneHtml('T', '<p>x</p>', css, '.z{}')).toContain('.z{}')
  })

  it('un thème ne peut pas fermer la balise <style>', () => {
    expect(buildStandaloneHtml('T', '<p>x</p>', '.a{}</style><script>')).not.toContain(
      '</style><script>'
    )
  })
})

describe('insertion dans l’aperçu', () => {
  const onChange = vi.fn()
  const beforeChange = vi.fn()
  const editing = createPreviewEditing()
  const drop = installBlockDrag(document, { onChange: () => {}, isEnabled: () => true })
  const canvas = installCanvasEditor(document, {
    geometry: createCanvasGeometry(),
    onChange: () => {},
    isEnabled: () => true
  })
  const options: PreviewInsertOptions = {
    isEnabled: () => true,
    beforeChange,
    onChange,
    resolve: (prefix) => (prefix === 'bloc' ? { html: '<div class="step">x</div>' } : null),
    preview: (s) => fragment((s as { html: string }).html),
    insertSnippet: (s) => {
      editing.insertFragment(document, fragment((s as { html: string }).html))
    },
    insertFragment: (f) => {
      editing.insertFragment(document, f)
    },
    quietly: (run) => run(),
    drop,
    dropInCanvas: (c, at, content) => canvas.dropNode(c, at, content)
  }
  const insert = createPreviewInsert(document, options)
  const ICON = '<svg class="ico" viewBox="0 0 24 24"><path d="M4 4h16"></path></svg>'

  function fragment(html: string): DocumentFragment {
    const t = document.createElement('template')
    t.innerHTML = html
    return t.content
  }
  function caret(node: Node, offset: number): void {
    const r = document.createRange()
    r.setStart(node, offset)
    r.collapse(true)
    const sel = document.getSelection()!
    sel.removeAllRanges()
    sel.addRange(r)
  }
  const html = (): string =>
    document.querySelector('.container')!.innerHTML.replace(/ contenteditable="false"/g, '')

  beforeEach(() => {
    document.getSelection()!.removeAllRanges()
    document.body.innerHTML = ''
    onChange.mockClear()
    beforeChange.mockClear()
  })

  it('icône à l’endroit du curseur, en une seule étape d’annulation', () => {
    document.body.innerHTML = '<div class="container"><p>un deux</p></div>'
    caret(document.querySelector('p')!.firstChild!, 3)
    expect(insert.insert({ kind: 'html', html: ICON, icon: true })).toBe(true)
    expect(html()).toBe('<p>un ' + ICON + 'deux</p>')
    expect(beforeChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('sans curseur : à la fin de la note, avant la carte de l’app', () => {
    document.body.innerHTML =
      '<div class="container"><p>fin</p><a class="nf-credit" href="#">c</a></div>'
    insert.insert({ kind: 'snippet', prefix: 'bloc' })
    expect(html().replace(/\n/g, '')).toBe(
      '<p>fin</p><div class="step">x</div><a class="nf-credit" href="#">c</a>'
    )
  })

  it('curseur dans du code : le bloc va après', () => {
    document.body.innerHTML = '<div class="container"><pre>int x;</pre></div>'
    caret(document.querySelector('pre')!.firstChild!, 2)
    insert.insert({ kind: 'snippet', prefix: 'bloc' })
    expect(document.querySelector('pre')!.textContent).toBe('int x;')
    expect(document.querySelector('pre')!.nextElementSibling!.className).toBe('step')
  })

  it('snippet inconnu : rien, pas d’étape d’annulation', () => {
    document.body.innerHTML = '<div class="container"><p>a</p></div>'
    expect(insert.insert({ kind: 'snippet', prefix: 'absent' })).toBe(false)
    expect(beforeChange).not.toHaveBeenCalled()
    expect(html()).toBe('<p>a</p>')
  })

  it('icône lâchée dans un canvas : carte à relier, avec son nom', () => {
    document.body.innerHTML =
      '<div class="container"><div class="canvas" style="height: 200px;"></div></div>'
    const c = document.querySelector('.canvas')!
    canvas.dropNode(c, { clientX: 100, clientY: 60 }, { title: 'Serveur', html: ICON })
    const node = document.querySelector('.canvas > .node.icon')!
    expect(node.getAttribute('data-node')).toBe('1')
    expect(node.querySelector('p svg.ico')).not.toBeNull()
    expect(node.querySelector('.node-title')!.textContent).toBe('Serveur')
  })

  it('après une icône : une place pour le curseur, jamais enregistrée ; Retour arrière l’efface', () => {
    document.body.innerHTML = '<div class="container"><p>Mot ' + ICON + '</p></div>'
    const again = createPreviewInsert(document, options)
    const p = document.querySelector('p')!
    expect(p.lastChild!.nodeValue).toBe(String.fromCharCode(8203))
    const out = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(out).toContain('<p>Mot ' + ICON + '</p>')
    caret(p.lastChild!, 1)
    expect(again.deleteIcon()).toBe(true)
    expect(p.textContent).toBe('Mot ')
    expect(again.deleteIcon()).toBe(false)
  })

  describe('icône dans un élément', () => {
    const icons = (el: Element): number => el.querySelectorAll('svg.ico').length

    it('forme : au-dessus du texte, à la place d’une ligne vide, à côté d’une autre icône', () => {
      document.body.innerHTML =
        '<div class="canvas"><div class="node shape sh-rect"><svg class="shape-bg"></svg><p>Salle</p></div>' +
        '<div class="node shape sh-rect"><svg class="shape-bg"></svg><p><br></p></div></div>'
      const [full, empty] = Array.from(document.querySelectorAll('.node'))
      insert.putIcon(full, ICON)
      insert.putIcon(full, ICON)
      expect(Array.from(full.querySelectorAll('p')).map(icons)).toEqual([2, 0])
      expect(full.firstElementChild!.getAttribute('class')).toBe('shape-bg')
      insert.putIcon(empty, ICON)
      expect(empty.querySelectorAll('p')).toHaveLength(1)
      expect(empty.querySelector('br')).toBeNull()
      expect(empty.querySelector('svg.ico')!.getAttribute('class')).toBe('ico ico-l')
    })

    it('carte, classe, case, titre : devant le texte', () => {
      document.body.innerHTML =
        '<div class="step"><span class="label">Note</span><p>x</p></div>' +
        '<div class="canvas"><div class="node shape sh-klass"><div class="node-title">A</div>' +
        '<div class="uml-sec"><p>b</p></div></div></div>' +
        '<table><tr><td>un</td><td></td></tr></table><h2>Titre</h2>'
      const [filled, blank] = Array.from(document.querySelectorAll('td'))
      for (const el of [
        document.querySelector('.step')!,
        document.querySelector('.node')!,
        filled,
        blank,
        document.querySelector('h2')!
      ]) {
        insert.putIcon(el, ICON)
        expect(icons(el)).toBe(1)
      }
      expect(document.querySelector('.label')!.firstElementChild!.nodeName).toBe('svg')
      expect(document.querySelector('.node-title')!.textContent!.trim()).toBe('A')
      expect(filled.textContent).toBe(' un')
      expect(document.querySelector('h2')!.textContent).toBe(' Titre')
    })

    it('carte-icône : la nouvelle remplace l’ancienne', () => {
      document.body.innerHTML =
        '<div class="canvas"><div class="node icon"><p>' +
        ICON +
        '</p><div class="node-title">Serveur</div></div></div>'
      const card = document.querySelector('.node')!
      insert.putIcon(card, ICON.replace('M4 4h16', 'M9 9'))
      expect(icons(card)).toBe(1)
      expect(card.querySelector('path')!.getAttribute('d')).toBe('M9 9')
    })

    it('cartes sélectionnées : un clic sur l’icône les sert toutes, en une étape', () => {
      document.body.innerHTML =
        '<div class="canvas"><div class="node"><div class="node-title">A</div></div>' +
        '<div class="node"><div class="node-title">B</div></div></div>'
      const cards = Array.from(document.querySelectorAll('.node'))
      const multi = createPreviewInsert(document, { ...options, selectedCards: () => cards })
      expect(multi.insert({ kind: 'html', icon: true, html: ICON })).toBe(true)
      expect(cards.map(icons)).toEqual([1, 1])
      expect(beforeChange).toHaveBeenCalledTimes(1)
    })
  })

  it('forme hors d’un canvas : nouveau canvas après le paragraphe, qui n’est pas coupé', () => {
    document.body.innerHTML = '<div class="container"><p>Un texte</p><p>Fin</p></div>'
    const entered: Element[] = []
    const shapes = createPreviewInsert(document, {
      ...options,
      currentCanvas: () => null,
      enterCanvas: (c) => entered.push(c)
    })
    caret(document.querySelector('p')!.firstChild!, 2)
    const item = {
      kind: 'html',
      node: true,
      html: '<div class="canvas"><div class="node shape sh-rect" data-node="1"><p></p></div></div>'
    }
    expect(shapes.insert(item)).toBe(true)
    const kids = Array.from(document.querySelector('.container')!.children)
    expect(kids.map((k) => k.className || k.textContent)).toEqual(['Un texte', 'canvas', 'Fin'])
    expect(entered).toEqual([kids[1]])
    expect(beforeChange).toHaveBeenCalledTimes(1)
  })

  it('forme dans le canvas où l’on travaille : seule sa carte y est posée', () => {
    document.body.innerHTML = '<div class="container"><div class="canvas"></div><p>Fin</p></div>'
    const target = document.querySelector('.canvas')!
    const dropped = vi.fn()
    const shapes = createPreviewInsert(document, {
      ...options,
      currentCanvas: () => target,
      dropInCanvas: dropped
    })
    const item = { kind: 'html', node: true, html: '<div class="canvas"></div>' }
    expect(shapes.insert(item)).toBe(true)
    expect(dropped).toHaveBeenCalledWith(target, null, {
      title: '',
      html: item.html,
      node: true
    })
    expect(document.querySelectorAll('.canvas')).toHaveLength(1)
  })

  it('une icône marquée pour l’édition est enregistrée sans marque, dans son paragraphe', () => {
    document.body.innerHTML =
      '<p>a ' + ICON.replace('<svg', '<svg contenteditable="false"') + ' b</p>'
    const out = cleanPreviewDocument(document, {
      hadHtmlTag: false,
      hadDoctype: false,
      originalBodyStyle: null
    })
    expect(out.replace(/\s+/g, ' ')).toContain('<p>a ' + ICON + ' b</p>')
  })

  it('reste autonome une fois sérialisé', () => {
    const rebuilt = new Function(`return (${createPreviewInsert.toString()})`)()(document, options)
    document.body.innerHTML = '<div class="container"><p>a</p></div>'
    expect(rebuilt.insert({ kind: 'html', html: '<p>b</p>' })).toBe(true)
  })
})

describe('collage d’une icône', () => {
  const paste = (html: string): string => {
    const div = document.createElement('div')
    div.appendChild(sanitizePastedHtml(document, html))
    return div.innerHTML
  }
  it('gardée avec ses formes simples', () => {
    expect(
      paste(
        '<p>a <svg viewBox="0 0 24 24" class="ico ico-l b zz" contenteditable="false"><path d="M4 4h16"></path></svg></p>'
      )
    ).toBe('<p>a <svg viewBox="0 0 24 24" class="ico ico-l b"><path d="M4 4h16"></path></svg></p>')
  })
  it('rien d’actif ; un autre SVG n’est pas gardé', () => {
    const out = paste(
      '<svg class="ico" onload="a()"><path d="M0 0" style="x" onclick="c()"></path>' +
        '<path d="url(javascript:1)"></path><g><path d="M2 2"></path></g></svg>' +
        '<svg class="autre"><path d="M1 1"></path></svg>'
    )
    expect(out).toBe('<svg class="ico"><path d="M0 0"></path><path></path></svg>')
    expect(paste('<svg class="ico"><script>b()</script></svg>')).not.toContain('b()')
  })
})
