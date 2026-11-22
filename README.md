<p align="center">
  <img src="docs/readme/banner.svg" alt="NOTE-APP : vos notes, vos fichiers, votre machine" width="100%">
</p>

<p align="center">
  <strong>Prendre des notes comme dans un traitement de texte, garder des fichiers HTML propres, ne rien envoyer nulle part.</strong>
</p>

<p align="center">
  <img alt="Windows 11" src="https://img.shields.io/badge/Windows-11-0078D4?style=flat-square&logo=windows11&logoColor=white">
  <img alt="Electron 39" src="https://img.shields.io/badge/Electron-39-47848F?style=flat-square&logo=electron&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white">
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Vite 7" src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white">
  <img alt="Tests Vitest" src="https://img.shields.io/badge/tests-700%2B%20Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white">
  <img alt="100 % local" src="https://img.shields.io/badge/donn%C3%A9es-100%25%20locales-6a9955?style=flat-square">
  <a href="LICENSE"><img alt="Licence : tous droits réservés" src="https://img.shields.io/badge/licence-tous%20droits%20r%C3%A9serv%C3%A9s-c586c0?style=flat-square"></a>
</p>

<p align="center">
  <a href="#en-bref">En bref</a> ·
  <a href="#démarrage-rapide">Démarrage rapide</a> ·
  <a href="#prise-en-main">Prise en main</a> ·
  <a href="#fonctionnalités">Fonctionnalités</a> ·
  <a href="#raccourcis-clavier">Raccourcis</a> ·
  <a href="#vos-notes-sont-protégées">Protection</a> ·
  <a href="#développement">Développement</a> ·
  <a href="#où-sont-les-données">Données</a>
</p>

---

## En bref

NOTE-APP est une application de bureau pour Windows 11. Vos notes sont de **simples fichiers HTML ou
Markdown** rangés dans des dossiers que vous choisissez. Il n'y a ni compte, ni cloud, ni base de données.
Vous écrivez **directement dans la page mise en forme**, et le fichier reste du HTML propre, lisible dans
n'importe quel navigateur.

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>✍️ Écrire</h3>
      Aperçu éditable, menu de blocs « / », tableaux, cartes, canvas, listes et tailles de texte comme
      dans Word.
    </td>
    <td width="33%" valign="top">
      <h3>🗂️ Organiser</h3>
      Plusieurs coffres (un dossier de notes chacun), favoris, tags, recherche, liens entre notes mis à
      jour au renommage.
    </td>
    <td width="33%" valign="top">
      <h3>🛡️ Garder</h3>
      Écritures atomiques, historique « Time Travel », corbeille, détection des modifications externes.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>📄 Lire</h3>
      Lecteur PDF intégré avec surlignages, et citations envoyées dans une note avec le lien vers la page.
    </td>
    <td valign="top">
      <h3>📤 Partager</h3>
      Export en PDF, DOCX ou HTML autonome. Les chapitres commencent sur une nouvelle page.
    </td>
    <td valign="top">
      <h3>🤖 Assister</h3>
      Claude, ChatGPT et Gemini dans un panneau, plus un copilote et un agent <a href="https://ollama.com">Ollama</a> en local.
    </td>
  </tr>
</table>

## Démarrage rapide

