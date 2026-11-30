# Fenêtre Paramètres (S1 : Apparence, S2 : Intelligence artificielle), posée sur l'écran E1
import re
from pathlib import Path

import build_e  # régénère aussi E1-E3
from build_e import ico

HERE = Path(__file__).parent
base = (HERE / 'e1.html').read_text(encoding='utf-8')

THEMES = [
    ('Graphite', '#19191a', '#1f1f20', '#e45a6b', '#e6e4df'),
    ('Nuit', '#10131c', '#151a27', '#ec5b73', '#e8e6df'),
    ('Forêt', '#121815', '#171f1b', '#e0a458', '#e4e8e1'),
    ('Sépia', '#1a1613', '#201b17', '#e0795a', '#ece4d6'),
    ('Aubergine', '#17131c', '#1d1824', '#ff7ab2', '#ebe6ef'),
]
CHECK = '<svg class="i" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>'
CHEVRON = '<svg class="i s" viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg>'


def nav(active):
    def r(key, icon, label, n=''):
        on = ' on' if key == active else ''
        count = f'<span class="n">{n}</span>' if n else ''
        return f'<div class="row{on}">{ico(icon)}<span class="lbl">{label}</span>{count}</div>'

    return f"""
    <nav class="snav">
      <div class="ssearch">{ico('search')}Rechercher un réglage</div>
      <h5>Application</h5>
      {r('general', 'gear', 'Général')}
      {r('look', 'palette', 'Apparence')}
      {r('editor', 'code', 'Éditeur')}
      {r('vault', 'folder', 'Dossier de notes')}
      <h5>Outils</h5>
      {r('snip', 'slash', 'Snippets', '64')}
      {r('keys', 'keyboard', 'Raccourcis clavier', '38')}
      {r('ai', 'sparkles', 'Intelligence artificielle')}
      <h5>NOTE-APP</h5>
      {r('about', 'help', 'À propos')}
      <div class="foot">Version 1.0.0<br>Par 4URE1</div>
    </nav>"""


def opt(title, desc, control):
    return f'<div class="opt"><div class="txt"><b>{title}</b><span>{desc}</span></div>{control}</div>'


def window(active, title, body):
    return f"""
<div class="veil"></div>
<div class="set" role="dialog" aria-label="Paramètres">
  {nav(active)}
  <section class="sbody">
    <div class="shead"><h2>{title}</h2><span class="ib">{ico('x')}</span></div>
    <div class="sscroll">{body}</div>
  </section>
</div>"""


def themes():
    cards = ''
    for i, (name, app, panel, marge, text) in enumerate(THEMES):
        on = ' on' if i == 0 else ''
        mark = CHECK if i == 0 else ''
        cards += f"""<div class="theme{on}"><div class="mini" style="background:{app};color:{text}">
          <i style="background:{panel}"></i><div class="p"><b class="a" style="background:{marge};opacity:1"></b><b></b><b style="width:80%"></b><b style="width:50%"></b></div></div>
          <div class="nm">{name}{mark}</div></div>"""
    return f'<div class="themes">{cards}</div>'


s1 = f"""
<div class="group"><h3>Thème</h3><p class="lead">S’applique à l’app et à l’aperçu. Vos notes et leurs exports ne changent pas.</p>
  <div class="card">
    {themes()}
  </div>
</div>
<div class="group"><h3>Texte</h3>
  <div class="card">
    {opt('Police de l’interface', 'Barre latérale, onglets, menus. Le contenu des notes garde la police de son thème.', f'<span class="select">Inter{CHEVRON}</span>')}
    {opt('Taille du texte', 'Taille de base de l’interface, de 12 à 16 px.', '<span class="stepper"><span>−</span><span class="val">13 px</span><span>+</span></span>')}
    {opt('Police du code', 'Monaco et blocs de code de l’aperçu.', f'<span class="select">Consolas{CHEVRON}</span>')}
  </div>
</div>
<div class="group"><h3>Fenêtre</h3>
  <div class="card">
    {opt('Disposition à l’ouverture', 'Mode utilisé quand vous ouvrez une note HTML.', '<span class="seg"><span>Code</span><span class="on">Côte à côte</span><span>Aperçu</span></span>')}
    {opt('Zoom de l’éditeur', 'Ctrl + molette dans l’éditeur fait la même chose.', '<span class="stepper"><span>−</span><span class="val">100 %</span><span>+</span></span>')}
  </div>
</div>"""

