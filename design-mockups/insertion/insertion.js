// Comportement de la maquette : panneaux, choix de la taille d'un tableau, clic ou glisser vers la note
const $ = (s, r = document) => r.querySelector(s)
const doc = $('#doc')
const note = $('#note')
const use = (id, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`
const COLORS = ['#d4d4d4', '#ef4444', '#e0823d', '#d4b13a', '#57ab5a', '#3fb9a8', '#4a8fe7', '#a371f7']
let color = COLORS[6]

const table = (c, r) =>
  `<table><tr>${Array.from({ length: c }, (_, i) => `<th>Colonne ${i + 1}</th>`).join('')}</tr>${Array.from({ length: r }, () => `<tr>${'<td></td>'.repeat(c)}</tr>`).join('')}</table>`
const node = (cls, t) => `<div class="node ${cls}"><div class="node-title">${t}</div><p>Contenu</p></div>`
const iconHtml = (d) => `<p style="color:${color}"><span class="nf-ico"><svg viewBox="0 0 24 24">${d}</svg></span></p>`

const TEXT = [
  ['Titre', '/h2', '<h2>Titre</h2>'],
  ['Sous-titre', '/h3', '<h3>Sous-titre</h3>'],
  ['Paragraphe', '', '<p>Texte</p>'],
  ['Citation', '', '<blockquote><p>Citation</p></blockquote>'],
  ['Chapitre', '/divider', '<div class="chapter-break">Chapitre</div>']
]
const LISTS = [
  ['Puces', '/ul-3', '<ul><li>Un</li><li>Deux</li><li>Trois</li></ul>'],
  ['Numéros', '/ol-3', '<ol><li>Un</li><li>Deux</li><li>Trois</li></ol>'],
  ['Étapes', '/etapes-3', '<div class="step"><span class="label">Étape 1 : Titre</span><p>Description</p></div>']
]
const pic = (body) => `<svg class="pic" viewBox="0 0 92 46" width="100%">${body}</svg>`
const CARDS = [
  ['Encadré', pic('<rect x="8" y="9" width="76" height="28" rx="3" fill="#2d2d30"/><rect x="8" y="9" width="4" height="28" fill="#4fc1ff"/><path d="M19 19h30M19 27h52" stroke="#777" stroke-width="2"/>'), '<div class="step"><span class="label">Titre</span><p>Contenu</p></div>'],
  ['À retenir', pic('<rect x="8" y="9" width="76" height="28" rx="4" fill="none" stroke="#6a9955" stroke-width="2"/><path d="M28 23h36" stroke="#777" stroke-width="2"/>'), '<div class="result"><div class="label">À retenir</div><div class="value">Résultat</div></div>'],
  ['Attention', pic('<rect x="8" y="9" width="76" height="28" rx="4" fill="none" stroke="#dcdcaa" stroke-width="2" stroke-dasharray="5 4"/><path d="M18 19h24M18 27h50" stroke="#777" stroke-width="2"/>'), '<div class="note"><div class="label">Attention</div><p>Contenu</p></div>'],
  ['Cartes couleur', pic('<rect x="6" y="9" width="24" height="28" rx="4" fill="#ef444422" stroke="#ef4444"/><rect x="34" y="9" width="24" height="28" rx="4" fill="#4a8fe722" stroke="#4a8fe7"/><rect x="62" y="9" width="24" height="28" rx="4" fill="#57ab5a22" stroke="#57ab5a"/>'), `<div class="nodes">${node('red', 'Carte 1')}${node('blue', 'Carte 2')}${node('green', 'Carte 3')}</div>`],
  ['Deux colonnes', pic('<rect x="8" y="9" width="36" height="28" rx="3" fill="#2d2d30"/><rect x="48" y="9" width="36" height="28" rx="3" fill="#2d2d30"/>'), '<div class="duo"><div class="step"><p>Colonne 1</p></div><div class="step"><p>Colonne 2</p></div></div>'],
  ['Question', pic('<rect x="8" y="9" width="76" height="28" rx="3" fill="none" stroke="#555"/><circle cx="18" cy="18" r="3" fill="none" stroke="#999"/><circle cx="18" cy="28" r="3" fill="#57ab5a"/><path d="M26 18h40M26 28h30" stroke="#777" stroke-width="2"/>'), '<div class="quiz-item"><div class="q-title">Question</div><ul><li>Réponse A</li><li>Réponse B</li></ul></div>']
]
const CODES = [
  ['Java', '/code-java', '<span class="lang java">JAVA</span><pre>int x = 1;</pre>'],
  ['Python', '/code-py', '<span class="lang py">PYTHON</span><pre>x = 1</pre>'],
  ['C', '/code-c', '<span class="lang c">C</span><pre>int x = 1;</pre>'],
  ['Autre langage', '/code', '<pre>code</pre>']
]
const CANVAS = `<div class="canvas" style="height:170px">${node('red', 'Carte 1').replace('class="node red"', 'class="node red" style="left:20px;top:40px;width:200px"')}${node('blue', 'Carte 2').replace('class="node blue"', 'class="node blue" style="left:300px;top:40px;width:200px"')}</div>`
const IMAGE = '<p><svg viewBox="0 0 600 150" width="100%"><rect width="600" height="150" rx="8" fill="#2d2d30"/><path d="m20 130 120-80 90 60 110-90 240 110z" fill="#3e3e42"/></svg></p>'

// [id, icône, nom, contenu direct ou panneau]
const TOOLS = [
  ['text', 'text', 'Texte'], ['list', 'list', 'Liste'], null,
  ['table', 'table', 'Tableau'], ['card', 'card', 'Carte'], ['code', 'code', 'Code'], null,
  ['canvas', 'canvas', 'Canvas', CANVAS], ['image', 'image', 'Image', IMAGE], ['icons', 'icons', 'Icône']
]

let items = []
const entry = (html) => items.push(html) - 1
const listPanel = (rows, icon) =>
  `<div class="list">${rows.map(([n, k, h]) => `<div class="entry" data-item="${entry(h)}">${use(icon)}${n}<em>${k}</em></div>`).join('')}</div>`
const tilesPanel = () => `<div class="tiles">${CARDS.map(([n, p, h]) => `<div class="tile" data-item="${entry(h)}">${p}<span>${n}</span></div>`).join('')}</div>`
const tablePanel = () =>
  `<div class="grid-t">${Array.from({ length: 48 }, (_, i) => `<i data-c="${(i % 8) + 1}" data-r="${Math.floor(i / 8) + 1}"></i>`).join('')}</div><div class="hint"><b class="dim">Tableau</b><span>Clic ou glisser</span></div>`
const iconsPanel = (q = '') => {
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const found = LIBRARY.filter(([n, w]) => norm(n + ' ' + w).includes(norm(q)))
  return found.map(([n, , d]) => `<button title="${n}" aria-label="${n}" data-item="${entry(d)}" data-icon="1"><svg class="i" viewBox="0 0 24 24">${d}</svg></button>`).join('') || '<span style="grid-column:1/-1;color:var(--ui-muted)">Aucune icône</span>'
}
const iconsBlock = () =>
  `<label class="field">${use('search')}<input id="iq" placeholder="Chercher une icône" aria-label="Chercher une icône"></label><div class="icons" id="ig">${iconsPanel()}</div><div class="dots">${COLORS.map((c) => `<i data-color="${c}" class="${c === color ? 'on' : ''}" style="background:${c}"></i>`).join('')}<div class="sizes"><button>P</button><button class="on">M</button><button>G</button></div></div>`
const PANELS = {
  text: () => listPanel(TEXT, 'text'), list: () => listPanel(LISTS, 'list'), table: tablePanel,
  card: tilesPanel, code: () => listPanel(CODES, 'code'), icons: iconsBlock
}

const toolbar = TOOLS.map((t) =>
  t ? `<button class="tool" data-tool="${t[0]}" ${t[3] ? `data-item="${entry(t[3])}"` : 'aria-expanded="false" aria-haspopup="true"'}>${use(t[1])}<span class="name">${t[2]}</span>${t[3] ? '' : use('down', 's')}</button>` : '<span class="rule"></span>'
).join('')
$('#ribbon').innerHTML = toolbar + `<button class="tool end" title="Replier la barre" aria-label="Replier la barre">${use('hide')}</button>`
$('#rail').innerHTML = toolbar
const permanent = items.slice()

$('#dock').innerHTML =
  `<label class="field">${use('search')}<input placeholder="Chercher un élément" aria-label="Chercher un élément"></label>` +
  `<div class="sec">Texte et listes</div>${listPanel(TEXT.slice(0, 2).concat(LISTS.slice(0, 2)), 'text')}` +
  `<div class="sec">Tableau</div>${tablePanel()}<div class="sec">Cartes</div>${tilesPanel()}` +
  `<div class="sec">Icônes</div><div class="icons">${iconsPanel()}</div>`
const base = items.slice()

// ---------- Panneaux ----------
let pop = null
let popFor = ''
function close() {
  if (pop) pop.remove()
  pop = null
  popFor = ''
  document.querySelectorAll('[aria-expanded]').forEach((b) => b.setAttribute('aria-expanded', 'false'))
}
function open(id, button) {
  if (popFor === id) return close()
  close()
  popFor = id
  items = base.slice()
  pop = document.createElement('div')
  pop.className = 'pop'
  pop.innerHTML = PANELS[id]()
  document.body.append(pop)
  button.setAttribute('aria-expanded', 'true')
  const r = button.getBoundingClientRect()
  const side = document.body.dataset.variant === 'b'
  pop.style.left = (side ? r.right + 8 : r.left) + 'px'
  pop.style.top = Math.min(side ? r.top : r.bottom + 6, innerHeight - pop.offsetHeight - 10) + 'px'
}

// ---------- Insertion ----------
const line = document.createElement('div')
line.className = 'drop'
function targetAt(y) {
  const kids = [...doc.children]
  let best = null
  kids.forEach((k, i) => {
    const r = k.getBoundingClientRect()
    const mid = r.top + r.height / 2
    if (best === null && y < mid) best = { before: k, y: i ? (kids[i - 1].getBoundingClientRect().bottom + r.top) / 2 : r.top - 8 }
  })
  if (best) return best
  return { before: null, y: kids[kids.length - 1].getBoundingClientRect().bottom + 10 }
}
function insert(html, before = null) {
  const t = document.createElement('template')
  t.innerHTML = html
  const nodes = [...t.content.children]
  nodes.forEach((n) => { n.classList.add('fresh'); doc.insertBefore(n, before) })
  nodes[0]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
const htmlOf = (el) => {
  if (el.dataset.c) return table(+el.dataset.c, +el.dataset.r)
  const v = items[+el.dataset.item]
  return el.dataset.icon ? iconHtml(v) : v
}

let drag = null
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-item], .grid-t i')
  if (el) {
    e.preventDefault()
    drag = { html: htmlOf(el), x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, gx: e.clientX, gy: e.clientY, ghost: null }
    return
  }
  if (pop && !pop.contains(e.target) && !e.target.closest('[data-tool]')) close()
})
function startGhost(html, x, y) {
  const g = document.createElement('div')
  g.className = 'ghost'
  g.innerHTML = html
  g.style.transform = `translate(${x + 10}px, ${y + 10}px)`
  document.body.append(g)
  return g
}
function showLine(y) {
  const at = targetAt(y)
  const nr = note.getBoundingClientRect()
  const dr = doc.getBoundingClientRect()
  line.style.left = dr.left - nr.left + 'px'
  line.style.width = dr.width + 'px'
  line.style.top = at.y - nr.top + note.scrollTop + 'px'
  if (!line.isConnected) note.append(line)
  return at
}
document.addEventListener('pointermove', (e) => {
  const cell = e.target.closest?.('.grid-t i')
  if (cell && !drag?.ghost) {
    const [c, r] = [+cell.dataset.c, +cell.dataset.r]
    cell.parentElement.querySelectorAll('i').forEach((i) => i.classList.toggle('on', +i.dataset.c <= c && +i.dataset.r <= r))
    const dim = cell.parentElement.parentElement.querySelector('.dim')
    if (dim) dim.textContent = `${c} × ${r}`
  }
  if (!drag) return
  drag.x = e.clientX
  drag.y = e.clientY
  if (!drag.ghost && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 5) {
    drag.ghost = startGhost(drag.html, drag.x, drag.y)
    if (pop) pop.style.display = 'none'
    const tick = () => {
      if (!drag?.ghost) return
      drag.gx += (drag.x - drag.gx) * 0.35
      drag.gy += (drag.y - drag.gy) * 0.35
      drag.ghost.style.transform = `translate(${drag.gx + 10}px, ${drag.gy + 10}px) rotate(${Math.max(-3, Math.min(3, (drag.x - drag.gx) * 0.06))}deg)`
      requestAnimationFrame(tick)
    }
    tick()
  }
  if (drag.ghost) {
    const r = note.getBoundingClientRect()
    const over = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom
    drag.at = over ? showLine(e.clientY) : null
    if (!over) line.remove()
  }
})
document.addEventListener('pointerup', () => {
  if (!drag) return
  const d = drag
  drag = null
  line.remove()
  if (d.ghost) {
    d.ghost.remove()
    if (d.at) insert(d.html, d.at.before)
  } else insert(d.html)
  close()
})
document.addEventListener('click', (e) => {
  const tool = e.target.closest('[data-tool]')
  if (tool && PANELS[tool.dataset.tool]) open(tool.dataset.tool, tool)
  const c = e.target.closest('[data-color]')
  if (c) {
    color = c.dataset.color
    c.parentElement.querySelectorAll('[data-color]').forEach((x) => x.classList.toggle('on', x === c))
  }
  const v = e.target.closest('[data-v]')
  if (v) setVariant(v.dataset.v)
  if (e.target.closest('#btnC')) $('#dock').hidden = !$('#dock').hidden
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'iq') $('#ig').innerHTML = iconsPanel(e.target.value)
})
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close() })

function setVariant(v) {
  close()
  document.body.dataset.variant = v
  document.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === v))
}
// #a, #a-table, #a-icons, #a-card, #a-drag, #b-icons, #c : état montré à l'ouverture
const [variant, state] = (location.hash.slice(1) || 'a').split('-')
setVariant(variant)
if (PANELS[state]) {
  open(state, $(`${variant === 'b' ? '#rail' : '#ribbon'} [data-tool="${state}"]`))
  if (state === 'table') {
    pop.querySelectorAll('i').forEach((i) => i.classList.toggle('on', +i.dataset.c <= 4 && +i.dataset.r <= 3))
    pop.querySelector('.dim').textContent = '4 × 3'
  }
}
if (state === 'drag') {
  const h2 = doc.querySelector('h2').getBoundingClientRect()
  startGhost(iconHtml(LIBRARY[5][2]), h2.left + 250, h2.top - 10)
  showLine(h2.top + 2)
}
