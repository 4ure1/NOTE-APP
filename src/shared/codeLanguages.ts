/**
 * Langages proposés pour les blocs de code (menu du langage dans l'aperçu, détection automatique).
 * L'identifiant est celui de highlight.js ; il est écrit dans la note : class="language-java".
 */
export interface CodeLanguage {
  id: string
  label: string
}

export const CODE_LANGUAGES: CodeLanguage[] = [
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'c', label: 'C' },
  { id: 'cpp', label: 'C++' },
  { id: 'csharp', label: 'C#' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'xml', label: 'HTML / XML' },
  { id: 'css', label: 'CSS' },
  { id: 'sql', label: 'SQL' },
  { id: 'php', label: 'PHP' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'swift', label: 'Swift' },
  { id: 'go', label: 'Go' },
  { id: 'rust', label: 'Rust' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'r', label: 'R' },
  { id: 'bash', label: 'Bash' },
  { id: 'powershell', label: 'PowerShell' },
  { id: 'json', label: 'JSON' },
  { id: 'yaml', label: 'YAML' },
  { id: 'plaintext', label: 'Texte, sans couleur' }
]

const ALIASES: Record<string, string> = {
  py: 'python',
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  html: 'xml',
  'html / xml': 'xml',
  svg: 'xml',
  'c++': 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  sh: 'bash',
  shell: 'bash',
  ps1: 'powershell',
  yml: 'yaml',
  kt: 'kotlin',
  rb: 'ruby',
  rs: 'rust',
  golang: 'go',
  mysql: 'sql',
  text: 'plaintext',
  txt: 'plaintext',
  texte: 'plaintext'
}

/** Identifiant de highlight.js pour un nom de langage (« JS », « c++ », « HTML »…) ; tel quel sinon. */
export function normalizeCodeLanguage(name: string): string {
  const key = name.trim().toLowerCase()
  return ALIASES[key] || key
}

/** Langage d'une étiquette .lang : son texte d'abord, sinon sa classe (java, py, c) ; '' si inconnu. */
export function codeLanguageOfLabel(classes: string, text: string): string {
  const known = (name: string): string => {
    const id = normalizeCodeLanguage(name)
    return CODE_LANGUAGES.some((l) => l.id === id) ? id : ''
  }
  const fromText = known(text)
  if (fromText) return fromText
  for (const c of classes.split(/\s+/)) {
    const id = c && c !== 'lang' ? known(c) : ''
    if (id) return id
  }
  return ''
}
