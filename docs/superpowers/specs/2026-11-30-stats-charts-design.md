# Spec — Chantier 2 : Graphiques statistiques automatiques

**Date :** 2026-11-30  
**Projet :** NOTE-APP (`C:\dev\note-app`)  
**Périmètre :** Calculs statistiques automatiques, générateur de graphiques SVG hors-ligne (7 types), import depuis les tableaux de la note, et ré-édition au clic.

## 1. Objectifs
- Permettre de générer automatiquement des graphiques statistiques SVG propres, hors-ligne, lisibles sur thème sombre et 100 % compatibles avec les exports HTML, PDF et Word.
- Types supportés : **Barres** (`bar`), **Histogramme** (`hist`), **Courbe** (`line`), **Nuage de points + Régression linéaire** (`scatter`), **Boîte à moustaches** (`boxplot`), **Loi Normale** $\mathcal{N}(\mu, \sigma^2)$ (`normal`), **Secteurs / Camembert** (`pie`).
- Calculer automatiquement les indicateurs ($n$, $\bar{x}$, médiane, $Q_1$, $Q_3$, $\sigma$, $\sigma^2$, min/max, $a, b, r, R^2$, $\mathbb{P}(a \le X \le b)$) et permettre de les afficher en résumé sous le graphique.
- Saisie/collage rapide des données OU import en 1 clic depuis un `<table>` de la note (et clic droit sur un tableau), plus ré-édition au clic sur n’importe quel graphique `figure.nf-chart[data-nf-chart]`.

## 2. Architecture
- `src/shared/statsChart.ts` : calculs statistiques purs, `parseRawSeries`, `parseHtmlTableToChartSpec`, `renderChartFigureHtml` (SVG statique + `<figcaption>` + résumé optionnel + `data-nf-chart` JSON).
- `src/shared/previewProtocol.ts` : `NF_OPEN_CHART` (aperçu → app) et `NF_INSERT_CHART` (app → aperçu).
- `src/renderer/src/components/ChartBuilderModal.tsx` : éditeur visuel avec aperçu SVG en direct.
- `src/shared/tableTools.ts`, `src/renderer/src/components/InsertBar.tsx`, `src/renderer/src/components/CodeWorkspace.tsx`, `src/renderer/src/App.tsx` : points d’entrée et insertion/remplacement dans l’aperçu (normal et plein écran) et Monaco.
