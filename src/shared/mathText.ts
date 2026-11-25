/**
 * Formules TeX d'un texte, avec les mêmes délimiteurs que l'aperçu (MathJax) : $…$ et \(…\) dans la ligne,
 * $$…$$ et \[…\] à part. Logique pure : le dessin est fait par MathJax (utils/exportMath.ts).
 */
export type MathPart = { math: false; text: string } | { math: true; tex: string; display: boolean }

const FORMULA = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$((?:\\\$|[^$])+?)\$/g

export function hasMath(text: string): boolean {
  return text.search(FORMULA) !== -1
}

/** Découpe un texte ; « \$ » reste un signe dollar. */
export function splitMath(text: string): MathPart[] {
  const parts: MathPart[] = []
  let last = 0
  for (const m of text.matchAll(FORMULA)) {
    const at = m.index
    // « \$5 » : dollar échappé, pas une formule
    if (m[0].startsWith('$') && at > 0 && text[at - 1] === '\\') continue
    if (at < last) continue
    if (at > last) parts.push({ math: false, text: text.slice(last, at) })
    const display = m[1] !== undefined || m[2] !== undefined
    parts.push({ math: true, tex: m[1] ?? m[2] ?? m[3] ?? m[4], display })
    last = at + m[0].length
  }
  if (last < text.length) parts.push({ math: false, text: text.slice(last) })
  return parts
}
