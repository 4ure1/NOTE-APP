<p align="center">
  <img src="docs/readme/banner.svg" alt="NOTE-APP : vos notes, vos fichiers, votre machine" width="100%">
</p>

<p align="center">
  <strong>Une application Windows pour prendre des notes comme dans un traitement de texte, en gardant de simples fichiers sur votre ordinateur.</strong>
</p>

<p align="center">
  <img alt="Statut : en développement" src="https://img.shields.io/badge/statut-en%20d%C3%A9veloppement-e0823d?style=flat-square">
  <img alt="Windows 11" src="https://img.shields.io/badge/Windows-11-0078D4?style=flat-square&logo=windows11&logoColor=white">
  <img alt="100 % local" src="https://img.shields.io/badge/donn%C3%A9es-100%25%20locales-6a9955?style=flat-square">
  <img alt="Codé avec l'IA" src="https://img.shields.io/badge/cod%C3%A9%20avec-l'IA-a371f7?style=flat-square">
  <img alt="Electron 39" src="https://img.shields.io/badge/Electron-39-47848F?style=flat-square&logo=electron&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white">
  <a href="LICENSE"><img alt="Licence MIT" src="https://img.shields.io/badge/licence-MIT-c586c0?style=flat-square"></a>
</p>

<p align="center">
  <a href="#à-savoir-avant-de-commencer">À savoir</a> ·
  <a href="#installer-note-app">Installer</a> ·
  <a href="#premiers-pas-en-5-minutes">Premiers pas</a> ·
  <a href="#ce-que-fait-lapplication">Ce qu'elle fait</a> ·
  <a href="#en-cas-de-problème">Dépannage</a> ·
  <a href="#raccourcis-clavier">Raccourcis</a> ·
  <a href="#pour-les-développeurs">Développeurs</a>
</p>

---

## Pourquoi NOTE-APP ?

La plupart des applications de notes vous obligent à choisir. Soit vous écrivez dans un joli éditeur, et
vos notes restent enfermées dans son format ou son cloud. Soit vous gardez des fichiers simples, et vous
écrivez du code au lieu d'écrire vos notes.

NOTE-APP fait les deux :

- **Vos notes sont de simples fichiers** HTML (ou Markdown), rangés dans un dossier de votre ordinateur.
  Vous pouvez les ouvrir dans n'importe quel navigateur, les copier, les sauvegarder, les mettre sur
  OneDrive. Pas de compte, pas de cloud, pas de base de données.
- **Vous écrivez directement dans la page mise en forme**, comme dans Word : titres, tableaux, cartes,
  listes, couleurs, sans jamais toucher au code (il reste disponible si vous le voulez).
- **Rien ne se perd** : chaque note a son historique de versions, une corbeille, et les sauvegardes sont
  protégées contre les coupures de courant.

C'est pensé pour les **notes de cours** et de travail : des pages structurées, colorées, avec des PDF à
côté, qu'on relit et qu'on exporte.

## À savoir avant de commencer

> [!IMPORTANT]
> **NOTE-APP est un projet personnel en cours de développement.** Il n'est pas terminé : certaines
> fonctions sont encore en chantier et des bugs restent possibles. Gardez une copie de vos notes
> importantes.

> [!NOTE]
> **Le projet est « vibe-codé ».** Il a été conçu et dirigé par son auteur, et une grande partie du code a
> été écrite avec l'aide d'une IA (Claude Code). Les choix, les tests et les vérifications restent ceux de
> l'auteur. Le code est couvert par plus de 700 tests automatiques.

- **Windows 11 uniquement.** L'application n'est ni testée ni prévue pour macOS ou Linux.
- **Pas encore d'installateur prêt à télécharger.** Pour l'instant, on l'installe à partir du code source
  (une dizaine de minutes, guidées ci-dessous).
- **N'ouvrez pas de note HTML venue d'inconnus.** L'isolation du JavaScript contenu dans les notes est un
  chantier en cours.

