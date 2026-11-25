/**
 * Style d'une note imprimée (PDF) : page blanche, textes et cartes en version claire. Les canvas, cartes de
 * couleur et la carte « Créé avec » gardent leur fond sombre, donc leurs couleurs d'origine.
 */
const LIGHT =
  '--bg:#f4f4f5;--card:#f4f5f7;--border:#cfd2d8;--text:#1a1a1a;--text-dim:#555b66;--blue:#0b64ad;' +
  '--purple:#8a3d86;--orange:#a04a22;--green:#39701f;--yellow:#7a6500;--red:#b3392b;'
const DARK =
  '--bg:#1e1e1e;--card:#2d2d30;--border:#3e3e42;--text:#d4d4d4;--text-dim:#9d9d9d;--blue:#4fc1ff;' +
  '--purple:#c586c0;--orange:#ce9178;--green:#6a9955;--yellow:#dcdcaa;--red:#f48771;'

/** Le double :root passe devant un ancien thème copié dans la note. */
export const PRINT_CSS = `
:root:root{${LIGHT}}
.canvas, .node, .nf-credit{${DARK}color:#d4d4d4;}
body{
  background:#fff !important;
  color:#1a1a1a !important;
  font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
  font-size:11pt;
  line-height:1.6;
  padding:0 !important;
}
h1, h2, h3, h4, h5, h6{ color:#09090b !important; page-break-after:avoid; margin-top:1.2em; }
h1{ background:none !important; -webkit-text-fill-color:#09090b !important; animation:none !important; }
h1.print-title{ font-size:22pt; margin:0 0 15px; border-bottom:2px solid #38bdf8; padding-bottom:8px; }
.subtitle{ color:#555b66 !important; }
pre, blockquote, .step, .note, .result, .quiz-item, .figure, .node, table, .canvas{ page-break-inside:avoid; }
pre{
  background:#f4f4f5 !important;
  color:#18181b !important;
  border:1px solid #e4e4e7 !important;
  padding:12px !important;
  border-radius:6px !important;
  white-space:pre-wrap;
  overflow-wrap:anywhere;
}
pre code{ color:#18181b !important; }
code:not(pre code){ background:#eceef1 !important; }
kbd{ background:#f0f1f3 !important; color:#1a1a1a !important; }
tr:nth-child(even) td:not([class*="bg-"]){ background:rgba(0,0,0,0.03); }
/* Code et textes colorés : teintes sombres, lisibles sur blanc */
pre .k, span.k:not(.node *), .b:not(.tag):not(.node *){ color:#0b5cad !important; }
pre .t, span.t:not(.node *), .t:not(.tag):not(.node *){ color:#0f766e !important; }
pre .f, span.f:not(.node *){ color:#7a5c00 !important; }
pre .s, span.s:not(.node *){ color:#a04a22 !important; }
pre .n, span.n:not(.node *), .l:not(.tag):not(.node *){ color:#3f6f12 !important; }
pre .c, span.c:not(.lang):not(.node *){ color:#4d7a38 !important; }
pre .v, .a:not(.tag):not(.node *){ color:#0369a1 !important; }
pre .m{ color:#8a3d86 !important; }
img, svg:not(.ico):not(.canvas-links):not(.canvas-ink){ max-width:100%; }
/* Canvas : fond sombre comme dans l'app, entier sur la largeur de la page */
.canvas{ background:#1e1e1e; border-radius:8px; max-width:100%; }
:has(> .canvas){ container-type:inline-size; }
.canvas[style*="--cw"]{
  width:var(--cw) !important;
  max-width:none !important;
  overflow:hidden !important;
  zoom:min(1, tan(atan2(100cqi, var(--cw))));
}
@page{ margin:18mm 15mm 20mm 15mm; size:A4 portrait; }
`