> Prérequis : Windows 11, [Node.js](https://nodejs.org) 24 et Git.

```powershell
git clone https://github.com/4ure1/NOTE-APP.git note-app
cd note-app
npm install
npm run dev:safe
```

`dev:safe` ouvre l'application sur les notes de test du dépôt (`test-vault/`), jamais sur vos vraies
notes. Pour construire l'installateur Windows : `npm run build:win` (résultat dans `dist/`).

## Prise en main

### 1. Choisir son coffre

Au premier lancement, une visite guidée présente l'essentiel et demande **où ranger les notes** : le
dossier proposé (`%USERPROFILE%\Notes`) ou n'importe quel autre, par exemple un dossier OneDrive ou un
disque externe.

Comme dans Obsidian, chaque dossier de notes est un **coffre**. Le menu en bas de la barre latérale permet
de passer d'un coffre à l'autre, d'en créer un, d'ouvrir un dossier existant comme coffre, ou d'en retirer
un de la liste. Retirer un coffre ne supprime aucun fichier. La même gestion se trouve dans
**Paramètres › Coffres**.

<p align="center">
  <img src="docs/readme/visite.svg" alt="La fenêtre de bienvenue fait défiler ses écrans : Bienvenue, Écrire, Relier" width="100%">
</p>

### 2. Créer une note

`Ctrl+N` crée une note. Sans extension, le nom devient une page **HTML** (`Ma note` → `Ma note.html`).
Tapez `nom.md` pour une note Markdown. Chaque nouvelle note est reliée au thème partagé et commence par
quelques repères.

### 3. Écrire avec le menu « / »

Tapez `/` n'importe où pour ouvrir le menu des blocs. Un nombre choisit la taille du bloc :

| Tapez | Vous obtenez |
|---|---|
| `/table-3-2` | Un tableau de 3 colonnes et 2 lignes |
| `/cards-4` · `/cardf-4` | 4 cartes (`.step`) · 4 cartes canvas colorées |
| `/canvas-3` | Un canvas de 3 cartes reliables par des flèches |
| `/ul-5` · `/ol-5` · `/qcm-4` | Une liste à puces, une liste numérotée, un QCM |
| `/divider` · `/chapitre` | Un trait de séparation · un séparateur de chapitre titré |
| `/ho` `/hg` `/hb` `/hr` | Texte orange, vert, bleu, rouge (couleur = initiale) |
| `/g` `/gr` `/go` `/gb` | Gras normal, rouge, orange, bleu |

<p align="center">
  <img src="docs/readme/ecrire.svg" alt="On tape /table-3-2, le menu des blocs s'ouvre, puis un tableau apparaît" width="100%">
</p>

Dans un snippet, `Tab` passe au champ suivant. Après `/ul`, `Entrée` va au deuxième élément tant qu'il n'a
pas été modifié.

L'éditeur garde le code propre : `Entrée` crée de vrais paragraphes (jamais de `<br>` en série), un bloc
n'est jamais glissé dans un paragraphe, et un collage depuis le web garde la structure mais pas les
styles. `Ctrl+Z` annule tout, mot par mot.

### 4. Mettre en forme

Sélectionnez du texte : une barre de mise en forme apparaît.

- **Couleur et surlignage**, gras, italique, souligné.
- **Taille en points, comme dans Word** : un menu de 8 à 72 pt, avec `A−` et `A+` pour passer à la taille
  voisine.
- **Police** du passage : serif, sans serif ou chasse fixe. La police de toutes les notes se choisit dans
  **Paramètres › Apparence**, parmi plus de 25 polices de Windows (rien à télécharger).

Un **clic droit dans une liste** change la forme des puces (pleine, creuse, carré, sans puce) ou des
numéros (1, a, A, i, I), et la couleur des puces. Tout est posé avec des classes du thème, jamais en style
en dur.

### 5. Déplacer, sélectionner, colorer

La poignée **⠿** à gauche d'un bloc le déplace : le bloc suit la souris et une ligne montre où il sera
posé. Un clic sur la poignée sélectionne le bloc, et `Ctrl+clic` en ajoute d'autres. Ensuite, `Suppr` les
supprime et `Ctrl+D` les duplique. Dans un tableau, un clic droit colore les cases et ajoute, retire,
divise ou fusionne lignes et colonnes.

<p align="center">
  <img src="docs/readme/blocs.svg" alt="Une carte glissée à une autre place, puis un clic droit qui colore deux cases d'un tableau" width="100%">
</p>

### 6. Relier ses idées dans un canvas

`/canvas-4` place des cartes librement. Tirez un point du bord d'une carte vers une autre pour créer une
flèche souple, qui suit les cartes quand on les déplace. Un double-clic dans le vide crée une nouvelle
carte. Tout reste du HTML et du SVG statiques, lisibles dans un navigateur comme à l'export.

<p align="center">
  <img src="docs/readme/canvas.svg" alt="Une flèche souple se dessine entre deux cartes d'un canvas" width="100%">
</p>

## Fonctionnalités

| | |
|---|---|
| **Notes HTML** | Design system sombre, éditeur Monaco + aperçu éditable, trois affichages (code, côte à côte, aperçu), zoom, plan de la note, mode zen et plein écran |
| **Notes Markdown** | Éditeur @uiw/react-md-editor |
| **Coffres** | Plusieurs dossiers de notes, changement en un clic (l'application redémarre sur le coffre choisi) |
| **Lecteur PDF** | Surlignages, commentaires, citations insérées dans une note avec le lien vers la page |
| **Time Travel** | Versions successives de chaque note, restaurables |
| **Corbeille et liens** | Renommage et déplacement avec mise à jour automatique des liens entre notes (annulable) |
| **Export** | PDF, DOCX, HTML autonome |
| **Tableau** | Vue en colonnes des notes par statut |
| **Assistants** | Claude, ChatGPT, Gemini et YouTube dans l'application, copilote et agent Ollama en local |
| **Personnalisation** | Thèmes de l'interface, police des notes, snippets et raccourcis modifiables |

## Raccourcis clavier

Tous les raccourcis se modifient dans **Paramètres › Raccourcis**.

<details>
<summary><strong>Voir les raccourcis par défaut</strong></summary>

| Raccourci | Action |
|---|---|
| `Ctrl+N` | Nouvelle note |
| `Ctrl+P` | Rechercher dans les notes |
| `Ctrl+R` | Notes récentes |
| `Ctrl+E` | Alterner Code / Côte à côte / Aperçu |
| `Ctrl+1` · `Ctrl+2` · `Ctrl+3` | Code seul · Côte à côte · Aperçu seul |
| `Ctrl+B` | Afficher ou masquer la barre latérale |
| `Ctrl+J` · `Ctrl+I` | Afficher l'assistant · changer d'assistant |
| `Ctrl+Maj+F` | Plein écran |
| `Ctrl+Maj+Entrée` | Mode zen |
| `Ctrl+Maj+O` | Plan de la note |
| `Ctrl+Alt+H` | Historique des versions |
| `Ctrl+Maj+E` | Exporter la note |
| `Ctrl+Maj+S` | Ajouter ou retirer des favoris |
| `Ctrl+Maj+T` · `Ctrl+Maj+Y` | Ouvrir le Tableau · ouvrir YouTube |
| `Ctrl++` · `Ctrl+-` · `Ctrl+0` | Zoom avant · arrière · 100 % |
| `Ctrl+,` | Paramètres |
| `Shift+Alt+F` | Réindenter le HTML de la note (seul reformatage, toujours sur demande) |

</details>

## Vos notes sont protégées

<p align="center">
  <img src="docs/readme/sauvegarde.svg" alt="Sauvegarde atomique : modification, fichier temporaire forcé sur disque, puis remplacement de la note d'un seul coup" width="100%">
</p>

- **Aucune écriture sans votre action.** Ouvrir, cliquer, défiler ou quitter l'aperçu ne touche pas au
  fichier.
- **Écritures atomiques.** Chaque sauvegarde passe par un fichier temporaire, puis remplace la note d'un
  coup. Une coupure de courant, ou un fichier verrouillé par un antivirus ou OneDrive, ne laisse jamais une
  note vide ou à moitié écrite. L'encodage, le BOM et les fins de ligne d'origine sont conservés.
- **Pas d'écrasement silencieux.** Si une note a été modifiée ailleurs (autre éditeur, agent),
  l'application propose de **recharger**, de **garder votre version** ou d'**enregistrer une copie**.
- **Rien n'est perdu à la fermeture.** La saisie en cours est enregistrée avant de quitter, y compris à
  l'arrêt de Windows.
- **Restaurer sans risque.** Avant de restaurer une ancienne version, l'état actuel est d'abord sauvegardé
  dans l'historique.

## Développement

> [!WARNING]
> Sans configuration, l'application travaille sur le **vrai** dossier de notes. En développement, lancez-la
> toujours avec `npm run dev:safe`. Évitez `npm run dev` et `npm start`.

`dev:safe` définit `NOTE_APP_NOTES_DIR=./test-vault`. Le titre de la fenêtre se termine alors par
`[TEST-VAULT]`, et le choix du dossier comme la gestion des coffres sont désactivés.

| Commande | Rôle |
|---|---|
| `npm run dev:safe` | Lance l'application en développement sur `test-vault/` |
| `npm run typecheck` | Vérifie les types (processus principal et interface) ; doit rester à 0 erreur |
| `npm test` | Tests Vitest (ils n'écrivent que dans le dossier temporaire du système) |
| `npx eslint <fichiers>` | Lint ciblé sur les fichiers modifiés (le dépôt a une dette de lint connue) |
| `npx electron-vite build` | Compile l'application dans `out/` |
| `npm run build:win` | Construit l'installateur Windows dans `dist/` |

Les scripts `build:mac` et `build:linux` existent, mais ces plateformes ne sont ni testées ni prises en
charge.

**Style du code :** Prettier, sans points-virgules, guillemets simples, largeur 100. Environnement
conseillé : VS Code avec les extensions ESLint et Prettier. Les règles du projet (sécurité, écritures,
conventions, pièges connus) sont décrites dans [`CLAUDE.md`](CLAUDE.md).

<details>
<summary><strong>Organisation du code</strong></summary>

| Dossier | Contenu |
|---|---|
| `src/main/` | Processus principal : fichiers, fenêtres, coffres, sécurité, historique, export, agent Ollama |
| `src/preload/` | Pont entre l'interface et le processus principal (`window.api`, un canal par méthode) |
| `src/renderer/` | Interface React : application, éditeurs, aperçu, lecteur PDF, panneaux |
| `src/shared/` | Logique pure partagée et testée : liens, chemins, coffres, nettoyage HTML, outils de l'aperçu |
| `test-vault/` | Notes de test utilisées par `dev:safe`, dont des notes de test de sécurité et de sauvegarde |
| `docs/` | Spécification cible (`SPEC.md`), note de référence du design system, images du README |

</details>

## Où sont les données

Tout se trouve dans le dossier du coffre ouvert. La liste des coffres et la visite déjà vue sont gardées à
part, dans le dossier de données de l'application (`app-setup.json`).

| Élément | Contenu |
|---|---|
| `*.html`, `*.md`, `*.pdf` | Vos notes et documents |
| `*.pdf.annotations.json` | Surlignages et commentaires d'un PDF |
| `.history/` | Versions successives des notes (Time Travel) |
| `.trash/` | Corbeille |
| `.recovery/` | Écritures interrompues, récupérées au démarrage après un arrêt brutal |
| `.snippets/snippets.json` | Vos blocs du menu « / » (les nouveaux blocs par défaut s'y ajoutent sans le modifier) |
| `.templates/` | Modèles de notes |
| `.theme/notes.css` | Thème partagé auquel se relient les notes (géré par l'application) |
| `.config.json` | Favoris, tags, statuts et réglages |

> [!TIP]
> Sauvegarder le dossier d'un coffre suffit à sauvegarder toutes ses notes et leur historique.

## Sécurité

- Tout chemin reçu par l'interface est confiné au dossier de notes. Seuls les dossiers choisis dans la
  fenêtre de sélection du système, ou déjà enregistrés comme coffres, sont acceptés.
- L'application n'ouvre dans le système que des adresses `http`, `https` et `mailto`. Les panneaux web ne
  peuvent ni charger de code local ni activer Node.js.
- Aucune ressource de l'interface n'est chargée depuis Internet : polices, MathJax et pdf.js sont
  embarqués.
- **Travail en cours :** isolation complète du JavaScript contenu dans les notes HTML. En attendant,
  n'ouvrez pas de note HTML d'origine inconnue.

`test-vault/securite/note-piegee.html` est une note de test de sécurité : ne la copiez jamais hors de
`test-vault/`.

## Auteur et licence

Conçu et développé par **[4URE1](https://github.com/4ure1)**. Dépôt :
[github.com/4ure1/NOTE-APP](https://github.com/4ure1/NOTE-APP).

© 2026 4URE1. Tous droits réservés : voir [`LICENSE`](LICENSE). Aucune copie, modification ni
redistribution sans autorisation écrite de l'auteur.
