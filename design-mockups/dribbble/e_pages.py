# Les trois écrans de la série E (assemblés par build_e.py)


def build(page, side, ai_panel, ai_rail, ico):
    # ---------- E1 : note HTML, code et aperçu, Claude ouvert ----------
    code = [
        ('', '&lt;<span class="t">h1</span>&gt;Hooks React : useEffect&lt;/<span class="t">h1</span>&gt;'),
        ('', '&lt;<span class="t">p</span>&gt;Un effet s’exécute après le rendu.'),
        ('', '  Les dépendances décident quand il repart.&lt;/<span class="t">p</span>&gt;'),
        ('', ''),
        ('', '&lt;<span class="t">h2</span>&gt;Abonnement avec nettoyage&lt;/<span class="t">h2</span>&gt;'),
        ('', '&lt;<span class="t">pre</span>&gt;&lt;<span class="t">code</span>&gt;<span class="fn">useEffect</span>(() <span class="kw">=&gt;</span> {'),
        ('', '  <span class="kw">const</span> id = <span class="fn">setInterval</span>(tick, <span class="nb">1000</span>)'),
        ('', '  <span class="kw">return</span> () <span class="kw">=&gt;</span> <span class="fn">clearInterval</span>(id)'),
        ('', '}, [tick])&lt;/<span class="t">code</span>&gt;&lt;/<span class="t">pre</span>&gt;'),
        ('', ''),
        ('link', '&lt;<span class="t">div</span> <span class="a">class</span>=<span class="v">"step"</span>&gt;'),
        ('link cur', '  &lt;<span class="t">b</span>&gt;Règle&lt;/<span class="t">b</span>&gt;'),
        ('link', '  &lt;<span class="t">p</span>&gt;Un effet par préoccupation.&lt;/<span class="t">p</span>&gt;'),
        ('link', '&lt;/<span class="t">div</span>&gt;'),
        ('', ''),
        ('', '&lt;<span class="t">div</span> <span class="a">class</span>=<span class="v">"note"</span>&gt;'),
        ('', '  Sans dépendances, l’effet repart'),
        ('', '  après chaque rendu.'),
        ('', '&lt;/<span class="t">div</span>&gt;'),
        ('', ''),
        ('', '<span class="cm">&lt;!-- Source : Cours 4 — hooks, p. 12 --&gt;</span>'),
        ('', '&lt;<span class="t">a</span> <span class="a">href</span>=<span class="st">"cours-4.pdf#page=12"</span>&gt;p. 12&lt;/<span class="t">a</span>&gt;'),
    ]
    lines = ''.join(
        f'<div class="ln {c}"><span class="g">{n}</span><span>{t}</span></div>'
        for n, (c, t) in enumerate(code, 1)
    )
    convo_claude = """
      <div class="q">Explique la différence avec useLayoutEffect, en m’appuyant sur la note jointe.</div>
      <div class="ans">
        <p><code>useLayoutEffect</code> s’exécute après la mise à jour du DOM mais avant que l’écran soit peint : il bloque l’affichage.</p>
        <p>Dans ta note, l’abonnement à <code>setInterval</code> n’a pas besoin de mesurer le DOM, donc <code>useEffect</code> est le bon choix.</p>
<pre>useLayoutEffect(() =&gt; {
  setTop(ref.current.offsetHeight)
}, [])</pre>
      </div>"""
    main1 = f"""
  <main class="main">
    <div class="tabs">
      <div class="tab on">useEffect{ico('x', 'i x')}</div>
      <div class="tab"><span class="kind">pdf</span>Cours 4 — hooks{ico('x', 'i x')}</div>
      <div class="tab">Fiche — couches</div>
    </div>
    <div class="tools">
      <div class="path">Cours {ico('right', 'i s')} React {ico('right', 'i s')} <b>useEffect.html</b></div>
      <span class="grow"></span>
      <div class="seg"><span>{ico('code')}Code</span><span class="on">{ico('cols')}Côte à côte</span><span>{ico('eye')}Aperçu</span></div>
      <span class="btn">{ico('clock')}Historique</span>
      <span class="btn">{ico('export')}Exporter</span>
      <span class="ib">{ico('more')}</span>
    </div>
    <div class="split">
      <div class="editor">{lines}</div>
      <div class="preview">
        <div class="tags"><span>react</span><span>révisions</span></div>
        <h1>Hooks React : useEffect</h1>
        <div class="meta">Modifiée il y a 4 minutes</div>
        <p>Un effet s’exécute <strong>après</strong> le rendu. Les dépendances décident quand il repart.</p>
        <h2>Abonnement avec nettoyage</h2>
<pre><span class="fn">useEffect</span>(() <span class="kw">=&gt;</span> {{
  <span class="kw">const</span> id = <span class="fn">setInterval</span>(tick, <span class="nb">1000</span>)
  <span class="kw">return</span> () <span class="kw">=&gt;</span> <span class="fn">clearInterval</span>(id)
}}, [tick])</pre>
        <div class="blk step hl"><span class="cls">.step</span><b>Règle</b><p>Un effet par préoccupation.</p></div>
        <div class="blk note">Sans dépendances, l’effet repart après chaque rendu.</div>
        <p>Source : <a>Cours 4 — hooks, p. 12</a></p>
      </div>
    </div>
    <div class="status">
      <span class="st-ok"><i></i>Enregistré</span><span>HTML</span>
      <span class="r"><span>412 mots</span><span>Ligne 12, colonne 5</span><span>UTF-8</span></span>
    </div>
  </main>"""
    page('e1', 'E1 — Note, code et aperçu',
         'E1 : D3 améliorée. Tout le menu réel (Tableau, YouTube, Brouillons, import PDF), PDF dans l’arbre, '
         'onglets de types mêlés, panneau IA avec Claude / ChatGPT / Gemini / Agent local.',
         side(active_file='useEffect') + main1 + ai_panel('claude', 'claude.ai', convo_claude))

    # ---------- E2 : PDF à côté de la note, IA repliée ----------
    main2 = f"""
  <main class="main">
    <div class="tabs">
      <div class="tab"><span class="kind">html</span>useEffect</div>
      <div class="tab on"><span class="kind">pdf</span>Cours 4 — hooks{ico('x', 'i x')}</div>
    </div>
    <div class="tools">
      <div class="path">Cours {ico('right', 'i s')} React {ico('right', 'i s')} <b>Cours 4 — hooks.pdf</b></div>
      <span class="grow"></span>
      <span class="ib">{ico('left')}</span><span class="btn" style="color:var(--text)">12 / 38</span><span class="ib">{ico('right')}</span>
      <span class="vsep"></span>
      <span class="ib">{ico('zoomout')}</span><span class="btn">110 %</span><span class="ib">{ico('zoomin')}</span>
      <span class="ib">{ico('rotate')}</span>
      <span class="vsep"></span>
      <span class="btn">{ico('cols')}Note à côté</span>
      <span class="ib">{ico('openext')}</span>
      <span class="ib">{ico('more')}</span>
    </div>
    <div class="split" style="grid-template-columns: 1.25fr 1fr">
      <div class="pdfwrap">
        <div class="thumbs">
          <div class="thumb"></div><small>11</small>
          <div class="thumb on"></div><small>12</small>
          <div class="thumb"></div><small>13</small>
          <div class="thumb"></div><small>14</small>
          <div class="thumb"></div><small>15</small>
        </div>
        <div class="pageview">
          <div class="paper">
            <h3>4.2 Effets et cycle de vie</h3>
            <p>Un composant décrit l’interface à partir de son état. Tout ce qui sort de ce calcul, comme un abonnement, un minuteur ou une requête, est un effet de bord.</p>
            <p><mark>React exécute les effets après avoir validé le rendu dans le DOM, ce qui garantit que l’effet voit l’interface à jour.</mark> La fonction renvoyée par l’effet est appelée avant l’exécution suivante et au démontage.</p>
            <p>Le tableau de dépendances liste les valeurs lues par l’effet. S’il est vide, l’effet ne s’exécute qu’une fois, après le premier rendu.</p>
            <p>Erreur fréquente : oublier une dépendance. L’effet lit alors une valeur figée, issue d’un rendu précédent.</p>
          </div>
          <div class="pop" style="left: 92px; top: 112px">
            <span class="on">{ico('quote')}Insérer dans la note</span>
            <span>{ico('copy')}Copier la citation</span>
            <span><i class="sw" style="background:#e5b55c"></i><i class="sw" style="background:#5cc58a"></i><i class="sw" style="background:#8ab0f6"></i></span>
          </div>
        </div>
      </div>
      <div class="preview" style="border-left:1px solid var(--line)">
        <div class="meta" style="margin:0 0 10px">Note à côté : useEffect</div>
        <h1>Hooks React : useEffect</h1>
        <h2>Ce que dit le cours</h2>
        <blockquote class="cite">React exécute les effets après avoir validé le rendu dans le DOM, ce qui garantit que l’effet voit l’interface à jour.<small>Cours 4 — hooks, p. 12</small></blockquote>
        <h2>Abonnement avec nettoyage</h2>
<pre><span class="fn">useEffect</span>(() <span class="kw">=&gt;</span> {{
  <span class="kw">const</span> id = <span class="fn">setInterval</span>(tick, <span class="nb">1000</span>)
  <span class="kw">return</span> () <span class="kw">=&gt;</span> <span class="fn">clearInterval</span>(id)
}}, [tick])</pre>
        <div class="blk note">Sans dépendances, l’effet repart après chaque rendu.</div>
      </div>
    </div>
    <div class="status">
      <span>PDF, 38 pages</span><span>3 surlignages</span>
      <span class="r"><span>Citation insérée dans useEffect.html</span></span>
    </div>
  </main>"""
    page('e2', 'E2 — PDF et note côte à côte',
         'E2 : un PDF importé ouvert à côté de sa note. Sélection dans le PDF : insérer la citation (avec la page) '
         'dans la note. Panneau IA replié en rail pour laisser la place.',
         side(active_file='Cours 4 — hooks') + main2 + ai_rail('claude'), ' rail')

    # ---------- E3 : YouTube, notes horodatées, Gemini ----------
    convo_gemini = """
      <div class="q">Résume la partie de 6:40 à 12:00 en trois points pour ma fiche.</div>
      <div class="ans">
        <p>1. Les effets servent à synchroniser le composant avec un système extérieur.</p>
        <p>2. Chaque rendu a ses propres props et son propre état : l’effet voit ceux du rendu qui l’a créé.</p>
        <p>3. Le nettoyage s’exécute avant l’effet suivant, pas seulement au démontage.</p>
      </div>"""
    main3 = f"""
  <main class="main">
    <div class="tabs">
      <div class="tab on">{ico('play', 'i s')}A Complete Guide to useEffect{ico('x', 'i x')}</div>
      <div class="tab">{ico('play', 'i s')}Recherche : react hooks</div>
      <div class="tab" style="border-right:0"><span class="ib" style="width:24px;height:24px">{ico('plus')}</span></div>
    </div>
    <div class="yt">
      <div class="ytbar">
        <span class="ib">{ico('left')}</span><span class="ib">{ico('right')}</span><span class="ib">{ico('reload')}</span><span class="ib">{ico('home')}</span>
        <div class="url">{ico('lock', 'i s')}youtube.com/watch?v=…</div>
        <span class="btn">{ico('clock')}Historique</span>
        <span class="btn">{ico('bookmark')}Raccourci</span>
        <span class="ib">{ico('link')}</span><span class="ib">{ico('openext')}</span>
      </div>
      <div class="ytbody">
        <div class="player">
          <div class="video"><div class="play"><i>{ico('play')}</i></div><span class="time">7:12 / 18:54</span><div class="bar"><b></b></div></div>
          <div class="vt">A Complete Guide to useEffect</div>
          <div class="vm">Conférence, 18 min</div>
          <div class="shorts"><span>Hooks, playlist</span><span>Algo, cours du jeudi</span><span>Réseaux, révisions</span><span>{ico('plus', 'i s')}</span></div>
        </div>
        <div class="vnotes">
          <div class="hd">{ico('file')}Notes de la vidéo<span class="grow"></span><span class="ib">{ico('more')}</span></div>
          <div class="stamp"><a>1:05</a><p>Penser en synchronisation, pas en cycle de vie.</p></div>
          <div class="stamp"><a>4:30</a><p>Chaque rendu a ses propres props et son état.</p></div>
          <div class="stamp"><a>6:40</a><p>Le nettoyage s’exécute avant l’effet suivant.</p></div>
          <div class="addts">{ico('plus', 'i s')}Ajouter une note à 7:12</div>
        </div>
      </div>
    </div>
    <div class="status">
      <span>YouTube</span><span>Notes enregistrées dans Cours / React / useEffect-video.html</span>
      <span class="r"><span>3 repères</span></span>
    </div>
  </main>"""
    page('e3', 'E3 — YouTube et notes horodatées',
         'E3 : l’espace YouTube (onglets, historique, raccourcis) avec des notes horodatées et Gemini ouvert.',
         side(active_view='youtube', active_file=None) + main3 + ai_panel('gemini', 'gemini.google.com', convo_gemini, [('play', 'Vidéo, 6:40 à 12:00'), ('file', 'Notes de la vidéo')]))
