/**
 * Catalogue complet d'éléments mathématiques & statistiques (séparé des snippets).
 *
 * Chaque entrée contient des noms simples, des synonymes du quotidien (« en haut », « en bas »,
 * « petit en bas », « ro », « f fantaisie »...) et une description claire pour être retrouvée
 * facilement sans connaître le vocabulaire LaTeX.
 */

export type MathCategory =
  | 'Structures'
  | 'Stats & Probabilités'
  | 'Lettres grecques'
  | 'Fantaisie & Ensembles'
  | 'Opérateurs & Logique'
  | 'Formules Stats'

export const MATH_CATEGORIES: readonly MathCategory[] = [
  'Structures',
  'Stats & Probabilités',
  'Lettres grecques',
  'Fantaisie & Ensembles',
  'Opérateurs & Logique',
  'Formules Stats'
]

export interface MathCatalogItem {
  id: string
  name: string
  preview: string
  category: MathCategory
  keywords: string
  description: string
  /** Modèle TeX brut (pour insertion directe ou parsing en AST dans l'éditeur visuel). */
  tex: string
  /** Gabarit Monaco avec tabstops ($1, $2, $0). */
  snippet: string
  /** True si c'est une structure multi-zones (éditable dans l'éditeur visuel). */
  structured?: boolean
  /** True si formule centrée en bloc ($$...$$) par défaut. */
  display?: boolean
}

const item = (
  id: string,
  name: string,
  preview: string,
  category: MathCategory,
  keywords: string,
  description: string,
  tex: string,
  snippet?: string,
  opts?: { structured?: boolean; display?: boolean }
): MathCatalogItem => ({
  id,
  name,
  preview,
  category,
  keywords,
  description,
  tex,
  snippet: snippet ?? tex,
  structured: opts?.structured,
  display: opts?.display
})

const struct = (
  id: string,
  name: string,
  preview: string,
  keywords: string,
  description: string,
  tex: string,
  snippet: string,
  display = false
): MathCatalogItem =>
  item(id, name, preview, 'Structures', keywords, description, tex, snippet, {
    structured: true,
    display
  })

const FANCY_SPECIAL: Record<string, { name: string; kw: string; desc: string }> = {
  F: {
    name: 'F fantaisie (calligraphique)',
    kw: 'f fantaisie f style f cursif f boucle fonction fourier tribu distribution',
    desc: 'Lettre F très stylisée (fonction, transformée de Fourier, tribu)'
  },
  N: {
    name: 'N fantaisie (Loi normale)',
    kw: 'n fantaisie n style loi normale gaussienne',
    desc: 'Loi normale N(μ, σ²)'
  },
  B: {
    name: 'B fantaisie (Binomiale / Bernoulli)',
    kw: 'b fantaisie loi binomiale bernoulli',
    desc: 'Loi binomiale B(n, p) ou Bernoulli'
  },
  P: {
    name: 'P fantaisie (Poisson / Parties)',
    kw: 'p fantaisie loi poisson ensemble parties',
    desc: 'Loi de Poisson ou ensemble des parties'
  },
  U: {
    name: 'U fantaisie (Loi uniforme)',
    kw: 'u fantaisie loi uniforme univers',
    desc: 'Loi uniforme U([a, b])'
  },
  E: {
    name: 'E fantaisie (Loi exponentielle)',
    kw: 'e fantaisie loi exponentielle',
    desc: 'Loi exponentielle E(λ)'
  },
  L: {
    name: 'L fantaisie (Vraisemblance / Laplace)',
    kw: 'l fantaisie vraisemblance likelihood laplace lagrangien',
    desc: 'Fonction de vraisemblance ou transformée de Laplace'
  },
  C: {
    name: 'C fantaisie (Fonctions continues)',
    kw: 'c fantaisie classe continue courbe',
    desc: 'Ensemble des fonctions continues'
  },
  D: {
    name: 'D fantaisie (Domaine / Dérivation)',
    kw: 'd fantaisie domaine definition',
    desc: 'Domaine de définition'
  },
  A: {
    name: 'A fantaisie (Tribu / Événements)',
    kw: 'a fantaisie tribu algebre evenement',
    desc: 'Tribu ou famille d’événements'
  },
  G: {
    name: 'G fantaisie (Graphe / Loi Gamma)',
    kw: 'g fantaisie graphe gamma',
    desc: 'Graphe ou famille stylisée'
  },
  H: {
    name: 'H fantaisie (Hilbert / Hypothèse)',
    kw: 'h fantaisie hilbert entropie',
    desc: 'Espace ou entropie stylisée'
  }
}

const CALLI_GLYPHS: Record<string, string> = {
  A: '𝒜',
  B: 'ℬ',
  C: '𝒞',
  D: '𝒟',
  E: 'ℰ',
  F: 'ℱ',
  G: '𝒢',
  H: 'ℋ',
  I: 'ℐ',
  J: '𝒥',
  K: '𝒦',
  L: 'ℒ',
  M: 'ℳ',
  N: '𝒩',
  O: '𝒪',
  P: '𝒫',
  Q: '𝒬',
  R: 'ℛ',
  S: '𝒮',
  T: '𝒯',
  U: '𝒰',
  V: '𝒱',
  W: '𝒲',
  X: '𝒳',
  Y: '𝒴',
  Z: '𝒵'
}

