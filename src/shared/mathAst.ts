/**
 * AST mathématique pur et conversion bidirectionnelle AST ↔ LaTeX.
 *
 * Fonction autonome (`createMathAst`) sans import ni constante externe : sa source peut être injectée
 * directement dans l'iframe d'aperçu via `toString()`, tout en étant utilisée côté app et Vitest.
 */

export type BigOpKind = '\\sum' | '\\prod' | '\\int' | '\\bigcup' | '\\bigcap'
export type AccentStyle = 'bar' | 'hat' | 'vec' | 'tilde'
export type MatrixEnv = 'pmatrix' | 'bmatrix' | 'cases'

export type MathNode =
  | { kind: 'text'; value: string }
  | { kind: 'symbol'; tex: string; label?: string }
  | { kind: 'frac'; num: MathSlot; den: MathSlot; inline?: boolean }
  | { kind: 'bigop'; op: BigOpKind; upper: MathSlot; lower: MathSlot; body: MathSlot }
  | { kind: 'lim'; sub: MathSlot; body: MathSlot }
  | { kind: 'script'; base: MathSlot; sup: MathSlot | null; sub: MathSlot | null }
  | { kind: 'accent'; style: AccentStyle; body: MathSlot }
  | { kind: 'sqrt'; index: MathSlot | null; body: MathSlot }
  | { kind: 'delim'; left: string; right: string; body: MathSlot }
  | { kind: 'binom'; top: MathSlot; bottom: MathSlot }
  | { kind: 'matrix'; env: MatrixEnv; rows: MathSlot[][] }

export type MathSlot = MathNode[]

export interface MathAstApi {
  serialize(root: MathSlot): string
  parse(tex: string): MathSlot | null
  collectSlots(root: MathSlot): MathSlot[]
}

