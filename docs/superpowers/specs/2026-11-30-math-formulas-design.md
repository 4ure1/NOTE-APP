# Spec — Chantier 1 : Éditeur visuel de formules, Catalogue Maths/Stats, Raccourci & Barres

**Date :** 2026-11-30  
**Projet :** NOTE-APP (`C:\dev\note-app`)  
**Périmètre :** Chantier 1 (Formules mathématiques & statistiques interactives, catalogue dédié avec recherche sans jargon, raccourci `Ctrl+Maj+M`, barre de mise en forme & barre d’insertion).  
*(Le Chantier 2 — Graphiques statistiques automatiques — fera l’objet d’une spec distincte après achèvement du Chantier 1.)*

---

## 1. Objectifs et critères de réussite

1. **Saisie visuelle guidée sans connaître LaTeX** :
   - Pouvoir écrire des fractions (numérateur en haut, dénominateur en bas), sommes $\sum$, produits $\prod$, intégrales $\int$ (bornes haut et bas + expression), limites, puissances/exposants, indices, lettres barrées ($\bar{x}, \overline{AB}$), chapeaux ($\hat{p}$), vecteurs ($\vec{u}$), racines, valeurs absolues, coefficients binomiaux $\binom{n}{k}$, matrices et systèmes.
   - **Navigation haut ↔ bas** : à l’insertion d’une structure à plusieurs zones, le curseur démarre dans la première zone logique (ex. en haut pour une fraction ou une somme). `Tab`, `Entrée` ou `↓` envoie automatiquement à la case suivante (ex. en bas, puis à droite pour une somme) ; `Maj+Tab`, `↑` ou un clic revient modifier n’importe quelle case déjà remplie. `Échap` ou un clic extérieur valide la formule.
   - **Imbrication** : pouvoir insérer un indice, une puissance, une barre, un symbole grec ou une sous-fraction à l’intérieur d’une case (ex. $\frac{\sum_{i=1}^n (x_i - \bar{x})^2}{n}$).
   - **Ré-édition** : un clic (ou double-clic) sur une formule déjà rendue dans l’aperçu la réouvre dans l’éditeur visuel avec ses cases pré-remplies.
2. **Catalogue dédié séparé des snippets (`/`)** :
   - Aucun ajout dans `defaultSnippets.json` ni dans `snippets.json`.
   - Catalogue complet Maths & Statistiques, y compris lettres grecques ($\pi, \rho, \sigma, \mu, \lambda, \chi^2, \Phi\dots$), ensembles ($\mathbb{R}, \mathbb{N}, \mathbb{P}, \mathbb{E}, \mathbb{V}$), lettres calligraphiques/script « fantaisie » ($\mathcal{F}, \mathscr{F}, \mathcal{N}, \mathcal{B}, \mathcal{P}, \mathcal{L}\dots$), opérateurs, et formules statistiques prêtes à remplir.
   - **Recherche « anti-jargon »** : chaque entrée porte un nom clair, un aperçu visuel, une catégorie et des mots-clés/descriptions simples (ex. *« indice, en bas, petit en bas »*, *« puissance, exposant, en haut »*, *« haut et bas »*, *« moyenne, barre au dessus »*, *« f fantaisie, f stylé »*, *« écart-type »*), tolérant l’absence d’accents et la casse.
3. **Raccourci dédié & intégration aux barres** :
   - Raccourci `Ctrl+Maj+M` (`open-math-palette`), configurable dans Paramètres › Raccourcis clavier, sans conflit avec `Ctrl+Maj+E` (export) ni `Ctrl+M` (Monaco). Actif dans l’aperçu HTML (normal et plein écran) et dans Monaco.
   - **Barre de mise en forme flottante** (`formatToolbar.ts`) : actions directes sur le texte sélectionné (`xⁿ` puissance, `xₙ` indice, `x̄` barre au-dessus, `a/b` fraction avec curseur envoyé en bas) + bouton `∑ Maths ▾` ouvrant la palette.
   - **Barre d’insertion permanente** (`InsertBar.tsx`) : nouveau bouton `Maths` permettant de chercher et insérer par clic ou glisser-déposer sans sélection préalable.
4. **Compatibilité totale hors-ligne & exports** :
   - Stockage des notes en LaTeX standard (`$...$` / `$$...$$`).
   - Rendu SVG hors-ligne via `mathjax/es5/tex-svg-full.js` (toutes extensions TeX embarquées : `ams`, `mathscr`, `cancel`, `cases`…).
   - Compatibilité conservée avec Monaco, l’historique d’annulation (`Ctrl+Z`), l’export HTML autonome, PDF et Word.

---

## 2. Architecture et fichiers

### 2.1 Nouveaux modules dans `src/shared/` (logique pure + helpers autonomes)