const SCRIPT_EXTRA: MathCatalogItem[] = [
  item(
    'mathscr-f',
    'F script ultra-fantaisie (cursive)',
    'ℱ',
    'Fantaisie & Ensembles',
    'f fantaisie beaucoup de fantaisie f script f cursif f boucle f anglais fonction',
    'F cursif encore plus orné (\\mathscr{F})',
    '\\mathscr{F}'
  ),
  item(
    'mathfrak-f',
    'F gothique (Fraktur)',
    '𝔉',
    'Fantaisie & Ensembles',
    'f fantaisie f gothique fraktur',
    'F style gothique (\\mathfrak{F})',
    '\\mathfrak{F}'
  ),
  item(
    'mathscr-l',
    'L script ultra-fantaisie',
    'ℒ',
    'Fantaisie & Ensembles',
    'l fantaisie l script cursif vraisemblance',
    'L cursif orné (\\mathscr{L})',
    '\\mathscr{L}'
  ),
  item(
    'mathscr-p',
    'P script ultra-fantaisie (parties)',
    '𝒫',
    'Fantaisie & Ensembles',
    'p fantaisie p script cursif parties',
    'P cursif orné (\\mathscr{P})',
    '\\mathscr{P}'
  ),
  item(
    'mathscr-b',
    'B script ultra-fantaisie (Boréliens)',
    'ℬ',
    'Fantaisie & Ensembles',
    'b fantaisie b script borelien',
    'B cursif orné (\\mathscr{B})',
    '\\mathscr{B}'
  ),
  item(
    'mathscr-e',
    'E script ultra-fantaisie',
    'ℰ',
    'Fantaisie & Ensembles',
    'e fantaisie e script cursif',
    'E cursif orné (\\mathscr{E})',
    '\\mathscr{E}'
  ),
  item(
    'mathscr-n',
    'N script ultra-fantaisie',
    '𝒩',
    'Fantaisie & Ensembles',
    'n fantaisie n script normale',
    'N cursif orné (\\mathscr{N})',
    '\\mathscr{N}'
  )
]