export function createMathAst(): MathAstApi {
  const BIG_OPS: BigOpKind[] = ['\\sum', '\\prod', '\\int', '\\bigcup', '\\bigcap']

  // Commandes TeX simples reconnues comme symboles (avec libellé Unicode optionnel pour l'affichage)
  const KNOWN_SYMBOLS: Record<string, string> = {
    '\\alpha': 'α',
    '\\beta': 'β',
    '\\gamma': 'γ',
    '\\Gamma': 'Γ',
    '\\delta': 'δ',
    '\\Delta': 'Δ',
    '\\epsilon': 'ϵ',
    '\\varepsilon': 'ε',
    '\\zeta': 'ζ',
    '\\eta': 'η',
    '\\theta': 'θ',
    '\\Theta': 'Θ',
    '\\iota': 'ι',
    '\\kappa': 'κ',
    '\\lambda': 'λ',
    '\\Lambda': 'Λ',
    '\\mu': 'μ',
    '\\nu': 'ν',
    '\\xi': 'ξ',
    '\\Xi': 'Ξ',
    '\\pi': 'π',
    '\\Pi': 'Π',
    '\\rho': 'ρ',
    '\\sigma': 'σ',
    '\\Sigma': 'Σ',
    '\\tau': 'τ',
    '\\upsilon': 'υ',
    '\\phi': 'ϕ',
    '\\varphi': 'φ',
    '\\Phi': 'Φ',
    '\\chi': 'χ',
    '\\psi': 'ψ',
    '\\Psi': 'Ψ',
    '\\omega': 'ω',
    '\\Omega': 'Ω',
    '\\pm': '±',
    '\\mp': '∓',
    '\\times': '×',
    '\\cdot': '·',
    '\\div': '÷',
    '\\approx': '≈',
    '\\simeq': '≃',
    '\\equiv': '≡',
    '\\neq': '≠',
    '\\ne': '≠',
    '\\leq': '≤',
    '\\le': '≤',
    '\\geq': '≥',
    '\\ge': '≥',
    '\\ll': '≪',
    '\\gg': '≫',
    '\\propto': '∝',
    '\\infty': '∞',
    '\\in': '∈',
    '\\notin': '∉',
    '\\subset': '⊂',
    '\\subseteq': '⊆',
    '\\supset': '⊃',
    '\\supseteq': '⊇',
    '\\cup': '∪',
    '\\cap': '∩',
    '\\emptyset': '∅',
    '\\varnothing': '∅',
    '\\setminus': '∖',
    '\\forall': '∀',
    '\\exists': '∃',
    '\\nexists': '∄',
    '\\implies': '⇒',
    '\\iff': '⇔',
    '\\to': '→',
    '\\rightarrow': '→',
    '\\leftarrow': '←',
    '\\mapsto': '↦',
    '\\perp': '⊥',
    '\\parallel': '∥',
    '\\partial': '∂',
    '\\nabla': '∇',
    '\\dots': '…',
    '\\cdots': '⋯',
    '\\ldots': '…',
    '\\sim': '∼',
    '\\neg': '¬',
    '\\land': '∧',
    '\\lor': '∨',
    '\\quad': ' ',
    '\\qquad': '  ',
    '\\,': ' ',
    '\\;': ' ',
    '\\:': ' ',
    '\\!': '',
    '\\ ': ' ',
    '\\mid': '∣',
    '\\nmid': '∤',
    '\\Rightarrow': '⇒',
    '\\Leftarrow': '⇐',
    '\\Leftrightarrow': '⇔',
    '\\leftrightarrow': '↔',
    '\\longrightarrow': '⟶',
    '\\circ': '∘',
    '\\star': '⋆',
    '\\ast': '∗',
    '\\bullet': '•',
    '\\prime': '′',
    '\\angle': '∠',
    '\\triangle': '△',
    '\\degree': '°',
    '\\langle': '⟨',
    '\\rangle': '⟩',
    '\\lfloor': '⌊',
    '\\rfloor': '⌋',
    '\\lceil': '⌈',
    '\\rceil': '⌉',
    '\\leqslant': '⩽',
    '\\geqslant': '⩾',
    '\\vee': '∨',
    '\\wedge': '∧',
    '\\oplus': '⊕',
    '\\otimes': '⊗',
    '\\aleph': 'ℵ',
    '\\ell': 'ℓ',
    '\\hbar': 'ℏ',
    '\\vdots': '⋮',
    '\\ddots': '⋱',
    // Caractères réservés de TeX : gardés comme symboles pour être réécrits échappés
    '\\{': '{',
    '\\}': '}',
    '\\%': '%',
    '\\$': '$',
    '\\&': '&',
    '\\#': '#',
    '\\_': '_',
    '\\|': '‖'
  }

  // Fonctions usuelles (\sin, \ln…) : symboles affichés par leur nom
  const FUNCTION_NAMES = (
    'sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh coth ln log lg exp max min ' +
    'sup inf det dim ker deg gcd lcm arg Pr mod bmod liminf limsup'
  ).split(' ')
  for (let i = 0; i < FUNCTION_NAMES.length; i++) {
    KNOWN_SYMBOLS['\\' + FUNCTION_NAMES[i]] = FUNCTION_NAMES[i]
  }

  function serialize(root: MathSlot): string {
    if (!root || !root.length) return ''
    let out = ''
    for (let i = 0; i < root.length; i++) {
      const n = root[i]
      if (n.kind === 'text') {
        out += n.value
      } else if (n.kind === 'symbol') {
        const next = root[i + 1]
        const needsSpace =
          n.tex.charAt(0) === '\\' &&
          /[a-zA-Z]$/.test(n.tex) &&
          next &&
          next.kind === 'text' &&
          /^[a-zA-Z0-9]/.test(next.value)
        out += n.tex + (needsSpace ? ' ' : '')
      } else if (n.kind === 'frac') {
        out +=
          (n.inline ? '\\tfrac' : '\\frac') + '{' + serialize(n.num) + '}{' + serialize(n.den) + '}'
      } else if (n.kind === 'bigop') {
        let s = n.op
        const low = serialize(n.lower).trim()
        const up = serialize(n.upper).trim()
        const body = serialize(n.body).trim()
        if (low) s += '_{' + low + '}'
        if (up) s += '^{' + up + '}'
        if (body) s += ' ' + body
        else if (i + 1 < root.length && serialize([root[i + 1]]).charAt(0) !== ' ') s += ' '
        out += s
      } else if (n.kind === 'lim') {
        const sub = serialize(n.sub).trim()
        const body = serialize(n.body).trim()
        out +=
          '\\lim' +
          (sub ? '_{' + sub + '}' : '') +
          (body ? ' ' + body : i + 1 < root.length && serialize([root[i + 1]]).charAt(0) !== ' ' ? ' ' : '')
      } else if (n.kind === 'script') {
        const base = serialize(n.base)
        const sub = n.sub ? serialize(n.sub).trim() : ''
        const sup = n.sup ? serialize(n.sup).trim() : ''
        out += base + (sub ? '_{' + sub + '}' : '') + (sup ? '^{' + sup + '}' : '')
      } else if (n.kind === 'accent') {
        const inner = serialize(n.body).trim()
        const isSingle = inner.length <= 1 || /^\\[a-zA-Z]+$/.test(inner)
        if (n.style === 'bar') out += (isSingle ? '\\bar{' : '\\overline{') + inner + '}'
        else if (n.style === 'hat') out += (isSingle ? '\\hat{' : '\\widehat{') + inner + '}'
        else if (n.style === 'vec') out += (isSingle ? '\\vec{' : '\\overrightarrow{') + inner + '}'
        else out += (isSingle ? '\\tilde{' : '\\widetilde{') + inner + '}'
      } else if (n.kind === 'sqrt') {
        const idx = n.index ? serialize(n.index).trim() : ''
        out += '\\sqrt' + (idx ? '[' + idx + ']' : '') + '{' + serialize(n.body) + '}'
      } else if (n.kind === 'delim') {
        const esc = (d: string): string =>
          d === '{' || d === '}' ? '\\' + d : d === '‖' ? '\\|' : d
        out += '\\left' + esc(n.left) + serialize(n.body) + '\\right' + esc(n.right)
      } else if (n.kind === 'binom') {
        out += '\\binom{' + serialize(n.top) + '}{' + serialize(n.bottom) + '}'
      } else if (n.kind === 'matrix') {
        const rows = n.rows.map((r) => r.map((c) => serialize(c)).join(' & ')).join(' \\\\ ')
        out += '\\begin{' + n.env + '}' + rows + '\\end{' + n.env + '}'
      }
    }
    return out
  }

  function collectSlots(root: MathSlot): MathSlot[] {
    const slots: MathSlot[] = []
    function walkSlot(slot: MathSlot): void {
      slots.push(slot)
      for (let i = 0; i < slot.length; i++) {
        const n = slot[i]
        if (n.kind === 'frac') {
          walkSlot(n.num)
          walkSlot(n.den)
        } else if (n.kind === 'bigop') {
          walkSlot(n.upper)
          walkSlot(n.lower)
          walkSlot(n.body)
        } else if (n.kind === 'lim') {
          walkSlot(n.sub)
          walkSlot(n.body)
        } else if (n.kind === 'script') {
          walkSlot(n.base)
          if (n.sup) walkSlot(n.sup)
          if (n.sub) walkSlot(n.sub)
        } else if (n.kind === 'accent' || n.kind === 'delim') {
          walkSlot(n.body)
        } else if (n.kind === 'sqrt') {
          if (n.index) walkSlot(n.index)
          walkSlot(n.body)
        } else if (n.kind === 'binom') {
          walkSlot(n.top)
          walkSlot(n.bottom)
        } else if (n.kind === 'matrix') {
          for (let r = 0; r < n.rows.length; r++) {
            for (let c = 0; c < n.rows[r].length; c++) walkSlot(n.rows[r][c])
          }
        }
      }
    }
    // Si la racine contient directement des nœuds structurés, on collecte leurs cases en ordre logique
    for (let i = 0; i < root.length; i++) {
      const n = root[i]
      if (n.kind === 'frac') {
        walkSlot(n.num)
        walkSlot(n.den)
      } else if (n.kind === 'bigop') {
        walkSlot(n.upper)
        walkSlot(n.lower)
        walkSlot(n.body)
      } else if (n.kind === 'lim') {
        walkSlot(n.sub)
        walkSlot(n.body)
      } else if (n.kind === 'script') {
        walkSlot(n.base)
        if (n.sup) walkSlot(n.sup)
        if (n.sub) walkSlot(n.sub)
      } else if (n.kind === 'accent' || n.kind === 'delim') {
        walkSlot(n.body)
      } else if (n.kind === 'sqrt') {
        if (n.index) walkSlot(n.index)
        walkSlot(n.body)
      } else if (n.kind === 'binom') {
        walkSlot(n.top)
        walkSlot(n.bottom)
      } else if (n.kind === 'matrix') {
        for (let r = 0; r < n.rows.length; r++) {
          for (let c = 0; c < n.rows[r].length; c++) walkSlot(n.rows[r][c])
        }
      }
    }
    if (!slots.length) slots.push(root)
    return slots
  }

  // ---------- Parser TeX → AST ----------
  function parse(raw: string): MathSlot | null {
    const src = String(raw || '').trim()
    if (!src) return []
    let pos = 0

    const skipWs = (): void => {
      while (pos < src.length && /\s/.test(src.charAt(pos))) pos++
    }

    function readBraced(): string | null {
      skipWs()
      if (src.charAt(pos) !== '{') return null
      pos++
      let depth = 1
      const start = pos
      while (pos < src.length && depth > 0) {
        const ch = src.charAt(pos)
        if (ch === '\\') {
          pos += 2
          continue
        }
        if (ch === '{') depth++
        else if (ch === '}') depth--
        if (depth > 0) pos++
      }
      if (depth !== 0) return null
      const content = src.slice(start, pos)
      pos++
      return content
    }

    function readBracket(): string | null {
      skipWs()
      if (src.charAt(pos) !== '[') return null
      pos++
      let depth = 1
      const start = pos
      while (pos < src.length && depth > 0) {
        const ch = src.charAt(pos)
        if (ch === '\\') {
          pos += 2
          continue
        }
        if (ch === '[') depth++
        else if (ch === ']') depth--
        if (depth > 0) pos++
      }
      if (depth !== 0) return null
      const content = src.slice(start, pos)
      pos++
      return content
    }

    /** Argument de commande : `{…}`, ou un seul caractère / une seule commande (`\frac12`, `\sqrt x`). */
    function readArg(): string | null {
      skipWs()
      if (src.charAt(pos) === '{') return readBraced()
      if (pos >= src.length || src.charAt(pos) === '}') return null
      if (src.charAt(pos) === '\\') return readCommand()
      pos++
      return src.charAt(pos - 1)
    }

    /** Commande inconnue : gardée telle quelle avec ses arguments `{…}` (et `[…]`), relue à l'identique. */
    function readUnknownCommand(cmd: string): MathNode {
      let tex = cmd
      let label = /^\\[a-zA-Z]+$/.test(cmd) ? cmd.slice(1) : cmd
      let lastArg: string | null = null
      // Les arguments suivent la commande sans espace (\boxed{x}, \color{red}{x}, \overset{a}{b})
      for (let k = 0; k < 3; k++) {
        const ch = src.charAt(pos)
        if (ch !== '{' && ch !== '[') break
        const start = pos
        const arg = ch === '{' ? readBraced() : readBracket()
        if (arg === null) {
          pos = start
          break
        }
        tex += src.slice(start, pos)
        if (ch === '{') lastArg = arg
      }
      if (lastArg !== null) label = lastArg.replace(/\\/g, '') || label
      return { kind: 'symbol', tex, label }
    }

    function readScriptArg(): MathSlot | null {
      skipWs()
      if (src.charAt(pos) === '{') {
        const inner = readBraced()
        return inner === null ? null : parse(inner)
      }
      if (pos >= src.length) return null
      if (src.charAt(pos) === '\\') {
        const cmd = readCommand()
        return parse(cmd)
      }
      const ch = src.charAt(pos)
      pos++
      return [{ kind: 'text', value: ch }]
    }

    function readCommand(): string {
      const start = pos
      pos++ // '\'
      if (pos < src.length && !/[a-zA-Z]/.test(src.charAt(pos))) {
        pos++
        return src.slice(start, pos)
      }
      while (pos < src.length && /[a-zA-Z]/.test(src.charAt(pos))) pos++
      return src.slice(start, pos)
    }

    function pushText(nodes: MathSlot, val: string): void {
      if (!val) return
      const last = nodes[nodes.length - 1]
      if (last && last.kind === 'text') last.value += val
      else nodes.push({ kind: 'text', value: val })
    }

    function parseSequence(stopAtRight: boolean): MathSlot | null {
      const nodes: MathSlot = []
      while (pos < src.length) {
        const ch = src.charAt(pos)
        if (ch === '\\') {
          if (stopAtRight && src.slice(pos).indexOf('\\right') === 0) {
            return nodes
          }
          const cmd = readCommand()
          if (cmd === '\\frac' || cmd === '\\dfrac' || cmd === '\\tfrac') {
            const n = readArg()
            const d = readArg()
            if (n === null || d === null) return null
            const numAst = parse(n)
            const denAst = parse(d)
            if (!numAst || !denAst) return null
            nodes.push({ kind: 'frac', num: numAst, den: denAst, inline: cmd === '\\tfrac' })
          } else if (cmd === '\\binom') {
            const t = readArg()
            const b = readArg()
            if (t === null || b === null) return null
            const topAst = parse(t)
            const botAst = parse(b)
            if (!topAst || !botAst) return null
            nodes.push({ kind: 'binom', top: topAst, bottom: botAst })
          } else if (cmd === '\\sqrt') {
            const opt = readBracket()
            const b = readArg()
            if (b === null) return null
            const idxAst = opt !== null ? parse(opt) : null
            const bodyAst = parse(b)
            if (!bodyAst || (opt !== null && !idxAst)) return null
            nodes.push({ kind: 'sqrt', index: idxAst, body: bodyAst })
          } else if (
            cmd === '\\bar' ||
            cmd === '\\overline' ||
            cmd === '\\hat' ||
            cmd === '\\widehat' ||
            cmd === '\\vec' ||
            cmd === '\\overrightarrow' ||
            cmd === '\\tilde' ||
            cmd === '\\widetilde'
          ) {
            const b = readBraced()
            if (b === null) return null
            const bodyAst = parse(b)
            if (!bodyAst) return null
            const style: AccentStyle =
              cmd === '\\bar' || cmd === '\\overline'
                ? 'bar'
                : cmd === '\\hat' || cmd === '\\widehat'
                  ? 'hat'
                  : cmd === '\\vec' || cmd === '\\overrightarrow'
                    ? 'vec'
                    : 'tilde'
            nodes.push({ kind: 'accent', style, body: bodyAst })
          } else if (BIG_OPS.indexOf(cmd as BigOpKind) !== -1) {
            let upper: MathSlot = []
            let lower: MathSlot = []
            for (let k = 0; k < 2; k++) {
              skipWs()
              if (src.charAt(pos) === '_') {
                pos++
                const l = readScriptArg()
                if (!l) return null
                lower = l
              } else if (src.charAt(pos) === '^') {
                pos++
                const u = readScriptArg()
                if (!u) return null
                upper = u
              }
            }
            skipWs()
            nodes.push({ kind: 'bigop', op: cmd as BigOpKind, upper, lower, body: [] })
          } else if (cmd === '\\lim') {
            let sub: MathSlot = []
            skipWs()
            if (src.charAt(pos) === '_') {
              pos++
              const l = readScriptArg()
              if (!l) return null
              sub = l
            }
            skipWs()
            nodes.push({ kind: 'lim', sub, body: [] })
          } else if (cmd === '\\left') {
            skipWs()
            let left = src.charAt(pos)
            if (left === '\\') {
              const lc = readCommand()
              left = lc === '\\{' ? '{' : lc === '\\|' ? '‖' : lc
            } else pos++
            const inner = parseSequence(true)
            if (!inner) return null
            if (src.slice(pos).indexOf('\\right') !== 0) return null
            pos += 6
            skipWs()
            let right = src.charAt(pos)
            if (right === '\\') {
              const rc = readCommand()
              right = rc === '\\}' ? '}' : rc === '\\|' ? '‖' : rc
            } else pos++
            nodes.push({ kind: 'delim', left, right, body: inner })
          } else if (cmd === '\\begin') {
            const env = readBraced()
            if (env !== 'pmatrix' && env !== 'bmatrix' && env !== 'cases') return null
            const endTag = '\\end{' + env + '}'
            const endIdx = src.indexOf(endTag, pos)
            if (endIdx === -1) return null
            const innerRaw = src.slice(pos, endIdx)
            pos = endIdx + endTag.length
            const rowStrs = innerRaw.split('\\\\')
            // `\\` après la dernière ligne (habituel en LaTeX) : pas de ligne vide en plus
            if (rowStrs.length > 1 && !rowStrs[rowStrs.length - 1].trim()) rowStrs.pop()
            const rows: MathSlot[][] = []
            for (let r = 0; r < rowStrs.length; r++) {
              const cols = rowStrs[r].split('&')
              const rowAst: MathSlot[] = []
              for (let c = 0; c < cols.length; c++) {
                const cellAst = parse(cols[c])
                if (!cellAst) return null
                rowAst.push(cellAst)
              }
              rows.push(rowAst)
            }
            nodes.push({ kind: 'matrix', env, rows })
          } else if (
            cmd === '\\mathcal' ||
            cmd === '\\mathscr' ||
            cmd === '\\mathbb' ||
            cmd === '\\mathfrak' ||
            cmd === '\\text' ||
            cmd === '\\operatorname'
          ) {
            const arg = readBraced()
            if (arg === null) return null
            nodes.push({
              kind: 'symbol',
              tex: cmd + '{' + arg + '}',
              label: arg
            })
          } else if (KNOWN_SYMBOLS[cmd] !== undefined) {
            nodes.push({ kind: 'symbol', tex: cmd, label: KNOWN_SYMBOLS[cmd] })
            if (/^\\[a-zA-Z]+$/.test(cmd) && src.charAt(pos) === ' ') pos++
          } else if (cmd === '\\') {
            // Barre oblique seule en fin de formule : gardée comme texte
            pushText(nodes, '\\')
          } else {
            // Commande inconnue (\boxed, \color, \pmod, \displaystyle…) : conservée telle quelle
            nodes.push(readUnknownCommand(cmd))
            if (/^\\[a-zA-Z]+$/.test(cmd) && src.charAt(pos) === ' ') pos++
          }
        } else if (ch === '^' || ch === '_') {
          const isSup = ch === '^'
          pos++
          const arg = readScriptArg()
          if (!arg) return null
          const prev = nodes.pop()
          if (prev && prev.kind === 'script') {
            if (isSup) prev.sup = arg
            else prev.sub = arg
            nodes.push(prev)
          } else if (prev && prev.kind === 'text' && prev.value.length > 1) {
            const head = prev.value.slice(0, -1)
            const tail = prev.value.slice(-1)
            pushText(nodes, head)
            nodes.push({
              kind: 'script',
              base: [{ kind: 'text', value: tail }],
              sup: isSup ? arg : null,
              sub: isSup ? null : arg
            })
          } else {
            nodes.push({
              kind: 'script',
              base: prev ? [prev] : [],
              sup: isSup ? arg : null,
              sub: isSup ? null : arg
            })
          }
        } else if (ch === '{') {
          const inner = readBraced()
          if (inner === null) return null
          const sub = parse(inner)
          if (!sub) return null
          for (let j = 0; j < sub.length; j++) nodes.push(sub[j])
        } else {
          pos++
          pushText(nodes, ch)
        }
      }
      return nodes
    }

    return parseSequence(false)
  }

  return { serialize, parse, collectSlots }
}

const astApi = createMathAst()
export const serializeMathAst = astApi.serialize
export const parseTexToAst = astApi.parse
export const collectSlotsInOrder = astApi.collectSlots