1. **`src/shared/mathCatalog.ts`**
   - Définit `MathCatalogItem` (`id`, `name`, `preview`, `category`, `keywords`, `description`, `templateAst` ou `tex`, `display?`).
   - Catégories : `Structures`, `Stats & Probabilités`, `Lettres grecques`, `Fantaisie & Ensembles`, `Opérateurs & Logique`, `Formules Stats`.
   - `searchMathCatalog(query: string, category?: string): MathCatalogItem[]` : recherche normalisée sans accents (`NFD`), scoring simple (préfixe/nom > mots-clés > description).
   - Couverture complète des lettres fantaisie (`\mathcal{A..Z}`, `\mathscr{A..Z}` avec focus sur `F` et lettres stats courantes `N, B, P, U, E, L, G, H, C, D`), lettres grecques, ensembles `\mathbb`, opérateurs et modèles stats prêts à remplir.

2. **`src/shared/mathAst.ts`**
   - Modèle AST : `MathSlot` (liste de `MathNode`) et `MathNode` (`text`, `symbol`, `frac`, `bigop`, `lim`, `script`, `accent`, `sqrt`, `delim`, `binom`, `matrix`, `raw`).
   - `serializeMathAst(root: MathSlot): string` : génère du TeX propre (ex. `\bar{x}` pour 1 caractère vs `\overline{AB}` pour une expression, omission propre des bornes vides d’une somme).
   - `parseTexToAst(tex: string): MathSlot | null` : parse le LaTeX courant en arbre éditable ; renvoie `null` si la formule contient une construction non prise en charge (déclenche le champ TeX de secours).
   - `collectSlotsInOrder(root: MathSlot): MathSlot[]` : retourne les cases dans l’ordre de navigation attendu (`num` → `den`, `upper` → `lower` → `body`, etc.).

3. **`src/shared/mathEditor.ts`**
   - Fonction autonome `createMathEditor(doc: Document, options)` (injectée dans l’iframe via `toString()`).
   - Affiche l’éditeur visuel inline `.nf-m-ed` (`data-injected-preview-helpers="true"`, `contenteditable="false"`) contenant des cases `.nf-m-slot` (`contenteditable="true"`) disposées en CSS (fraction empilée, somme avec bornes dessus/dessous, exposant/indice, barre/chapeau/flèche au-dessus, racine, etc.).
   - Gère :
     - `openNew(item, selectedText?)` : insère l’AST du modèle choisi au curseur (ou enveloppe le texte sélectionné dans la première case/base) et place le curseur dans la première case cible (ex. haut de fraction, borne haute de somme, exposant si base fournie).
     - `openFromContainer(mjxEl)` : lit `data-nf-tex`, parse en AST (ou fallback TeX si `null`) et remplace temporairement le rendu par l’éditeur visuel.
     - `insertIntoActiveSlot(item)` : si l’utilisateur déclenche `Ctrl+Maj+M` (ou un bouton) alors qu’une case est active, insère le sous-nœud ou symbole directement dans cette case.
     - Clavier : `Tab` / `Entrée` / `↓` → case suivante (valide et sort juste après la formule sur la dernière case) ; `Maj+Tab` / `↑` → case précédente ; `Échap` ou clic hors de `.nf-m-ed` → valide, sérialise en `$...$` / `$$...$$`, appelle `beforeChange`/`onChange` et déclenche le rendu MathJax.
     - Maintient à jour l’attribut `data-nf-tex` sur `.nf-m-ed` à chaque frappe pour garantir la sauvegarde propre même avant fermeture.

4. **`src/renderer/src/components/MathPalette.tsx`** (palette React côté app)
   - Utilisée dans **Monaco** (et le cas échéant depuis la fenêtre principale) lors de `Ctrl+Maj+M` : barre de recherche auto-focus, onglets de catégories, navigation clavier `↑`/`↓`/`Entrée`/`Échap`, insertion via `snippetController2` dans Monaco.
   - Dans **l’aperçu HTML** (iframe normale et plein écran), un menu flottant léger homologue (`.nf-math-menu`, marqué `data-injected-preview-helpers="true"`) s’ouvre directement au curseur (à l’intérieur de l’iframe, comme `#preview-snippet-menu` et `iconPicker.ts`) pour éviter tout décalage de zoom ou perte de sélection dans l’iframe sandboxée.

---

## 3. Flux de rendu MathJax & Protocole IPC / Preview

