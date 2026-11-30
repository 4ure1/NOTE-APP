# Chantier 1 — Éditeur visuel de formules, Catalogue Maths/Stats & Raccourci — Plan d’implémentation

> **Pour l’exécution :** Implémenter tâche par tâche en TDD (test en échec → code minimal → test vert), sans modifier `C:\Users\amvre\Notes` ni exécuter de commande git qui modifie le dépôt.

**Objectif :** Permettre la saisie visuelle multi-zones des formules (fractions haut/bas, sommes bornes haut/bas, puissances, indices, barres, imbrication), avec ré-édition au clic, catalogue Maths/Stats complet à recherche tolérante séparé des snippets, raccourci `Ctrl+Maj+M`, et intégration dans la barre de mise en forme + barre d’insertion.

**Architecture :** AST mathématique pur (`src/shared/mathAst.ts`) sérialisé en LaTeX standard `$...$`/`$$...$$` et parsé au re-clic ; éditeur visuel autonome (`src/shared/mathEditor.ts`) injecté dans l’iframe d’aperçu via `toString()` ; rendu MathJax hors-ligne à la volée via `tex-svg-full.js` (`exportMath.ts` + `NF_RENDER_MATH` / `NF_MATH_SVG` dans `previewProtocol.ts`).

**Stack :** Electron, React 19, TypeScript 5.9, Vitest (happy-dom), MathJax (`mathjax/es5/tex-svg-full.js`), Monaco Editor.

**Spec :** [2026-11-30-math-formulas-design.md](../../specs/2026-11-30-math-formulas-design.md)

## Contraintes globales
- Zéro ressource réseau/CDN : tout est embarqué hors-ligne (`tex-svg-full.js`).
- Les modules partagés injectés dans l’iframe (`mathAst`, `mathCatalog`, `mathEditor`, `formatToolbar`, `previewClean`, `previewInsert`, `previewProtocol`) sont des fonctions/données autonomes sans import externe dans le corps injecté (`toString()`).
- Prettier : sans points-virgules, guillemets simples, largeur 100, pas de virgule finale.
- Commentaires et textes d’interface en français ; identifiants en anglais.
- Toute nouvelle logique pure reçoit des tests Vitest ; `npm run typecheck` doit rester à 0 erreur.

## Points de vigilance (Review Focus)
1. Formule vide ou partiellement remplie (ex. somme sans borne haute) : sérialisation propre sans `{}` parasite ni erreur MathJax.
2. Sauvegarde déclenchée pendant qu’une formule est encore ouverte en édition (`.nf-m-ed`) : `cleanPreviewDocument` doit extraire `data-nf-tex` sans jamais enregistrer les helpers DOM.
3. Imbrication (ex. puissance dans un numérateur de fraction, ou indice dans une somme) : navigation `Tab`/`Entrée`/`↓` et `Maj+Tab`/`↑` traverse proprement les sous-cases puis revient au niveau parent.
4. Recherche sans accents et langage courant (« indice », « puissance », « en haut en bas », « f fantaisie », « ecart type ») : doit remonter les bons éléments en tête.
5. Note initialement vide sans `$` : l’insertion d’une formule doit quand même la rendre en SVG via `NF_RENDER_MATH` → `NF_MATH_SVG` sans recharger l’iframe.

---

### Tâche 1 : AST mathématique (`src/shared/mathAst.ts`)
- Créer `src/shared/mathAst.ts` + `src/renderer/src/utils/mathAst.ts` + `src/shared/mathAst.test.ts`.
- Implémenter les types `MathSlot`, `MathNode`, `serializeMathAst`, `parseTexToAst`, `collectSlotsInOrder`.
- Écrire les tests (fraction, somme, puissance/indice, barre/overline, imbrication, aller-retour TeX, fallback `null`), vérifier échec puis passage au vert.

### Tâche 2 : Catalogue Maths & Statistiques (`src/shared/mathCatalog.ts`)
- Créer `src/shared/mathCatalog.ts` + `src/renderer/src/utils/mathCatalog.ts` + `src/shared/mathCatalog.test.ts`.
- Définir toutes les catégories (Structures, Stats & Probabilités, Lettres grecques, Fantaisie & Ensembles, Opérateurs & Logique, Formules Stats) avec mots-clés « anti-jargon ».
- Implémenter `searchMathCatalog` et `findMathItem`, tester la recherche et l’unicité des IDs.

### Tâche 3 : Raccourci, Protocole Aperçu & Nettoyage (`shortcuts.ts`, `previewProtocol.ts`, `previewClean.ts`)
- Ajouter `open-math-palette` (`Ctrl+Maj+M`) dans `src/shared/shortcuts.ts` et tester dans `shortcuts.test.ts`.
- Ajouter `NF_RENDER_MATH`, `NF_MATH_SVG`, `NF_OPEN_MATH` dans `src/shared/previewProtocol.ts` et tester dans `previewProtocol.test.ts`.
- Mettre à jour `src/shared/previewClean.ts` pour `.nf-m-ed[data-nf-tex]` et `.nf-math-menu`, et tester dans `previewClean.test.ts`.

### Tâche 4 : Éditeur visuel multi-zones & Palette aperçu (`src/shared/mathEditor.ts`)
- Créer `src/shared/mathEditor.ts` + `src/renderer/src/utils/mathEditor.ts` + `src/shared/mathEditor.test.ts`.
- Éditeur DOM/CSS visuel (fraction, somme/produit/intégrale, puissance/indice, barre/chapeau/vecteur, racine, délimiteurs, matrices, imbrication), navigation `Tab`/`Entrée`/`↓` & `Maj+Tab`/`↑`, palette `.nf-math-menu`, ré-ouverture depuis `mjx-container[data-nf-tex]`.

### Tâche 5 : Barre de mise en forme & Barre d’insertion (`formatToolbar.ts`, `insertItems.ts`, `InsertBar.tsx`, `previewInsert.ts`)
- Enrichir `src/shared/formatToolbar.ts` avec `xⁿ`, `xₙ`, `x̄`, `a/b` et `∑ Maths ▾`.
- Enrichir `src/shared/insertItems.ts`, `src/renderer/src/components/InsertBar.tsx` et `src/shared/previewInsert.ts` avec l’outil `Maths`.

### Tâche 6 : Rendu MathJax full, Palette Monaco & Câblage (`exportMath.ts`, `MathPalette.tsx`, `CodeWorkspace.tsx`, `App.tsx`)
- Passer `exportMath.ts` et `CodeWorkspace.tsx` sur `mathjax/es5/tex-svg-full.js`, ajouter `renderSingleTexToSvg`.
- Créer `src/renderer/src/components/MathPalette.tsx` pour Monaco.
- Câbler `mathEditor`, `NF_RENDER_MATH`/`NF_MATH_SVG`, `NF_OPEN_MATH`, `Ctrl+Maj+M` dans `CodeWorkspace.tsx` et `App.tsx`.
- Vérification complète : `npm run typecheck`, `npm test`, `npx eslint <fichiers>`, `npx electron-vite build`.
