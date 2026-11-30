# Assemble les maquettes E1-E3 (sprite d'icônes et barre latérale communs, une seule source)
from pathlib import Path

HERE = Path(__file__).parent

SPRITE = """<svg style="display:none">
  <symbol id="plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
  <symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
  <symbol id="star" viewBox="0 0 24 24"><path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/></symbol>
  <symbol id="draft" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></symbol>
  <symbol id="board" viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="14" rx="1.5"/><rect x="10" y="4" width="5" height="9" rx="1.5"/><rect x="17" y="4" width="4" height="11" rx="1.5"/></symbol>
  <symbol id="keyboard" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></symbol>
  <symbol id="sparkles" viewBox="0 0 24 24"><path d="M10 3.5 11.8 8.2 16.5 10l-4.7 1.8L10 16.5 8.2 11.8 3.5 10l4.7-1.8zM18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z"/></symbol>
  <symbol id="palette" viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.8-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></symbol>
  <symbol id="slash" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m14.5 7-5 10"/></symbol>
  <symbol id="play" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/></symbol>
  <symbol id="folder" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></symbol>
  <symbol id="file" viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></symbol>
  <symbol id="pdf" viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 15h8M8 18h5"/></symbol>
  <symbol id="import" viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></symbol>
  <symbol id="down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
  <symbol id="right" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></symbol>
  <symbol id="left" viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></symbol>
  <symbol id="trash" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></symbol>
  <symbol id="gear" viewBox="0 0 24 24"><path d="M10.3 3h3.4l.5 2.4 1.6.9 2.3-.8 1.7 2.9-1.8 1.6v1.9l1.8 1.6-1.7 2.9-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8-1.7-2.9 1.8-1.6v-1.9L4.2 8.4l1.7-2.9 2.3.8 1.6-.9z"/><circle cx="12" cy="12" r="3"/></symbol>
  <symbol id="help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/></symbol>
  <symbol id="sort" viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></symbol>
  <symbol id="more" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></symbol>
  <symbol id="x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
  <symbol id="export" viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M5 21h14"/></symbol>
  <symbol id="code" viewBox="0 0 24 24"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></symbol>
  <symbol id="eye" viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></symbol>
  <symbol id="cols" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/></symbol>
  <symbol id="send" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
  <symbol id="lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>
  <symbol id="reload" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></symbol>
  <symbol id="zoomin" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></symbol>
  <symbol id="zoomout" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/></symbol>
  <symbol id="rotate" viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 1 2.3 5.7M4 4v7h7"/></symbol>
  <symbol id="quote" viewBox="0 0 24 24"><path d="M7 7h4v6H5V9a2 2 0 0 1 2-2zM15 7h4v6h-6V9a2 2 0 0 1 2-2zM5 13c0 3 1 4 3 4M13 13c0 3 1 4 3 4"/></symbol>
  <symbol id="copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></symbol>
  <symbol id="link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></symbol>
  <symbol id="home" viewBox="0 0 24 24"><path d="m3 11 9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></symbol>
  <symbol id="bookmark" viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></symbol>
  <symbol id="openext" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></symbol>
  <symbol id="cap" viewBox="0 0 24 24"><path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/></symbol>
</svg>"""


def ico(name, cls='i'):
    return f'<svg class="{cls}"><use href="#{name}"/></svg>'