## Installer NOTE-APP

### Ce qu'il vous faut

| Outil | Pourquoi | Où le trouver |
|---|---|---|
| **Windows 11** | Le seul système pris en charge | — |
| **Node.js 24** (ou plus récent, version LTS conseillée) | Construit l'application | [nodejs.org](https://nodejs.org) : bouton « LTS », installer avec les options par défaut |
| **Git** | Télécharge le code | [git-scm.com](https://git-scm.com/download/win), options par défaut |
| Environ **2 Go** d'espace libre | Les outils de construction (`node_modules`) | — |
| *Facultatif :* **Ollama** | Le copilote et l'agent IA locaux | [ollama.com](https://ollama.com), voir plus bas |

Pour vérifier que Node.js et Git sont bien installés, ouvrez **PowerShell** (menu Démarrer › tapez
« PowerShell ») et tapez :

```powershell
node --version
git --version
```

Chaque commande doit afficher un numéro de version. Sinon, fermez et rouvrez PowerShell après
l'installation.

### Construire et installer

Dans PowerShell, copiez ces commandes une par une :

```powershell
cd $HOME
git clone https://github.com/4ure1/NOTE-APP.git note-app
cd note-app
npm install
npm run build:win
```

`npm install` télécharge les outils (quelques minutes). `npm run build:win` construit l'installateur
(quelques minutes aussi). À la fin, ouvrez le dossier `note-app\dist` et lancez
**`note-app-1.0.0-setup.exe`**.

> [!WARNING]
> L'installateur n'est pas signé numériquement, donc Windows affiche **« Windows a protégé votre
> ordinateur »** (SmartScreen). Cliquez sur **Informations complémentaires**, puis **Exécuter quand même**.
> C'est normal pour une application qui ne vient pas d'un éditeur enregistré.

Un raccourci **note-app** est créé sur le bureau et dans le menu Démarrer.

### Mettre à jour plus tard

```powershell
cd $HOME\note-app
git pull
npm install
npm run build:win
```

Puis relancez le nouvel installateur dans `dist`. Vos notes ne sont pas touchées : elles vivent dans leur
propre dossier, jamais dans celui de l'application.

### Désinstaller

**Paramètres Windows › Applications › Applications installées › note-app › Désinstaller.** Vos notes
restent dans leur dossier.

## Premiers pas en 5 minutes

### 1. Choisir où ranger vos notes

Au premier lancement, une visite guidée présente l'application et demande **où ranger les notes** :
le dossier proposé (`Notes` dans votre dossier utilisateur, soit `%USERPROFILE%\Notes`) ou n'importe quel
autre, par exemple un dossier OneDrive pour les retrouver sur plusieurs PC.

<p align="center">
  <img src="docs/readme/visite.svg" alt="La fenêtre de bienvenue fait défiler ses écrans : Bienvenue, Écrire, Relier" width="100%">
</p>

Ce dossier s'appelle un **coffre**. Vous pouvez en avoir plusieurs (un pour les cours, un pour le
travail…) et passer de l'un à l'autre avec le menu en bas de la barre latérale.

### 2. Créer une note

Appuyez sur **`Ctrl+N`** et donnez un nom. La note est une page HTML (`Ma note.html`). Pour une note
Markdown, terminez le nom par `.md`.

### 3. Écrire avec le menu « / »

Tapez **`/`** n'importe où dans la note : un menu de blocs s'ouvre. Tapez quelques lettres pour filtrer,
puis `Entrée`.