s2 = f"""
<div class="group"><h3>Assistant ouvert au démarrage</h3><p class="lead">Les sites gardent votre connexion. L’agent local tourne sur votre machine avec Ollama.</p>
  <div class="card">
    <div class="provs">
      <div class="pv on"><div class="top"><span class="mark cl">C</span>Claude</div><small>claude.ai</small><div class="state"><i></i>Connecté</div></div>
      <div class="pv"><div class="top"><span class="mark gp">G</span>ChatGPT</div><small>chatgpt.com</small><div class="state"><i class="off"></i>Non connecté</div></div>
      <div class="pv"><div class="top"><span class="mark ge">G</span>Gemini</div><small>gemini.google.com</small><div class="state"><i></i>Connecté</div></div>
      <div class="pv"><div class="top"><span class="mark lo">A</span>Agent local</div><small>Ollama, hors ligne</small><div class="state"><i></i>En marche</div></div>
    </div>
  </div>
</div>
<div class="group"><h3>Agent local (Ollama)</h3>
  <div class="card">
    {opt('État du serveur', 'http://localhost:11434', '<span class="status-line"><i></i>En marche, 3 modèles installés</span>')}
    {opt('Modèle', 'Utilisé par l’agent et le copilote de l’éditeur.', f'<span class="select">qwen2.5:7b-instruct{CHEVRON}</span>')}
    {opt('Outils de l’agent', 'Lire et créer des notes dans le dossier de notes, chercher sur le web.', '<span class="toggle on"></span>')}
  </div>
</div>
<div class="group"><h3>Contexte envoyé</h3>
  <div class="card">
    {opt('Joindre la note ouverte', 'Ajoute la note courante au message, que vous pouvez retirer avant l’envoi.', '<span class="toggle on"></span>')}
    {opt('Se déconnecter des sites d’IA', 'Efface les cookies de Claude, ChatGPT et Gemini dans l’app.', '<span class="button danger">Se déconnecter</span>')}
  </div>
</div>"""

s3 = f"""
<div class="group"><h3>NOTE-APP</h3>
  <div class="card">
    {opt('Version 1.0.0', 'Par 4URE1. Application locale : vos notes restent dans votre dossier, sans compte ni synchronisation.', '<span class="btns"><span class="button">Notes de version</span><span class="button">À propos</span></span>')}
    {opt('Aide', 'Snippets, raccourcis clavier et fonctionnement de l’aperçu éditable.', '<span class="button">Ouvrir l’aide</span>')}
    {opt('Visite guidée', 'Revoir la présentation de l’app, comme au premier lancement.', '<span class="button">Relancer</span>')}
  </div>
</div>
<div class="group"><h3>Démarrage</h3>
  <div class="card">
    {opt('Rouvrir la dernière session', 'Notes ouvertes, onglet actif et position dans l’aperçu.', '<span class="toggle on"></span>')}
    {opt('Lancer avec Windows', 'Ouvre NOTE-APP à l’ouverture de votre session.', '<span class="toggle"></span>')}
  </div>
</div>
<div class="group"><h3>Sauvegarde</h3>
  <div class="card">
    {opt('Historique des versions', 'Un instantané par note au plus toutes les 90 secondes, dans .history du dossier de notes.', '<span class="button">Ouvrir l’historique</span>')}
    {opt('Corbeille', '3 éléments. Une note supprimée y reste jusqu’à ce que vous la vidiez.', '<span class="btns"><span class="button">Ouvrir</span><span class="button danger">Vider</span></span>')}
  </div>
</div>
<div class="group"><h3>Avancé</h3>
  <div class="card">
    {opt('Accélération matérielle', 'Utilise la carte graphique pour l’aperçu, les PDF et les vidéos.<em class="warn">Si vous la désactivez, l’aperçu et les PDF deviennent nettement plus lents. Redémarrage nécessaire.</em>', '<span class="toggle on"></span>')}
    {opt('Données de l’application', 'Choix du dossier de notes et visite vue, hors de vos notes.<code class="pathline">%APPDATA%&#92;note-app&#92;app-setup.json</code>', '<span class="button">Afficher dans l’explorateur</span>')}
    {opt('Journal de diagnostic', 'Erreurs récentes de l’app, à joindre si vous signalez un problème.', '<span class="button">Ouvrir le journal</span>')}
  </div>
</div>"""

css = '<link rel="stylesheet" href="e.css">\n<link rel="stylesheet" href="s.css">'
for name, active, title, body in [('s3', 'general', 'Général', s3), ('s1', 'look', 'Apparence', s1), ('s2', 'ai', 'Intelligence artificielle', s2)]:
    html = base.replace('<link rel="stylesheet" href="e.css">', css, 1)
    html = re.sub(r'<title>.*?</title>', f'<title>{name.upper()} — Paramètres, {title}</title>', html, count=1)
    html = html.replace('</body>', window(active, title, body) + '\n</body>', 1)
    (HERE / f'{name}.html').write_text(html, encoding='utf-8')
    if name == 's3':
        script = '<script>document.querySelector(".sscroll").scrollTop = 99999</script>'
        bottom = html.replace('</body>', script + '</body>', 1)
        bottom = bottom.replace('<title>S3', '<title>S4', 1)
        (HERE / 's4.html').write_text(bottom, encoding='utf-8')
print('ok')