def side(active_view=None, active_file='useEffect'):
    def nav(key, icon, label, n=''):
        on = ' on' if key == active_view else ''
        count = f'<span class="n">{n}</span>' if n else ''
        return f'<div class="row{on}">{ico(icon)}<span class="lbl">{label}</span>{count}</div>'

    def f(depth, icon, label, ext='', key=None):
        on = ' on' if (key or label) == active_file else ''
        badge = f'<span class="ext {ext}">.{ext}</span>' if ext else ''
        return f'<div class="row d{depth}{on}">{ico(icon)}<span class="lbl">{label}</span>{badge}</div>'

    def d(depth, label, open_):
        chev = ico('down' if open_ else 'right', 'i chev')
        cls = f' d{depth}' if depth else ''
        return f'<div class="row{cls}">{chev}{ico("folder")}<span class="lbl">{label}</span></div>'

    return f"""
  <aside class="side">
    <div class="search">{ico('search')}Rechercher<kbd>Ctrl P</kbd></div>
    <div class="quick"><span>{ico('plus')}Note</span><span>{ico('import')}Importer un PDF</span></div>
    {nav('recent', 'clock', 'Récentes')}
    {nav('fav', 'star', 'Favoris', '9')}
    {nav('drafts', 'draft', 'Brouillons', '2')}
    {nav('board', 'board', 'Tableau')}
    {nav('youtube', 'play', 'YouTube')}
    <h4>Mes notes<span class="grow"></span><span class="ib">{ico('cap')}</span><span class="ib">{ico('sort')}</span></h4>
    {d(0, 'Cours', True)}
    {d(1, 'React', True)}
    {f(2, 'file', 'useEffect')}
    {f(2, 'file', 'Rendu et réconciliation')}
    {f(2, 'pdf', 'Cours 4 — hooks', 'pdf')}
    {d(1, 'Réseaux', True)}
    {f(2, 'pdf', 'TCP-IP, poly', 'pdf')}
    {f(2, 'file', 'Fiche — couches')}
    {d(1, 'Algorithmique', False)}
    {d(0, 'Projets', False)}
    {d(0, 'Mémoire', False)}
    <div class="bottom">
      {nav('trash', 'trash', 'Corbeille', '3')}
      {nav('settings', 'gear', 'Paramètres')}
      {nav('help', 'help', 'Aide')}
    </div>
  </aside>"""


def ai_panel(active='claude', site='claude.ai', convo='', ctx=None):
    ctx = ctx or [('file', 'useEffect.html'), (None, 'Sélection, 4 lignes')]
    chips = ''.join(f'<span>{ico(i, "i s") if i else ""}{t}</span>' for i, t in ctx)
    provs = [('claude', 'cl', 'C', 'Claude'), ('chatgpt', 'gp', 'G', 'ChatGPT'), ('gemini', 'ge', 'G', 'Gemini'), ('agent', 'lo', 'A', 'Local')]
    tabs = ''.join(
        f'<div class="prov{" on" if k == active else ""}"><span class="mark {c}">{l}</span>{name}</div>'
        for k, c, l, name in provs
    )
    return f"""
  <aside class="ai">
    <div class="h">{tabs}</div>
    <div class="sub"><span class="lock">{ico('lock', 'i s')}</span>{site}<span class="grow"></span><span class="ib">{ico('reload')}</span><span class="ib">{ico('x')}</span></div>
    <div class="web">{convo}</div>
    <div class="compose">
      <div class="ctx">{chips}</div>
      <div class="in">Écrire à {dict((k, n) for k, _, _, n in provs)[active]}</div>
      <div class="f"><span>Joint au message</span><span class="send">{ico('send')}</span></div>
    </div>
  </aside>"""


def ai_rail(active='claude'):
    marks = [('claude', 'cl', 'C'), ('chatgpt', 'gp', 'G'), ('gemini', 'ge', 'G'), ('agent', 'lo', 'A')]
    slots = ''.join(f'<span class="slot{" on" if k == active else ""}"><span class="mark {c}">{l}</span></span>' for k, c, l in marks)
    return f'<aside class="ai rail">{slots}</aside>'


def page(name, title, desc, body, app_cls=''):
    html = f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{title}</title>
<link rel="stylesheet" href="e.css">
<!-- {desc} -->
</head>
<body>
{SPRITE}
<div class="app{app_cls}">
{body}
</div>
</body>
</html>
"""
    (HERE / f'{name}.html').write_text(html, encoding='utf-8')


import e_pages  # noqa: E402  (les trois écrans, à côté)

e_pages.build(page, side, ai_panel, ai_rail, ico)
