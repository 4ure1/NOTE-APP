/**
 * Icônes à insérer dans une note : SVG en ligne, embarqués (aucun fichier ni réseau), en traits de la
 * couleur du texte. Taille et couleur par classes du thème : .ico, .ico-l, .ico-xl et les couleurs .b .g .r…
 */
export interface NoteIcon {
  id: string
  label: string
  /** Mots cherchés en plus du nom, sans accents. */
  words: string
  /** Tracés, grille de 24. */
  body: string
}

export type IconSize = '' | 'l' | 'xl'

export const ICON_SIZES: Array<{ id: IconSize; label: string; short: string }> = [
  { id: '', label: 'Petite', short: 'P' },
  { id: 'l', label: 'Moyenne', short: 'M' },
  { id: 'xl', label: 'Grande', short: 'G' }
]

/** Couleurs du thème (classes .r .o .y…) ; '' = couleur du texte. */
export const ICON_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: '', label: 'Texte', hex: '#d4d4d4' },
  { id: 'r', label: 'Rouge', hex: '#f48771' },
  { id: 'o', label: 'Orange', hex: '#ce9178' },
  { id: 'y', label: 'Jaune', hex: '#dcdcaa' },
  { id: 'g', label: 'Vert', hex: '#6a9955' },
  { id: 't', label: 'Turquoise', hex: '#4ec9b0' },
  { id: 'b', label: 'Bleu', hex: '#569cd6' },
  { id: 'p', label: 'Violet', hex: '#c586c0' }
]

const icon = (id: string, label: string, words: string, body: string): NoteIcon => ({
  id,
  label,
  words,
  body
})

