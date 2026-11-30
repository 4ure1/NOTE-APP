# Pages Snippets (S5) et Raccourcis clavier (S6) des Paramètres, nouvelle version
from pathlib import Path
import re

import build_s  # régénère S1-S4 et fournit nav/window
from build_s import window

HERE = Path(__file__).parent
base = (HERE / 'e1.html').read_text(encoding='utf-8')

SNIPPETS = [
    ('Structure', [
        ('page', 'Page complète', 'Squelette HTML relié au thème partagé', 'HTML'),
        ('h1', 'Titre principal', 'Titre de la note', 'HTML'),
        ('h2', 'Titre de section', 'Bleu, avec filet', 'HTML'),
        ('h3', 'Sous-titre', 'Violet', 'HTML'),
        ('divider', 'Séparateur de chapitre', 'Ligne pleine largeur, nouvelle page à l’export PDF', 'HTML'),
    ]),
    ('Blocs', [
        ('note', 'Encadré', 'Remarque mise en valeur', 'HTML'),
        ('cards-3', 'Cartes', 'Rangée de cartes, le chiffre donne le nombre', 'HTML'),
        ('table-3-2', 'Tableau', 'Colonnes × lignes', 'HTML'),
    ]),
    ('Texte', [
        ('ho', 'Texte orange', 'Coloration en ligne, Tab pour sortir', 'HTML'),
        ('code', 'Bloc de code', 'Avec coloration syntaxique', 'Les deux'),
    ]),
]


def snippets_page():
    rows = ''
    for group, items in SNIPPETS:
        rows += f'<div class="sn-group">{group}<span>{len(items)}</span></div>'
        for i, (prefix, name, desc, kind) in enumerate(items):
            open_ = ' open' if prefix == 'divider' else ''
            rows += f'''<div class="sn-row{open_}">
              <code class="sn-prefix">/{prefix}</code>
              <span class="sn-name">{name}</span>
              <span class="sn-desc">{desc}</span>
              <span class="sn-kind">{kind}</span>
              <span class="sn-tools"><span class="mini">Copier</span></span>
            </div>'''
            if open_:
                rows += '''<pre class="sn-code">&lt;div class="chapter-break"&gt;<b>${1:Chapitre}</b>&lt;/div&gt;
<b>$0</b></pre>'''
    return f'''
<div class="sn-head">
  <label class="sn-search">Filtrer les snippets</label>
  <div class="seg"><span class="on">Tous</span><span>HTML</span><span>Markdown</span></div>
</div>
<p class="sn-lead">Tapez <kbd>/</kbd> dans une note, puis <kbd>Tab</kbd> pour passer d’un champ à l’autre.
  Les vôtres se modifient dans <code>.snippets/snippets.json</code> <a>Ouvrir le dossier</a></p>
<div class="sn-list">{rows}</div>'''


KEYS = [
    ('Notes', [
        ('Nouvelle note', ['Ctrl', 'N'], False, None),
        ('Nouveau dossier', ['Ctrl', 'Maj', 'N'], False, None),
        ('Importer un PDF', ['Ctrl', 'O'], False, None),
        ('Supprimer la note (corbeille)', ['Suppr'], False, None),
        ('Ajouter ou retirer des favoris', ['Ctrl', 'Maj', 'S'], False, None),
    ]),
    ('Affichage', [
        ('Alterner Code, côte à côte, aperçu', ['Ctrl', 'E'], False, None),
        ('Plein écran', ['Ctrl', 'Maj', 'F'], False, None),
        ('Mode zen', ['Ctrl', 'Maj', 'Entrée'], False, None),
        ('Barre latérale', ['Ctrl', 'B'], True, None),
        ('Plan de la note', ['Ctrl', 'Maj', 'O'], False, None),
    ]),
    ('Assistant', [
        ('Afficher ou masquer l’assistant', ['Ctrl', 'J'], False, None),
        ('Changer d’assistant', ['Ctrl', 'I'], False, 'rec'),
        ('Envoyer la note à l’assistant', ['Ctrl', 'Maj', 'J'], False, None),
    ]),
]


def keycaps(keys):
    return '<span class="caps">' + ''.join(f'<kbd>{k}</kbd>' for k in keys) + '</span>'


def shortcuts_page():
    rows = ''
    for group, items in KEYS:
        rows += f'<div class="sn-group">{group}</div>'
        for label, keys, changed, state in items:
            if state == 'rec':
                combo = '<span class="caps rec">Appuyez sur une combinaison… <span class="esc">Échap pour annuler</span></span>'
            else:
                combo = keycaps(keys)
            reset = '<span class="mini">Rétablir</span>' if changed else ''
            mod = '<i class="dot" title="Modifié"></i>' if changed else ''
            rows += f'''<div class="kb-row{' recording' if state else ''}">
              <span class="kb-label">{label}{mod}</span>
              {combo}
              <span class="sn-tools">{reset}<span class="mini">Ajouter</span></span>
            </div>'''
    return f'''
<div class="sn-head">
  <label class="sn-search">Chercher une action ou une touche</label>
  <span class="text-btn">Tout rétablir</span>
</div>
<p class="sn-lead">Cliquez sur une combinaison pour la changer. Les raccourcis marchent aussi dans l’aperçu et les panneaux web ;
  <kbd>Ctrl</kbd><kbd>F</kbd> reste la recherche dans la note.</p>
<div class="sn-list">{rows}</div>'''


CSS = '<link rel="stylesheet" href="e.css">\n<link rel="stylesheet" href="s.css">\n<link rel="stylesheet" href="s2.css">'
for name, active, title, body in [('s5', 'snip', 'Snippets', snippets_page()), ('s6', 'keys', 'Raccourcis clavier', shortcuts_page())]:
    html = base.replace('<link rel="stylesheet" href="e.css">', CSS, 1)
    html = re.sub(r'<title>.*?</title>', f'<title>{name.upper()} — Paramètres, {title}</title>', html, count=1)
    html = html.replace('</body>', window(active, title, body) + '\n</body>', 1)
    (HERE / f'{name}.html').write_text(html, encoding='utf-8')
print('ok')