| Tapez | Vous obtenez |
|---|---|
| `/table-3-2` | Un tableau de 3 colonnes et 2 lignes |
| `/ul-5` · `/ol-5` | Une liste à puces · une liste numérotée de 5 éléments |
| `/cards-4` | 4 cartes côte à côte |
| `/canvas-3` | 3 cartes libres, reliables par des flèches |
| `/qcm-4` | Un QCM de 4 questions |
| `/divider` · `/chapitre` | Un trait de séparation · un nouveau chapitre (nouvelle page à l'export PDF) |
| `/hr` `/hg` `/hb` `/ho` | Texte rouge, vert, bleu, orange (la couleur = son initiale) |

<p align="center">
  <img src="docs/readme/ecrire.svg" alt="On tape /table-3-2, le menu des blocs s'ouvre, puis un tableau apparaît" width="100%">
</p>

Dans un bloc inséré, **`Tab`** passe au champ suivant et **`Échap`** termine.

### 4. Mettre en forme

**Sélectionnez du texte** : une barre apparaît avec la couleur, le surlignage, la police, la **taille en
points comme dans Word** (8 à 72), le gras, l'italique et le souligné. Un **clic droit sur une liste**
change ses puces (pleine, creuse, carré, 1, a, A, i, I) et leur couleur. Un **clic droit dans un
tableau** colore les cases et ajoute ou retire des lignes et des colonnes.

### 5. Retrouver et protéger

- **`Ctrl+P`** cherche dans toutes les notes, **`Ctrl+R`** ouvre les notes récentes.
- **`Ctrl+Alt+H`** ouvre l'historique de la note : chaque version est restaurable.
- Une note supprimée va dans la **corbeille** (barre latérale), d'où on peut la récupérer.
- **`Ctrl+Maj+E`** exporte la note en PDF, Word (DOCX) ou HTML.

C'est tout ce qu'il faut pour commencer. Le reste se découvre dans **Paramètres** (`Ctrl+,`), qui contient
aussi la liste des blocs « / » et des raccourcis.

## Ce que fait l'application

| | |
|---|---|
| **Écrire dans la page** | Aperçu éditable, menu de blocs « / », tableaux, cartes, canvas, QCM, listes personnalisables, couleurs, tailles en points. `Ctrl+Z` annule mot par mot. |
| **Coffres** | Plusieurs dossiers de notes, création et ouverture d'un dossier existant, changement en un clic. Retirer un coffre de la liste ne supprime aucun fichier. |
| **Lecteur PDF** | Les PDF s'ouvrent dans l'application, avec surlignages, commentaires et citations envoyées dans une note (avec le lien vers la page). |
| **Historique et corbeille** | Versions successives de chaque note (« Time Travel »), corbeille, restauration sans risque. |
| **Liens entre notes** | Renommer ou déplacer une note met à jour les liens qui pointent vers elle (annulable). |
| **Export** | PDF, DOCX, HTML autonome. Les chapitres commencent sur une nouvelle page. |
| **Affichage** | Aperçu seul, code seul ou côte à côte, plein écran, mode zen, plan de la note, zoom, thèmes de l'interface et plus de 25 polices. |
| **Organisation** | Favoris, tags, statuts et vue Tableau (colonnes par statut). |
| **Assistants IA** *(facultatifs)* | Claude, ChatGPT et Gemini dans un panneau (avec votre propre compte), un copilote et un agent locaux avec Ollama. |

<details>
<summary><strong>Déplacer les blocs et relier ses idées</strong></summary>

La poignée **⠿** à gauche d'un bloc le déplace : le bloc suit la souris et une ligne montre où il sera
posé. Un clic sur la poignée le sélectionne, `Ctrl+clic` en ajoute d'autres. Ensuite, `Suppr` les
supprime et `Ctrl+D` les duplique.

<p align="center">
  <img src="docs/readme/blocs.svg" alt="Une carte glissée à une autre place, puis un clic droit qui colore deux cases d'un tableau" width="100%">
</p>

Dans un canvas (`/canvas-4`), tirez un point du bord d'une carte vers une autre pour créer une flèche, qui
suit les cartes quand on les déplace. Un double-clic dans le vide crée une carte.

<p align="center">
  <img src="docs/readme/canvas.svg" alt="Une flèche souple se dessine entre deux cartes d'un canvas" width="100%">
</p>

</details>

<details>
<summary><strong>Activer l'IA locale (Ollama), facultatif</strong></summary>

Le copilote et l'agent fonctionnent entièrement sur votre PC, sans envoyer vos notes sur Internet.

1. Installez [Ollama](https://ollama.com) et laissez-le tourner.
2. Dans PowerShell, téléchargez le modèle utilisé par défaut (environ 5 Go) :

   ```powershell
   ollama pull qwen2.5:7b-instruct
   ```

3. Dans NOTE-APP, ouvrez le panneau de l'assistant (`Ctrl+J`) et choisissez l'onglet **Local**.

Un autre modèle se choisit dans **Paramètres › Intelligence artificielle**. Les panneaux Claude, ChatGPT et Gemini, eux,
sont simplement les sites officiels : il faut s'y connecter avec son propre compte.

</details>

## Vos notes sont protégées

<p align="center">
  <img src="docs/readme/sauvegarde.svg" alt="Sauvegarde atomique : modification, fichier temporaire forcé sur disque, puis remplacement de la note d'un seul coup" width="100%">
</p>

- **Aucune modification sans vous.** Ouvrir, cliquer ou faire défiler une note ne change jamais le
  fichier.
- **Sauvegardes à l'épreuve des coupures.** Chaque sauvegarde écrit d'abord un fichier temporaire, puis
  remplace la note d'un seul coup : une coupure ou un fichier verrouillé par OneDrive ne laisse jamais une
  note vide ou à moitié écrite.
- **Pas d'écrasement silencieux.** Si une note a été modifiée par un autre programme, NOTE-APP propose de
  recharger, de garder votre version ou d'enregistrer une copie.
- **Rien n'est perdu à la fermeture**, même à l'arrêt de Windows.

## En cas de problème

<details>
<summary><strong><code>node</code> ou <code>git</code> n'est pas reconnu</strong></summary>

L'outil n'est pas installé, ou PowerShell a été ouvert avant l'installation. Installez-le (voir
[Ce qu'il vous faut](#ce-quil-vous-faut)), puis **fermez et rouvrez PowerShell**.

</details>

<details>
<summary><strong><code>npm install</code> ou <code>npm run build:win</code> échoue</strong></summary>

- Vérifiez votre connexion Internet (l'installation télécharge les outils).
- Vérifiez que Node.js est en version 24 ou plus (`node --version`).
- Supprimez le dossier `node_modules` puis relancez `npm install`.
- Si l'erreur parle de droits ou de fichier verrouillé, fermez NOTE-APP et tout éditeur ouvert sur le
  dossier, puis recommencez.

</details>

<details>
<summary><strong>Windows bloque l'installateur</strong></summary>

C'est SmartScreen, parce que l'installateur n'est pas signé. Cliquez sur **Informations
complémentaires › Exécuter quand même**. Si votre antivirus le bloque aussi, autorisez le fichier
`dist\note-app-1.0.0-setup.exe` que vous venez de construire.

</details>

<details>
<summary><strong>Mon coffre est « introuvable »</strong></summary>

Le dossier a été déplacé, renommé, ou se trouve sur un disque débranché. L'application affiche alors un
écran de choix : rebranchez le disque et redémarrez, ouvrez un autre coffre, ou ouvrez le dossier à son
nouvel emplacement avec **Ouvrir un dossier comme coffre**.

</details>

<details>
<summary><strong>J'ai supprimé ou abîmé une note</strong></summary>

Regardez d'abord dans la **corbeille** de la barre latérale. Pour revenir à une version précédente,
ouvrez la note et son **historique** (`Ctrl+Alt+H`). Ces données sont dans les dossiers cachés `.trash` et
`.history` du coffre.

</details>

Un autre problème ? [Ouvrez une issue](https://github.com/4ure1/NOTE-APP/issues) en décrivant ce que vous
faisiez et ce qui s'est passé.

## Où sont vos données

Tout est dans le dossier de votre coffre. **Copier ce dossier suffit à sauvegarder toutes vos notes et leur
historique.**

| Élément | Contenu |
|---|---|
| `*.html`, `*.md`, `*.pdf` | Vos notes et documents |
| `*.pdf.annotations.json` | Surlignages et commentaires d'un PDF |
| `.history/` | Versions successives des notes |
| `.trash/` | Corbeille |
| `.recovery/` | Écritures interrompues, récupérées après un arrêt brutal |
| `.snippets/snippets.json` | Vos blocs du menu « / » |
| `.templates/` | Modèles de notes |
| `.theme/notes.css` | Thème partagé des notes (géré par l'application) |
| `.config.json` | Favoris, tags, statuts et réglages |

La liste des coffres est gardée à part, dans `%APPDATA%\note-app\app-setup.json`.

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

## Feuille de route

- [x] Aperçu éditable, menu « / », tableaux, cartes, canvas
- [x] Historique, corbeille, sauvegardes atomiques, liens mis à jour au renommage
- [x] Lecteur PDF avec surlignages, export PDF / DOCX / HTML
- [x] Coffres multiples
- [ ] Isolation complète du JavaScript des notes HTML
- [ ] Installateur prêt à télécharger (GitHub Releases) et signé
- [ ] Historique qui suit les notes renommées

## Pour les développeurs

> [!WARNING]
> Sans configuration, l'application travaille sur le **vrai** dossier de notes. En développement, lancez-la
> toujours avec `npm run dev:safe`, jamais avec `npm run dev` ni `npm start`.

`dev:safe` ouvre l'application sur les notes de test du dépôt (`test-vault/`). Le titre de la fenêtre se
termine alors par `[TEST-VAULT]`, et le choix du dossier comme la gestion des coffres sont désactivés.

| Commande | Rôle |
|---|---|
| `npm run dev:safe` | Lance l'application en développement sur `test-vault/` |
| `npm run typecheck` | Vérifie les types ; doit rester à 0 erreur |
| `npm test` | Tests Vitest (ils n'écrivent que dans le dossier temporaire du système) |
| `npx eslint <fichiers>` | Lint ciblé sur les fichiers modifiés (dette de lint connue sur le reste) |
| `npx electron-vite build` | Compile l'application dans `out/` |
| `npm run build:win` | Construit l'installateur Windows dans `dist/` |

Construit avec Electron 39, React 19, TypeScript 5.9, electron-vite (Vite 7), Monaco, pdf.js et Vitest.
Style du code : Prettier, sans points-virgules, guillemets simples, largeur 100. Les règles du projet
(sécurité, écritures, conventions, pièges connus) sont décrites dans [`CLAUDE.md`](CLAUDE.md).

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

<details>
<summary><strong>Sécurité</strong></summary>

- Tout chemin reçu par l'interface est confiné au dossier de notes. Seuls les dossiers choisis dans la
  fenêtre de sélection du système, ou déjà enregistrés comme coffres, sont acceptés.
- L'application n'ouvre dans le système que des adresses `http`, `https` et `mailto`. Les panneaux web ne
  peuvent ni charger de code local ni activer Node.js.
- Aucune ressource de l'interface n'est chargée depuis Internet : polices, MathJax et pdf.js sont
  embarqués.
- `test-vault/securite/note-piegee.html` est une note de test de sécurité : ne la copiez jamais hors de
  `test-vault/`.

</details>

## Auteur et licence

Conçu et dirigé par **[4URE1](https://github.com/4ure1)**, développé avec l'aide de l'IA.

Publié sous **licence MIT** (voir [`LICENSE`](LICENSE)) : vous pouvez utiliser, modifier et partager
NOTE-APP librement, à condition de **mentionner 4URE1** en gardant la ligne « Copyright (c) 2026 4URE1 »
et le texte de la licence dans toute copie. Le logiciel est fourni « en l'état », sans garantie.

Si NOTE-APP vous sert ou vous inspire, un lien vers [github.com/4ure1](https://github.com/4ure1) fait
toujours plaisir.