export const NOTE_ICONS: NoteIcon[] = [
  // Matériel
  icon(
    'serveur',
    'Serveur',
    'server baie rack',
    '<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01M12 6.5h5M12 17.5h5"/>'
  ),
  icon(
    'ordinateur',
    'Ordinateur',
    'ordi pc ecran bureau',
    '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>'
  ),
  icon(
    'portable',
    'Portable',
    'ordi laptop pc',
    '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2 19h20"/>'
  ),
  icon(
    'telephone',
    'Téléphone',
    'mobile smartphone tel',
    '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'
  ),
  icon(
    'tablette',
    'Tablette',
    'ipad',
    '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/>'
  ),
  icon(
    'imprimante',
    'Imprimante',
    'printer',
    '<path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 13h10v8H7z"/>'
  ),
  icon(
    'disque',
    'Disque dur',
    'stockage ssd hdd',
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="10.5" cy="12" r="4.5"/><path d="M10.5 12h.01M17.5 8v8"/>'
  ),
  icon(
    'processeur',
    'Processeur',
    'cpu puce',
    '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>'
  ),
  icon(
    'memoire',
    'Mémoire',
    'ram barrette',
    '<rect x="2.5" y="7" width="19" height="9" rx="1.2"/><path d="M6.5 10v3M10.5 10v3M14.5 10v3M18 10v3M6 16v2.5M12 16v2.5M18 16v2.5"/>'
  ),
  icon(
    'usb',
    'Clé USB',
    'cle',
    '<rect x="8" y="9" width="8" height="12" rx="1.5"/><path d="M9.5 9V3h5v6M11 5.5h.01M13 5.5h.01"/>'
  ),
  icon(
    'clavier',
    'Clavier',
    'keyboard',
    '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'
  ),
  icon(
    'souris',
    'Souris',
    'mouse',
    '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/>'
  ),
  icon(
    'camera',
    'Caméra',
    'video',
    '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m15.5 10.5 6-3.5v10l-6-3.5z"/>'
  ),
  icon(
    'television',
    'Télévision',
    'tv ecran',
    '<rect x="3" y="7" width="18" height="12" rx="1.5"/><path d="m8 3 4 4 4-4M8 21.5h8"/>'
  ),
  icon(
    'casque',
    'Casque',
    'audio ecouteurs',
    '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6.5" rx="1.5"/><rect x="17" y="14" width="4" height="6.5" rx="1.5"/>'
  ),
  icon(
    'batterie',
    'Batterie',
    'pile energie',
    '<rect x="2.5" y="8" width="16" height="8" rx="1.5"/><path d="M21.5 11v2M6 11v2M9.5 11v2"/>'
  ),
  // Réseau
  icon(
    'routeur',
    'Routeur',
    'rooter router box',
    '<rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 16.5h.01M11 16.5h.01M17 13V5M14.5 7.5a3.5 3.5 0 0 1 5 0"/>'
  ),
  icon(
    'commutateur',
    'Commutateur',
    'switch',
    '<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6 12h.01M9 12h.01M12 12h.01M15 12h.01M18 12h.01"/>'
  ),
  icon(
    'wifi',
    'Wi-Fi',
    'wifi sans fil borne',
    '<path d="M3 9.5a13 13 0 0 1 18 0M6.2 13a8.5 8.5 0 0 1 11.6 0M9.4 16.4a4 4 0 0 1 5.2 0M12 20h.01"/>'
  ),
  icon(
    'antenne',
    'Antenne',
    'radio relais',
    '<path d="M12 12v9M8 21h8M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'
  ),
  icon(
    'parefeu',
    'Pare-feu',
    'firewall mur parefeu',
    '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19"/>'
  ),
  icon(
    'nuage',
    'Nuage',
    'cloud internet',
    '<path d="M7 19a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 9.5a4.8 4.8 0 0 1-.5 9.5z"/>'
  ),
  icon(
    'internet',
    'Internet',
    'globe web monde',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'
  ),
  icon(
    'base',
    'Base de données',
    'bdd sql donnees',
    '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8v-13M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/>'
  ),
  icon(
    'reseau',
    'Réseau',
    'noeuds topologie',
    '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="2.5" y="16" width="6" height="5" rx="1"/><rect x="15.5" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M5.5 16v-4h13v4"/>'
  ),
  icon(
    'cable',
    'Câble',
    'prise ethernet connexion',
    '<path d="M8 3v5M16 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3"/>'
  ),
  // Lieux
  icon('maison', 'Maison', 'domicile home', '<path d="m3 11 9-7 9 7v9h-6v-6H9v6H3z"/>'),
  icon(
    'immeuble',
    'Immeuble',
    'entreprise batiment',
    '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01M11 21v-3h2v3"/>'
  ),
  icon(
    'usine',
    'Usine',
    'industrie',
    '<path d="M3 21V10l5 3v-3l5 3V4h5v17z"/><path d="M7 17h.01M11 17h.01M15 17h.01"/>'
  ),
  icon(
    'ecole',
    'École',
    'lycee cours formation',
    '<path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6"/>'
  ),
  icon(
    'magasin',
    'Magasin',
    'boutique commerce',
    '<path d="M4 10v11h16V10M3 10l2-6h14l2 6c0 2-4 2-4.5 0-.5 2-4 2-4.5 0-.5 2-4 2-4.5 0C7 12 3 12 3 10zM10 21v-6h4v6"/>'
  ),
  icon(
    'lieu',
    'Lieu',
    'carte position adresse',
    '<path d="M12 21.5s7-6.6 7-11.8a7 7 0 0 0-14 0c0 5.2 7 11.8 7 11.8z"/><circle cx="12" cy="9.7" r="2.5"/>'
  ),
  // Personnes et échanges
  icon(
    'personne',
    'Personne',
    'utilisateur client',
    '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'
  ),
  icon(
    'groupe',
    'Groupe',
    'equipe utilisateurs',
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.8 2.9-6 6.5-6s6.5 2.2 6.5 6M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5"/>'
  ),
  icon(
    'email',
    'E-mail',
    'mail courrier message email',
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>'
  ),
  icon(
    'discussion',
    'Discussion',
    'message chat bulle',
    '<path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>'
  ),
  icon(
    'panier',
    'Panier',
    'achat commande',
    '<path d="M3 4h2.5l2.3 11h10l2.2-8H6.3"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>'
  ),
  icon(
    'paiement',
    'Paiement',
    'carte bancaire argent',
    '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/>'
  ),
  // Sécurité
  icon(
    'cadenas',
    'Cadenas',
    'securite verrou',
    '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  ),
  icon(
    'cle',
    'Clé',
    'acces mot de passe',
    '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16 7l3 3"/>'
  ),
  icon(
    'bouclier',
    'Bouclier',
    'protection antivirus',
    '<path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z"/>'
  ),
  icon(
    'bug',
    'Bug',
    'erreur virus',
    '<rect x="7.5" y="8" width="9" height="12" rx="4.5"/><path d="M9 8a3 3 0 0 1 6 0M12 12v8M3.5 14h4M16.5 14h4M4.5 8l3 2.5M19.5 8l-3 2.5M4.5 20l3-2.5M19.5 20l-3-2.5"/>'
  ),
  // Documents et code
  icon(
    'dossier',
    'Dossier',
    'fichiers',
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'
  ),
  icon(
    'document',
    'Document',
    'fichier page',
    '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>'
  ),
  icon(
    'livre',
    'Livre',
    'cours lecture',
    '<path d="M12 6c-2-1.6-5-2-8.5-2v14c3.5 0 6.5.4 8.5 2 2-1.6 5-2 8.5-2V4C17 4 14 4.4 12 6zM12 6v14"/>'
  ),
  icon(
    'terminal',
    'Terminal',
    'console commande code',
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12.5 15.5H17"/>'
  ),
  icon(
    'cube',
    'Conteneur',
    'docker boite objet cube',
    '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>'
  ),
  icon(
    'branche',
    'Branche',
    'git version',
    '<circle cx="7" cy="5.5" r="2.3"/><circle cx="7" cy="18.5" r="2.3"/><circle cx="17" cy="8.5" r="2.3"/><path d="M7 7.8v8.4M17 10.8c0 4-10 1.5-10 5.4"/>'
  ),
  icon(
    'graphique',
    'Graphique',
    'statistique courbe',
    '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>'
  ),
  icon(
    'engrenage',
    'Engrenage',
    'reglage parametre',
    '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'
  ),
  // Repères
  icon(
    'horloge',
    'Horloge',
    'temps heure duree',
    '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  ),
  icon(
    'calendrier',
    'Calendrier',
    'date jour',
    '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 2.5V7M16 2.5V7"/>'
  ),
  icon(
    'ampoule',
    'Ampoule',
    'idee astuce',
    '<path d="M9 18h6M10 21.5h4M8.5 15a6.5 6.5 0 1 1 7 0v3h-7z"/>'
  ),
  icon(
    'etoile',
    'Étoile',
    'favori important',
    '<path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>'
  ),
  icon(
    'valide',
    'Validé',
    'oui correct coche ok',
    '<circle cx="12" cy="12" r="9"/><path d="m8 12.2 2.8 2.8L16.2 9.5"/>'
  ),
  icon(
    'refus',
    'Refusé',
    'non faux croix erreur',
    '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>'
  ),
  icon(
    'attention',
    'Attention',
    'danger alerte',
    '<path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01"/>'
  ),
  icon(
    'info',
    'Information',
    'aide',
    '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>'
  ),
  icon(
    'question',
    'Question',
    'aide pourquoi',
    '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.7v.6M12 17h.01"/>'
  ),
  icon('drapeau', 'Drapeau', 'objectif etape but', '<path d="M5 21V4M5 4h13l-2.5 4L18 12H5"/>')
]

function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

/** Icônes dont le nom ou un mot-clé contient la recherche (accents et majuscules ignorés). */
export function searchNoteIcons(query: string): NoteIcon[] {
  const q = plain(query.trim())
  return q ? NOTE_ICONS.filter((i) => plain(i.label + ' ' + i.words).includes(q)) : NOTE_ICONS
}

/** Snippets « /ico-serveur » (menu « / » de l'aperçu et de l'éditeur de code). */
export function noteIconSnippets(): Array<{
  id: string
  prefix: string
  name: string
  scope: 'html'
  category: string
  description: string
  body: string[]
}> {
  return NOTE_ICONS.map((i) => ({
    id: 'ico-' + i.id,
    prefix: 'ico-' + i.id,
    name: i.label,
    scope: 'html',
    category: 'Icônes',
    description: 'Icône : ' + i.words,
    body: [noteIconSvg(i.id, '', '')]
  }))
}

/** SVG à écrire dans la note. */
export function noteIconSvg(id: string, size: IconSize, color: string): string {
  const found = NOTE_ICONS.find((i) => i.id === id)
  if (!found) return ''
  const classes = ['ico']
  if (size) classes.push('ico-' + size)
  if (color && ICON_COLORS.some((c) => c.id === color)) classes.push(color)
  return `<svg class="${classes.join(' ')}" viewBox="0 0 24 24" role="img" aria-label="${found.label}">${found.body}</svg>`
}