const CALLIGRAPHIC_ALPHABET: MathCatalogItem[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  .split('')
  .map((ch) => {
    const sp = FANCY_SPECIAL[ch]
    const glyph = CALLI_GLYPHS[ch] || ch
    return item(
      `cal-${ch.toLowerCase()}`,
      sp ? sp.name : `${ch} fantaisie (calligraphique)`,
      glyph,
      'Fantaisie & Ensembles',
      sp
        ? sp.kw
        : `${ch.toLowerCase()} fantaisie ${ch.toLowerCase()} style calligraphique cursif lettre`,
      sp ? sp.desc : `Lettre ${ch} calligraphique stylisée (\\mathcal{${ch}})`,
      `\\mathcal{${ch}}`
    )
  })

export const MATH_CATALOG: MathCatalogItem[] = [
  // ==================== 1. STRUCTURES MULTI-ZONES ====================
  struct(
    'frac',
    'Barre de fraction / division (haut / bas)',
    'a⁄b',
    'fraction barre horizontale barre de fraction barre de division division diviser sur haut et bas numerateur denominateur trait',
    'Barre horizontale de division : écrire en haut (numérateur) puis automatiquement en bas (dénominateur)',
    '\\frac{}{}',
    '\\frac{${1:a}}{${2:b}}'
  ),
  struct(
    'tfrac',
    'Petite fraction en ligne',
    '½',
    'petite fraction inline sur division haut bas',
    'Fraction compacte intégrée dans une phrase',
    '\\tfrac{}{}',
    '\\tfrac{${1:a}}{${2:b}}'
  ),
  struct(
    'sum',
    'Somme ∑ (haut et bas)',
    '∑',
    'somme sigma majuscule addition total haut et bas bornes i=1 n serie',
    'Symbole somme : remplir la borne du haut, puis la borne du bas, puis l’expression',
    '\\sum_{i=1}^{n} x_i',
    '\\sum_{${2:i=1}}^{${1:n}} ${3:x_i}'
  ),
  struct(
    'prod',
    'Produit ∏ (haut et bas)',
    '∏',
    'produit pi majuscule multiplication haut et bas bornes i=1 n',
    'Symbole produit : remplir en haut, en bas, puis le terme',
    '\\prod_{i=1}^{n} x_i',
    '\\prod_{${2:i=1}}^{${1:n}} ${3:x_i}'
  ),
  struct(
    'int',
    'Intégrale ∫ (haut et bas)',
    '∫',
    'integrale primitive aire courbe haut et bas bornes a b dx',
    'Intégrale définie avec bornes en haut et en bas',
    '\\int_{a}^{b} f(x)\\,dx',
    '\\int_{${2:a}}^{${1:b}} ${3:f(x)\\,dx}'
  ),
  struct(
    'lim',
    'Limite (lim en bas)',
    'lim',
    'limite tend vers infini en bas sous lim',
    'Limite avec condition en dessous (ex. x → +∞)',
    '\\lim_{x \\to \\infty} f(x)',
    '\\lim_{${1:x \\to \\infty}} ${2:f(x)}'
  ),
  struct(
    'sup',
    'Puissance / Exposant (en haut)',
    'xⁿ',
    'puissance exposant en haut en haut a droite carre cube x^n y^a n importe quoi en puissance',
    'Mettre n’importe quelle lettre ou expression en puissance (exposant en haut à droite)',
    'x^{n}',
    '${1:x}^{${2:n}}'
  ),
  struct(
    'sub',
    'Indice (en bas)',
    'xₙ',
    'indice en bas petit en bas sous la lettre x_i u_n subscript rang',
    'Écrire n’importe quoi en indice (petit texte en bas à droite)',
    'x_{i}',
    '${1:x}_{${2:i}}'
  ),
  struct(
    'subsup',
    'Indice et puissance ensemble',
    'xᵢⁿ',
    'indice et puissance en haut et en bas exposant sous et sur',
    'Base avec à la fois une puissance en haut et un indice en bas',
    'x_{i}^{2}',
    '${1:x}_{${2:i}}^{${3:2}}'
  ),
  struct(
    'bar',
    'Barre au-dessus (x̄, ā, b̄)',
    'x̄',
    'barre au dessus x barre a barre b barre moyenne trait au dessus surligne complementaire contraire',
    'Ajoute une barre au-dessus d’une lettre ou d’un groupe (moyenne x̄, événement contraire)',
    '\\bar{x}',
    '\\bar{${1:x}}'
  ),
  struct(
    'overline',
    'Grande barre au-dessus',
    'AB̄',
    'grande barre trait long au dessus plusieurs lettres segment moyenne',
    'Barre longue au-dessus de plusieurs lettres ou d’une expression',
    '\\overline{AB}',
    '\\overline{${1:AB}}'
  ),
  struct(
    'hat',
    'Chapeau (p̂, ŷ)',
    'p̂',
    'chapeau circonflexe estimateur p chapeau y chapeau regression',
    'Accent chapeau au-dessus (estimateur statistique p̂, valeur prédite ŷ)',
    '\\hat{p}',
    '\\hat{${1:p}}'
  ),
  struct(
    'vec',
    'Vecteur (flèche au-dessus)',
    'u⃗',
    'vecteur fleche au dessus u v ab',
    'Flèche de vecteur au-dessus d’une lettre ou de deux points',
    '\\vec{u}',
    '\\vec{${1:u}}'
  ),
  struct(
    'tilde',
    'Tilde au-dessus (x̃)',
    'x̃',
    'tilde vague au dessus mediane estimateur',
    'Vague (tilde) au-dessus d’un symbole',
    '\\tilde{x}',
    '\\tilde{${1:x}}'
  ),
  struct(
    'sqrt',
    'Racine carrée √',
    '√x',
    'racine carree radical',
    'Racine carrée autour d’une expression',
    '\\sqrt{x}',
    '\\sqrt{${1:x}}'
  ),
  struct(
    'nthroot',
    'Racine n-ième ⁿ√',
    'ⁿ√x',
    'racine nieme racine cubique indice radical',
    'Racine avec degré personnalisable (ex. racine cubique)',
    '\\sqrt[n]{x}',
    '\\sqrt[${1:n}]{${2:x}}'
  ),
  struct(
    'abs',
    'Valeur absolue |x|',
    '|x|',
    'valeur absolue barres verticales module cardinal',
    'Barres verticales adaptatives |…|',
    '\\left|x\\right|',
    '\\left|${1:x}\\right|'
  ),
  struct(
    'norm',
    'Norme ‖x‖',
    '‖x‖',
    'norme double barre longueur vecteur',
    'Double barre de norme ‖…‖',
    '\\left\\|x\\right\\|',
    '\\left\\|${1:x}\\right\\|'
  ),
  struct(
    'parens',
    'Grandes parenthèses (…)',
    '(…)',
    'grandes parentheses adaptatives autour fraction',
    'Parenthèses qui s’adaptent automatiquement à la hauteur du contenu',
    '\\left(x\\right)',
    '\\left(${1:x}\\right)'
  ),
  struct(
    'brackets',
    'Grands crochets […]',
    '[…]',
    'grands crochets adaptatifs autour fraction intervalle',
    'Crochets qui s’adaptent automatiquement à la hauteur du contenu',
    '\\left[x\\right]',
    '\\left[${1:x}\\right]'
  ),
  struct(
    'braces',
    'Grandes accolades {…}',
    '{…}',
    'grandes accolades adaptatives ensemble autour fraction',
    'Accolades qui s’adaptent automatiquement à la hauteur du contenu',
    '\\left\\{x\\right\\}',
    '\\left\\{${1:x}\\right\\}'
  ),
  struct(
    'binom',
    'Combinaison (k parmi n)',
    '(ⁿₖ)',
    'combinaison parmi coefficient binomial proba choix',
    'Coefficient binomial « k parmi n » (haut et bas dans des parenthèses)',
    '\\binom{n}{k}',
    '\\binom{${1:n}}{${2:k}}'
  ),
  struct(
    'cases',
    'Système / Accolade à 2 lignes',
    '{⋯',
    'systeme accolade deux lignes cas morceau fonction',
    'Système d’équations ou fonction définie par cas',
    '\\begin{cases} x = 1 \\\\ y = 2 \\end{cases}',
    '\\begin{cases} ${1:x = 1} \\\\\\\\ ${2:y = 2} \\end{cases}',
    true
  ),
  struct(
    'pmatrix',
    'Matrice 2×2 (parenthèses)',
    '(⋮)',
    'matrice tableau vecteur colonne 2x2',
    'Matrice 2×2 entre grandes parenthèses',
    '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',
    '\\begin{pmatrix} ${1:a} & ${2:b} \\\\\\\\ ${3:c} & ${4:d} \\end{pmatrix}',
    true
  ),

  // ==================== 2. STATS & PROBABILITÉS ====================
  item(
    'sigma',
    'Sigma minuscule σ (écart-type)',
    'σ',
    'Stats & Probabilités',
    'sigma ecart type ecart-type dispersion stats',
    'Symbole de l’écart-type (population)',
    '\\sigma'
  ),
  item(
    'sigma2',
    'Variance σ²',
    'σ²',
    'Stats & Probabilités',
    'variance sigma carre ecart type au carre dispersion',
    'Variance de la population (σ²)',
    '\\sigma^{2}'
  ),
  item(
    'mu',
    'Mu μ (moyenne / espérance)',
    'μ',
    'Stats & Probabilités',
    'mu moyenne esperance population stats',
    'Moyenne théorique d’une population (μ)',
    '\\mu'
  ),
  item(
    'xbar',
    'x̄ (moyenne empirique)',
    'x̄',
    'Stats & Probabilités',
    'x barre moyenne echantillon empirique',
    'Moyenne observée sur un échantillon',
    '\\bar{x}'
  ),
  item(
    'phat',
    'p̂ (proportion estimée)',
    'p̂',
    'Stats & Probabilités',
    'p chapeau frequence proportion estimee',
    'Estimateur d’une proportion',
    '\\hat{p}'
  ),
  item(
    'rho',
    'Rhô ρ (corrélation / densité)',
    'ρ',
    'Stats & Probabilités',
    'rho ro correlation spearman pearson masse volumique',
    'Coefficient de corrélation théorique (ρ)',
    '\\rho'
  ),
  item(
    'chi2',
    'Khi-deux χ²',
    'χ²',
    'Stats & Probabilités',
    'khi deux chi deux chi2 test ajustement independance',
    'Statistique du test du khi-deux (χ²)',
    '\\chi^{2}'
  ),
  item(
    'phi-upper',
    'Phi majuscule Φ (répartition normale)',
    'Φ',
    'Stats & Probabilités',
    'phi majuscule fonction repartition loi normale centree reduite',
    'Fonction de répartition de la loi normale N(0,1)',
    '\\Phi'
  ),
  item(
    'proba',
    'Probabilité ℙ(…)',
    'ℙ(A)',
    'Stats & Probabilités',
    'probabilite proba p double barre evenement',
    'Probabilité d’un événement',
    '\\mathbb{P}\\left(A\\right)',
    '\\mathbb{P}\\left(${1:A}\\right)'
  ),
  item(
    'expectation',
    'Espérance 𝔼[…]',
    '𝔼[X]',
    'Stats & Probabilités',
    'esperance moyenne theorique e double barre',
    'Espérance mathématique d’une variable aléatoire',
    '\\mathbb{E}\\left[X\\right]',
    '\\mathbb{E}\\left[${1:X}\\right]'
  ),
  item(
    'variance-op',
    'Variance 𝕍(…)',
    '𝕍(X)',
    'Stats & Probabilités',
    'variance v double barre dispersion',
    'Variance d’une variable aléatoire',
    '\\mathbb{V}\\left(X\\right)',
    '\\mathbb{V}\\left(${1:X}\\right)'
  ),
  item(
    'cov',
    'Covariance Cov(X, Y)',
    'Cov',
    'Stats & Probabilités',
    'covariance cov liaison deux variables',
    'Covariance entre deux variables X et Y',
    '\\text{Cov}(X, Y)',
    '\\text{Cov}(${1:X}, ${2:Y})'
  ),
  item(
    'corr-op',
    'Corrélation Corr(X, Y)',
    'Corr',
    'Stats & Probabilités',
    'correlation corr r pearson',
    'Coefficient de corrélation linéaire',
    '\\text{Corr}(X, Y)',
    '\\text{Corr}(${1:X}, ${2:Y})'
  ),
  item(
    'h0',
    'Hypothèse nulle H₀',
    'H₀',
    'Stats & Probabilités',
    'hypothese nulle h0 test statistique',
    'Hypothèse nulle d’un test d’hypothèse',
    'H_{0}'
  ),
  item(
    'h1',
    'Hypothèse alternative H₁',
    'H₁',
    'Stats & Probabilités',
    'hypothese alternative h1 test statistique',
    'Hypothèse alternative d’un test d’hypothèse',
    'H_{1}'
  ),
  item(
    'fact',
    'Factorielle n!',
    'n!',
    'Stats & Probabilités',
    'factorielle point exclamation combinatoire',
    'Produit des entiers de 1 à n',
    'n!',
    '${1:n}!'
  ),

  // ==================== 3. LETTRES GRECQUES ====================
  item(
    'pi',
    'Pi (π)',
    'π',
    'Lettres grecques',
    'pi 3.14 cercle constante',
    'Constante π ≈ 3,14159',
    '\\pi'
  ),
  item(
    'alpha',
    'Alpha (α)',
    'α',
    'Lettres grecques',
    'alpha seuil risque erreur premiere espece',
    'Alpha (seuil de significativité α)',
    '\\alpha'
  ),
  item(
    'beta',
    'Bêta (β)',
    'β',
    'Lettres grecques',
    'beta risque deuxieme espece coefficient',
    'Bêta (coefficient ou erreur de 2ᵉ espèce)',
    '\\beta'
  ),
  item(
    'gamma',
    'Gamma (γ)',
    'γ',
    'Lettres grecques',
    'gamma',
    'Lettre grecque gamma minuscule',
    '\\gamma'
  ),
  item(
    'gamma-upper',
    'Gamma majuscule (Γ)',
    'Γ',
    'Lettres grecques',
    'gamma majuscule fonction gamma',
    'Lettre grecque Gamma majuscule',
    '\\Gamma'
  ),
  item(
    'delta',
    'Delta minuscule (δ)',
    'δ',
    'Lettres grecques',
    'delta minuscule petit ecart dirac',
    'Delta minuscule',
    '\\delta'
  ),
  item(
    'delta-upper',
    'Delta majuscule (Δ)',
    'Δ',
    'Lettres grecques',
    'delta majuscule variation ecart discriminant triangle',
    'Variation Δ ou discriminant',
    '\\Delta'
  ),
  item(
    'varepsilon',
    'Epsilon (ε)',
    'ε',
    'Lettres grecques',
    'epsilon erreur bruit residu petit',
    'Terme d’erreur / résidu (ε)',
    '\\varepsilon'
  ),
  item('zeta', 'Zêta (ζ)', 'ζ', 'Lettres grecques', 'zeta', 'Lettre grecque zêta', '\\zeta'),
  item('eta', 'Êta (η)', 'η', 'Lettres grecques', 'eta', 'Lettre grecque êta', '\\eta'),
  item(
    'theta',
    'Thêta (θ)',
    'θ',
    'Lettres grecques',
    'theta angle parametre inconnu',
    'Paramètre inconnu ou angle (θ)',
    '\\theta'
  ),
  item(
    'theta-upper',
    'Thêta majuscule (Θ)',
    'Θ',
    'Lettres grecques',
    'theta majuscule',
    'Thêta majuscule',
    '\\Theta'
  ),
  item(
    'kappa',
    'Kappa (κ)',
    'κ',
    'Lettres grecques',
    'kappa cohen concordance',
    'Kappa (indice de concordance)',
    '\\kappa'
  ),
  item(
    'lambda',
    'Lambda (λ)',
    'λ',
    'Lettres grecques',
    'lambda poisson valeur propre taux',
    'Paramètre loi de Poisson ou valeur propre',
    '\\lambda'
  ),
  item(
    'nu',
    'Nu (ν)',
    'ν',
    'Lettres grecques',
    'nu degres liberte ddl',
    'Degrés de liberté (ν)',
    '\\nu'
  ),
  item('xi', 'Xi (ξ)', 'ξ', 'Lettres grecques', 'xi', 'Lettre grecque xi', '\\xi'),
  item(
    'sigma-upper',
    'Sigma majuscule (Σ)',
    'Σ',
    'Lettres grecques',
    'sigma majuscule somme matrice covariance',
    'Sigma majuscule (matrice de covariance / somme)',
    '\\Sigma'
  ),
  item(
    'tau',
    'Tau (τ)',
    'τ',
    'Lettres grecques',
    'tau kendall constante temps',
    'Tau de Kendall ou constante',
    '\\tau'
  ),
  item(
    'varphi',
    'Phi (φ)',
    'φ',
    'Lettres grecques',
    'phi densite normale nombre or',
    'Densité normale ou fonction φ',
    '\\varphi'
  ),
  item('psi', 'Psi (ψ)', 'ψ', 'Lettres grecques', 'psi', 'Lettre grecque psi', '\\psi'),
  item(
    'omega',
    'Oméga minuscule (ω)',
    'ω',
    'Lettres grecques',
    'omega issu evenement elementaire',
    'Événement élémentaire ω',
    '\\omega'
  ),
  item(
    'omega-upper',
    'Oméga majuscule (Ω)',
    'Ω',
    'Lettres grecques',
    'omega majuscule univers proba ohm',
    'Univers des possibles Ω',
    '\\Omega'
  ),

  // ==================== 4. FANTAISIE & ENSEMBLES ====================
  item(
    'bb-r',
    'Réels ℝ',
    'ℝ',
    'Fantaisie & Ensembles',
    'r double barre reels nombres',
    'Ensemble des nombres réels',
    '\\mathbb{R}'
  ),
  item(
    'bb-n',
    'Entiers naturels ℕ',
    'ℕ',
    'Fantaisie & Ensembles',
    'n double barre entiers naturels',
    'Entiers naturels {0, 1, 2, …}',
    '\\mathbb{N}'
  ),
  item(
    'bb-z',
    'Entiers relatifs ℤ',
    'ℤ',
    'Fantaisie & Ensembles',
    'z double barre entiers relatifs',
    'Entiers relatifs {…, -1, 0, 1, …}',
    '\\mathbb{Z}'
  ),
  item(
    'bb-q',
    'Rationnels ℚ',
    'ℚ',
    'Fantaisie & Ensembles',
    'q double barre rationnels fractions',
    'Nombres rationnels',
    '\\mathbb{Q}'
  ),
  item(
    'bb-c',
    'Complexes ℂ',
    'ℂ',
    'Fantaisie & Ensembles',
    'c double barre complexes',
    'Nombres complexes',
    '\\mathbb{C}'
  ),
  item(
    'bb-p',
    'Probabilité ℙ',
    'ℙ',
    'Fantaisie & Ensembles',
    'p double barre probabilite',
    'Mesure de probabilité ℙ',
    '\\mathbb{P}'
  ),
  item(
    'bb-e',
    'Espérance 𝔼',
    '𝔼',
    'Fantaisie & Ensembles',
    'e double barre esperance',
    'Opérateur espérance 𝔼',
    '\\mathbb{E}'
  ),
  item(
    'bb-v',
    'Variance 𝕍',
    '𝕍',
    'Fantaisie & Ensembles',
    'v double barre variance',
    'Opérateur variance 𝕍',
    '\\mathbb{V}'
  ),
  item(
    'bb-1',
    'Indicatrice 𝟙',
    '𝟙',
    'Fantaisie & Ensembles',
    'indicatrice 1 double barre',
    'Fonction indicatrice',
    '\\mathbb{1}'
  ),
  ...SCRIPT_EXTRA,
  ...CALLIGRAPHIC_ALPHABET,

  // ==================== 5. OPÉRATEURS & LOGIQUE ====================
  item(
    'approx',
    'Environ égal ≈',
    '≈',
    'Opérateurs & Logique',
    'environ presque egal arrondi approximatif',
    'Approximativement égal',
    '\\approx'
  ),
  item(
    'neq',
    'Différent de ≠',
    '≠',
    'Opérateurs & Logique',
    'different pas egal inegalite barre',
    'Différent de',
    '\\neq'
  ),
  item(
    'leq',
    'Inférieur ou égal ≤',
    '≤',
    'Opérateurs & Logique',
    'inferieur ou egal plus petit ou egal <=',
    'Inférieur ou égal',
    '\\leq'
  ),
  item(
    'geq',
    'Supérieur ou égal ≥',
    '≥',
    'Opérateurs & Logique',
    'superieur ou egal plus grand ou egal >=',
    'Supérieur ou égal',
    '\\geq'
  ),
  item(
    'equiv',
    'Équivalent / Congru ≡',
    '≡',
    'Opérateurs & Logique',
    'equivalent identique congru trois barres',
    'Équivalent ou congru modulo',
    '\\equiv'
  ),
  item(
    'div',
    'Divisé par ÷',
    '÷',
    'Opérateurs & Logique',
    'divise division barre de division obelus quotient',
    'Symbole de division ÷',
    '\\div'
  ),
  item(
    'slash',
    'Barre oblique / (division en ligne)',
    '/',
    'Opérateurs & Logique',
    'barre oblique slash division barre de division sur quotient',
    'Barre de division oblique /',
    '/'
  ),
  item(
    'mid',
    'Barre verticale | (divise / sachant que)',
    '|',
    'Opérateurs & Logique',
    'barre verticale divise sachant que tel que barre de division',
    'Barre verticale « divise » ou « sachant que »',
    '\\mid'
  ),
  item(
    'nmid',
    'Ne divise pas ∤',
    '∤',
    'Opérateurs & Logique',
    'ne divise pas barre verticale barree divisibilite',
    'Ne divise pas',
    '\\nmid'
  ),
  item(
    'setminus',
    'Privé de ∖ (barre oblique inversée)',
    '∖',
    'Opérateurs & Logique',
    'prive de difference ensemble barre oblique antislash',
    'Différence d’ensembles A ∖ B',
    '\\setminus'
  ),
  struct(
    'eval',
    'Barre d’évaluation |ₐᵇ',
    '|ₐᵇ',
    'barre verticale evaluation primitive integrale bornes crochet',
    'Barre d’évaluation entre deux bornes (intégrale / primitive)',
    '\\left.\\right|_{}^{}',
    '\\left.${1:F(x)}\\right|_{${2:a}}^{${3:b}}'
  ),
  item(
    'pm',
    'Plus ou moins ±',
    '±',
    'Opérateurs & Logique',
    'plus ou moins marge erreur intervalle',
    'Plus ou moins (ex. intervalle de confiance)',
    '\\pm'
  ),
  item(
    'times',
    'Multiplier ×',
    '×',
    'Opérateurs & Logique',
    'multiplier multiplication fois croix produit *',
    'Signe de multiplication ×',
    '\\times'
  ),
  item(
    'cdot',
    'Point de multiplication ·',
    '·',
    'Opérateurs & Logique',
    'point multiplication produit scalaire',
    'Multiplication par un point centré',
    '\\cdot'
  ),
  item(
    'infty',
    'Infini ∞',
    '∞',
    'Opérateurs & Logique',
    'infini huit couche sans fin',
    'Symbole infini ∞',
    '\\infty'
  ),
  item(
    'propto',
    'Proportionnel à ∝',
    '∝',
    'Opérateurs & Logique',
    'proportionnel',
    'Proportionnel à',
    '\\propto'
  ),
  item(
    'in',
    'Appartient à ∈',
    '∈',
    'Opérateurs & Logique',
    'appartient dans element ensemble',
    'Appartient à un ensemble',
    '\\in'
  ),
  item(
    'notin',
    'N’appartient pas ∉',
    '∉',
    'Opérateurs & Logique',
    'appartient pas hors ensemble',
    'N’appartient pas à',
    '\\notin'
  ),
  item(
    'subset',
    'Inclus dans ⊂',
    '⊂',
    'Opérateurs & Logique',
    'inclus sous ensemble',
    'Sous-ensemble strict',
    '\\subset'
  ),
  item(
    'subseteq',
    'Inclus ou égal ⊆',
    '⊆',
    'Opérateurs & Logique',
    'inclus ou egal sous ensemble',
    'Sous-ensemble',
    '\\subseteq'
  ),
  item(
    'cup',
    'Union ∪',
    '∪',
    'Opérateurs & Logique',
    'union ou reunion ensembles',
    'Union de deux ensembles',
    '\\cup'
  ),
  item(
    'cap',
    'Intersection ∩',
    '∩',
    'Opérateurs & Logique',
    'intersection et commun ensembles',
    'Intersection de deux ensembles',
    '\\cap'
  ),
  item(
    'emptyset',
    'Ensemble vide ∅',
    '∅',
    'Opérateurs & Logique',
    'ensemble vide rien nul',
    'Ensemble vide ∅',
    '\\emptyset'
  ),
  item(
    'forall',
    'Pour tout ∀',
    '∀',
    'Opérateurs & Logique',
    'pour tout quel que soit quantificateur',
    'Quantificateur universel (pour tout)',
    '\\forall'
  ),
  item(
    'exists',
    'Il existe ∃',
    '∃',
    'Opérateurs & Logique',
    'il existe au moins un quantificateur',
    'Quantificateur existentiel (il existe)',
    '\\exists'
  ),
  item(
    'implies',
    'Implique ⇒',
    '⇒',
    'Opérateurs & Logique',
    'implique donc entraine double fleche',
    'Implication logique',
    '\\implies'
  ),
  item(
    'iff',
    'Équivaut à ⇔',
    '⇔',
    'Opérateurs & Logique',
    'equivaut si et seulement si ssi double fleche',
    'Équivalence logique (si et seulement si)',
    '\\iff'
  ),
  item(
    'to',
    'Tend vers / Flèche →',
    '→',
    'Opérateurs & Logique',
    'tend vers fleche droite',
    'Flèche simple (tend vers, fonction)',
    '\\to'
  ),
  item(
    'mapsto',
    'Associe ↦',
    '↦',
    'Opérateurs & Logique',
    'associe envoie sur fonction',
    'Image d’un élément par une fonction',
    '\\mapsto'
  ),
  item(
    'partial',
    'Dérivée partielle ∂',
    '∂',
    'Opérateurs & Logique',
    'derivee partielle d rond',
    'Dérivée partielle ∂',
    '\\partial'
  ),
  item(
    'nabla',
    'Gradient ∇',
    '∇',
    'Opérateurs & Logique',
    'nabla gradient',
    'Opérateur gradient ∇',
    '\\nabla'
  ),
  item(
    'perp',
    'Perpendiculaire / Indépendant ⊥',
    '⊥',
    'Opérateurs & Logique',
    'perpendiculaire orthogonal independant',
    'Orthogonal ou indépendant',
    '\\perp'
  ),

  // ==================== 6. FORMULES STATS PRÊTES À REMPLIR ====================
  item(
    'formula-mean',
    'Moyenne arithmétique',
    'x̄ = ∑/n',
    'Formules Stats',
    'moyenne arithmetique formule somme divise par n',
    'Moyenne empirique x̄ = (1/n) ∑ xᵢ',
    '\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_{i}',
    '\\bar{x} = \\frac{1}{${1:n}} \\sum_{i=1}^{${1:n}} ${2:x_i}',
    { display: true }
  ),
  item(
    'formula-variance',
    'Variance empirique',
    'σ² = ∑(xᵢ−x̄)²/n',
    'Formules Stats',
    'variance formule ecart carre moyenne',
    'Variance d’une série statistique',
    '\\sigma^{2} = \\frac{1}{n} \\sum_{i=1}^{n} \\left(x_{i} - \\bar{x}\\right)^{2}',
    '\\sigma^{2} = \\frac{1}{${1:n}} \\sum_{i=1}^{${1:n}} \\left(${2:x_i} - \\bar{x}\\right)^{2}',
    { display: true }
  ),
  item(
    'formula-std',
    'Écart-type',
    'σ = √(∑/n)',
    'Formules Stats',
    'ecart type formule racine variance',
    'Écart-type : racine carrée de la variance',
    '\\sigma = \\sqrt{\\frac{1}{n} \\sum_{i=1}^{n} \\left(x_{i} - \\bar{x}\\right)^{2}}',
    '\\sigma = \\sqrt{\\frac{1}{${1:n}} \\sum_{i=1}^{${1:n}} \\left(${2:x_i} - \\bar{x}\\right)^{2}}',
    { display: true }
  ),
  item(
    'formula-cov',
    'Covariance',
    'Cov(X,Y)',
    'Formules Stats',
    'covariance formule deux variables moyenne',
    'Covariance entre X et Y',
    '\\text{Cov}(X, Y) = \\frac{1}{n} \\sum_{i=1}^{n} \\left(x_{i} - \\bar{x}\\right)\\left(y_{i} - \\bar{y}\\right)',
    '\\text{Cov}(X, Y) = \\frac{1}{${1:n}} \\sum_{i=1}^{${1:n}} \\left(x_{i} - \\bar{x}\\right)\\left(y_{i} - \\bar{y}\\right)',
    { display: true }
  ),
  item(
    'formula-corr',
    'Coefficient de corrélation (r)',
    'r = Cov / σₓσᵧ',
    'Formules Stats',
    'correlation pearson r formule covariance ecart type',
    'Coefficient de corrélation linéaire de Pearson',
    'r = \\frac{\\text{Cov}(X, Y)}{\\sigma_{X}\\,\\sigma_{Y}}',
    'r = \\frac{\\text{Cov}(X, Y)}{\\sigma_{${1:X}}\\,\\sigma_{${2:Y}}}',
    { display: true }
  ),
  item(
    'formula-zscore',
    'Variable centrée réduite (Z)',
    'Z = (X−μ)/σ',
    'Formules Stats',
    'centree reduite z score loi normale standardisation',
    'Standardisation Z = (X − μ) / σ',
    'Z = \\frac{X - \\mu}{\\sigma}',
    'Z = \\frac{${1:X} - ${2:\\mu}}{${3:\\sigma}}'
  ),
  item(
    'formula-binomial',
    'Loi binomiale ℙ(X = k)',
    'ℙ(X=k)',
    'Formules Stats',
    'loi binomiale probabilite k parmi n bernoulli',
    'Probabilité d’obtenir k succès sur n essais',
    '\\mathbb{P}(X = k) = \\binom{n}{k} p^{k} (1 - p)^{n - k}',
    '\\mathbb{P}(X = ${1:k}) = \\binom{${2:n}}{${1:k}} ${3:p}^{${1:k}} (1 - ${3:p})^{${2:n} - ${1:k}}',
    { display: true }
  ),
  item(
    'formula-bayes',
    'Formule de Bayes',
    'ℙ(A|B)',
    'Formules Stats',
    'bayes probabilite conditionnelle sachant',
    'Probabilité conditionnelle inverse ℙ(A|B)',
    '\\mathbb{P}(A \\mid B) = \\frac{\\mathbb{P}(B \\mid A)\\,\\mathbb{P}(A)}{\\mathbb{P}(B)}',
    '\\mathbb{P}(${1:A} \\mid ${2:B}) = \\frac{\\mathbb{P}(${2:B} \\mid ${1:A})\\,\\mathbb{P}(${1:A})}{\\mathbb{P}(${2:B})}',
    { display: true }
  ),
  item(
    'formula-ic',
    'Intervalle de confiance (moyenne)',
    'x̄ ± z·σ/√n',
    'Formules Stats',
    'intervalle confiance ic marge erreur estimation',
    'Intervalle de confiance autour de la moyenne',
    '\\left[\\bar{x} - z_{\\alpha/2}\\frac{\\sigma}{\\sqrt{n}} \\;;\\; \\bar{x} + z_{\\alpha/2}\\frac{\\sigma}{\\sqrt{n}}\\right]',
    '\\left[\\bar{x} - ${1:z_{\\alpha/2}}\\frac{${2:\\sigma}}{\\sqrt{${3:n}}} \\;;\\; \\bar{x} + ${1:z_{\\alpha/2}}\\frac{${2:\\sigma}}{\\sqrt{${3:n}}}\\right]',
    { display: true }
  )
]

/**
 * Recherche tolérante sans accents, autonome (sans import externe : injectable via toString() dans l'iframe).
 */
export function searchMathItems(
  items: MathCatalogItem[],
  query: string,
  category?: string
): MathCatalogItem[] {
  const plain = (s: string): string =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  const scoped =
    category && category !== 'Tout' ? items.filter((i) => i.category === category) : items
  const q = plain(query).trim()
  if (!q) return scoped
  const tokens = q.split(/\s+/).filter(Boolean)
  const scored: Array<{ item: MathCatalogItem; score: number }> = []
  for (let idx = 0; idx < scoped.length; idx++) {
    const it = scoped[idx]
    const nameP = plain(it.name)
    const kwP = plain(it.keywords)
    const descP = plain(it.description)
    const texP = plain(it.tex)
    const hay = nameP + ' ' + kwP + ' ' + descP + ' ' + texP + ' ' + plain(it.preview)
    let allMatch = true
    for (let t = 0; t < tokens.length; t++) {
      if (hay.indexOf(tokens[t]) === -1) {
        allMatch = false
        break
      }
    }
    if (!allMatch) continue
    let score = 1
    if (nameP.indexOf(q) === 0) score += 20
    else if (nameP.indexOf(q) !== -1) score += 10
    if (kwP.indexOf(q) !== -1) score += 8
    // Bonus quand un mot-clé exact correspond (ex: "indice", "puissance", "ro")
    const kwWords = kwP.split(/\s+/)
    for (let t = 0; t < tokens.length; t++) {
      if (kwWords.indexOf(tokens[t]) !== -1) score += 6
    }
    if (it.structured) score += 2
    scored.push({ item: it, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.map((s) => s.item)
}

export function searchMathCatalog(query: string, category?: string): MathCatalogItem[] {
  return searchMathItems(MATH_CATALOG, query, category)
}

export function findMathItem(id: string): MathCatalogItem | undefined {
  return MATH_CATALOG.find((i) => i.id === id)
}
