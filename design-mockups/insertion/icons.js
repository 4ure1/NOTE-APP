// Icônes de l'interface et bibliothèque d'icônes à insérer (tracés dessinés pour la maquette, grille 24)
const UI = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  star: '<path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
  board: '<rect x="3" y="4" width="5" height="14" rx="1.5"/><rect x="10" y="4" width="5" height="9" rx="1.5"/><rect x="17" y="4" width="4" height="11" rx="1.5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  text: '<path d="M4 6V4h16v2M12 4v16M9 20h6"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M11 10h6M11 14h4"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  canvas: '<rect x="3" y="4" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/><path d="M10 7h4a3 3 0 0 1 3 3v4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/>',
  icons: '<circle cx="7" cy="7" r="3.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><path d="m7 13.5 3.8 7H3.2zM17 13.5v7M13.5 17h7"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/>',
  shapes: '<path d="M12 3 4 17h16z"/><circle cx="17" cy="17" r="4"/>',
  hide: '<path d="m6 15 6-6 6 6"/>'
}
// [nom, mots cherchés, tracé]
const LIBRARY = [
  ['Serveur', 'serveur server baie', '<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01M12 6.5h5M12 17.5h5"/>'],
  ['Ordinateur', 'ordi pc ecran bureau', '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>'],
  ['Portable', 'ordi portable laptop pc', '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2 19h20"/>'],
  ['Téléphone', 'telephone mobile smartphone', '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'],
  ['Tablette', 'tablette ipad', '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/>'],
  ['Routeur', 'routeur rooter router box', '<rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 16.5h.01M11 16.5h.01M17 13V5M14.5 7.5a3.5 3.5 0 0 1 5 0"/>'],
  ['Commutateur', 'switch commutateur', '<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6 12h.01M9 12h.01M12 12h.01M15 12h.01M18 12h.01"/>'],
  ['Wi-Fi', 'wifi sans fil borne', '<path d="M3 9.5a13 13 0 0 1 18 0M6.2 13a8.5 8.5 0 0 1 11.6 0M9.4 16.4a4 4 0 0 1 5.2 0M12 20h.01"/>'],
  ['Pare-feu', 'pare-feu firewall mur', '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19"/>'],
  ['Nuage', 'nuage cloud internet', '<path d="M7 19a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 9.5a4.8 4.8 0 0 1-.5 9.5z"/>'],
  ['Internet', 'internet globe web monde', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'],
  ['Base de données', 'base donnees bdd sql', '<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8v-13M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/>'],
  ['Disque', 'disque dur stockage', '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="10.5" cy="12" r="4.5"/><path d="M10.5 12h.01M17.5 8v8"/>'],
  ['Processeur', 'processeur cpu puce', '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>'],
  ['Imprimante', 'imprimante printer', '<path d="M7 8V3h10v5"/><rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 13h10v8H7z"/>'],
  ['Clé USB', 'cle usb', '<rect x="8" y="9" width="8" height="12" rx="1.5"/><path d="M9.5 9V3h5v6M11 5.5h.01M13 5.5h.01"/>'],
  ['Maison', 'maison domicile home', '<path d="m3 11 9-7 9 7v9h-6v-6H9v6H3z"/>'],
  ['Immeuble', 'immeuble entreprise batiment', '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01M11 21v-3h2v3"/>'],
  ['Usine', 'usine industrie', '<path d="M3 21V10l5 3v-3l5 3V4h5v17z"/><path d="M7 17h.01M11 17h.01M15 17h.01"/>'],
  ['École', 'ecole lycee cours', '<path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6"/>'],
  ['Personne', 'personne utilisateur client', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'],
  ['Groupe', 'groupe equipe utilisateurs', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.8 2.9-6 6.5-6s6.5 2.2 6.5 6M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5"/>'],
  ['Cadenas', 'cadenas securite verrou', '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'],
  ['Clé', 'cle acces mot de passe', '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16 7l3 3"/>'],
  ['Bouclier', 'bouclier protection antivirus', '<path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z"/>'],
  ['E-mail', 'email mail courrier message', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>'],
  ['Dossier', 'dossier fichiers', UI.folder],
  ['Document', 'document fichier page', UI.file],
  ['Caméra', 'camera video', '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m15.5 10.5 6-3.5v10l-6-3.5z"/>'],
  ['Antenne', 'antenne radio relais', '<path d="M12 12v9M8 21h8M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'],
  ['Engrenage', 'reglage parametre engrenage', '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'],
  ['Attention', 'attention danger alerte', '<path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01"/>']
]
const sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
sprite.style.display = 'none'
sprite.innerHTML = Object.entries(UI).map(([id, d]) => `<symbol id="${id}" viewBox="0 0 24 24">${d}</symbol>`).join('')
document.body.prepend(sprite)