1. **Mise à niveau MathJax hors-ligne** :
   - Remplacer `mathjax/es5/tex-svg.js` par `mathjax/es5/tex-svg-full.js` dans [CodeWorkspace.tsx](file:///C:/dev/note-app/src/renderer/src/components/CodeWorkspace.tsx) et [exportMath.ts](file:///C:/dev/note-app/src/renderer/src/utils/exportMath.ts) pour embarquer toutes les extensions TeX en un seul bundle local (aucune requête réseau dans `about:srcdoc`).
2. **Rendu à la volée (`previewProtocol.ts`)** :
   - Ajouter deux messages au protocole fermé dans [previewProtocol.ts](file:///C:/dev/note-app/src/shared/previewProtocol.ts) :
     - Aperçu → App : `{ type: 'NF_RENDER_MATH'; id: string; tex: string; display: boolean }` (longueur `tex` bornée, ex. `<= 8000` caractères ; pas de geste requis afin de ne pas bloquer la saisie).
     - App → Aperçu : `{ type: 'NF_MATH_SVG'; id: string; svg: string }` (SVG généré localement par `exportMath.ts` avec `fontCache: 'local'`, ou chaîne vide en cas d’erreur TeX pour afficher le texte TeX proprement).
   - Côté app (`CodeWorkspace.tsx` et le gestionnaire plein écran dans `App.tsx`), réception de `NF_RENDER_MATH` → appel `renderSingleTexToSvg(tex, display)` → renvoi `NF_MATH_SVG` à l’iframe source.
   - Permet de rendre instantanément toute formule nouvellement insérée ou modifiée sans recharger l’iframe, même sur une note qui ne contenait aucune formule à l’ouverture.
3. **Nettoyage à l’enregistrement (`previewClean.ts`)** :
   - Si un `.nf-m-ed` est présent dans le clone, le remplacer par un nœud texte portant son `data-nf-tex` courant.
   - Conserver la conversion existante de `mjx-container[data-nf-tex]` → texte `$...$` / `$$...$$`.
4. **Collage (`pasteSanitize.ts`)** :
   - `<sup>` et `<sub>` restent autorisés ; les `mjx-container[data-nf-tex]` collés d’une autre note sont convertis proprement ou préservés via leur `data-nf-tex`.

---

## 4. Raccourci & Barres d’outils

1. **Raccourci (`src/shared/shortcuts.ts` & `App.tsx`)** :
   - Ajouter `{ id: 'open-math-palette', label: 'Insérer un élément mathématique / statistique', group: 'Notes', remote: true }` dans `SHORTCUT_ACTIONS`.
   - Raccourci par défaut : `{ uuid: '28', actionId: 'open-math-palette', key: 'm', ctrlKey: true, shiftKey: true, altKey: false }` (`Ctrl+Maj+M`).
   - Dans `App.tsx` (`runShortcutAction`) : si l’aperçu HTML (normal ou plein écran) a le focus ou est affiché seul, envoyer `{ type: 'NF_OPEN_MATH' }` à l’iframe ; si Monaco a le focus, ouvrir `MathPalette.tsx`.
2. **Barre de mise en forme flottante (`src/shared/formatToolbar.ts`)** :
   - Ajouter une section compacte :
     - **`xⁿ`** : met la sélection en puissance (ou ouvre l’éditeur mathématique avec la sélection en base et le curseur en exposant),
     - **`xₙ`** : met la sélection en indice (curseur en indice),
     - **`x̄`** : met une barre au-dessus de la sélection (`\bar{...}` / `\overline{...}`),
     - **`a/b`** : place la sélection en numérateur (haut) et envoie le curseur au dénominateur (bas),
     - **`∑ Maths ▾`** : ouvre la palette Maths/Stats juste sous le bouton (avec la sélection mémorisée).
3. **Barre d’insertion permanente (`src/renderer/src/components/InsertBar.tsx` + `src/shared/insertItems.ts`)** :
   - Ajouter un outil **`Maths`** dans `TOOLS` ouvrant un menu dédié avec champ de recherche, onglets/groupes du catalogue, et éléments cliquables ou glissables (`NF_INSERT` / `NF_INSERT_DRAG` avec `{ kind: 'math', mathId, ... }`).

---

## 5. Gestion d’erreurs, annulation et tests

- **Annulation (`undoHistory.ts`)** : appeler `recordUndo('edit')` avant l’ouverture/insertion et avant la validation d’une modification de formule ; garder un état cohérent même si l’utilisateur fait `Ctrl+Z` pendant ou après l’édition.
- **Erreurs LaTeX** : si une formule tapée manuellement contient une syntaxe invalide, `renderSingleTexToSvg` détecte `[data-mjx-error]` et renvoie `svg: ''`, l’aperçu affiche alors le texte TeX lisible (`$...$`) avec `data-nf-tex` intact pour ne rien perdre.
- **Tests Vitest** :
  - `src/shared/mathCatalog.test.ts` : recherche sans accents, synonymes anti-jargon (« indice », « puissance », « en haut en bas », « f fantaisie », « écart-type »), unicité des IDs.
  - `src/shared/mathAst.test.ts` : création AST, ordre des cases (`collectSlotsInOrder`), imbrication, sérialisation AST → TeX, parsing TeX → AST aller-retour, fallback `null` sur macros inconnues.
  - `src/shared/mathEditor.test.ts` : tests DOM (`happy-dom`) sur l’insertion, navigation `Tab`/`Entrée`/`↓`/`Maj+Tab`/`↑`, imbrication, ré-ouverture depuis `mjx-container`, validation `Échap`.
  - Mises à jour de `shortcuts.test.ts`, `previewProtocol.test.ts`, `previewClean.test.ts`, `formatToolbar.test.ts` (ou nouveau test si absent).
