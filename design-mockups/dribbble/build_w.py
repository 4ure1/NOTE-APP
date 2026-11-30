# Tableau (W1) : la vue « Tableau » de la barre latérale, au style de la série E
from pathlib import Path

import build_e  # noqa: F401  (régénère E1-E3 et fournit les briques communes)
from build_e import SPRITE, ico, side, ai_rail

HERE = Path(__file__).parent

STATUS = [
    ('backlog', 'Idées', '#8b929c'),
    ('todo', 'À faire', '#8ab0f6'),
    ('in_progress', 'En cours', '#e5b55c'),
    ('review', 'En révision', '#b392f0'),
]


def card(title, path, when, tag=None, ext=None, cls=''):
    tag_html = f'<span class="tag">{tag}</span>' if tag else ''
    ext_html = f'<span class="ext">.{ext}</span>' if ext else ''
    return f"""<div class="card {cls}"><div class="t">{title}</div>
      <div class="p">{ico('folder', 'i s')}{path}</div>
      <div class="m"><span>{when}</span>{tag_html}{ext_html}</div></div>"""


cols = {
    'backlog': [
        card('Idées pour le mémoire', 'Mémoire', 'il y a 3 j'),
        card('Comparer Zustand et Redux', 'Cours / React', '8 nov.', 'react'),
        card('Lire : Designing Data-Intensive Apps', 'Lectures', '2 nov.', ext='pdf'),
    ],
    'todo': [
        card('Fiche — couches TCP/IP', 'Cours / Réseaux', 'hier', 'révisions'),
        card('Exercices de tri, série 3', 'Cours / Algorithmique', 'lundi', 'algo'),
        card('Brouillon du rapport', 'Mémoire', '12 nov.', ext='md'),
    ],
    'in_progress': [
        card('Hooks React : useEffect', 'Cours / React', 'il y a 4 min', 'react', cls='on'),
        card('Preload et contextBridge', 'Projets / note-app', 'hier', 'electron', cls='lift'),
        '<div class="card ghost"></div>',
    ],
    'review': [
        card('Rendu et réconciliation', 'Cours / React', 'mardi', 'react'),
        card('Cours 4 — hooks', 'Cours / React', '3 nov.', ext='pdf'),
    ],
}

columns = ''
for key, label, color in STATUS:
    items = cols[key]
    count = sum(1 for c in items if 'ghost' not in c)
    over = ' over' if key == 'in_progress' else ''
    limit = ''
    columns += f"""
      <section class="col{over}">
        <div class="col-h"><i class="pt" style="background:{color}"></i><b>{label}</b><span class="n">{count}</span>{limit}<span class="ib">{ico('plus')}</span></div>
        <div class="cards">{''.join(items)}</div>
        <div class="add">{ico('plus', 'i s')}Ajouter une note</div>
      </section>"""
columns += f"""
      <section class="col fold" title="Terminé : cliquer pour déplier">
        <i class="pt" style="background:#5cc58a"></i><span class="n">14</span><span class="v">Terminé</span>
      </section>"""

main = f"""
  <main class="main">
    <div class="tools" style="height:48px">
      <div class="board-title"><b>Tableau</b><span>11 notes en cours, 14 terminées</span></div>
      <span class="grow"></span>
      <div class="filters">
        <div class="field">{ico('search', 'i s')}Filtrer les notes</div>
        <span class="select">{ico('folder', 'i s')}Tous les dossiers{ico('down', 'i s')}</span>
        <span class="select">Trier : modifiées{ico('down', 'i s')}</span>
        <span class="primary">{ico('plus', 'i s')}Nouvelle note</span>
      </div>
    </div>
    <div class="board">{columns}
    </div>
  </main>"""

html = f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>W1 — Tableau</title>
<link rel="stylesheet" href="e.css">
<link rel="stylesheet" href="w.css">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>:root {{ --ui: 'Inter', 'Segoe UI', sans-serif; }}</style>
</head>
<body>
{SPRITE}
<div class="app rail">
{side(active_view='board', active_file=None)}
{main}
{ai_rail('claude')}
</div>
</body>
</html>
"""
(HERE / 'w1.html').write_text(html, encoding='utf-8')
print('ok')
