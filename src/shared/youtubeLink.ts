/**
 * Lien YouTube déposé dans l'app (panneau côte à côte) : identifiant de la vidéo et début éventuel.
 * Hôtes comparés sur `new URL().hostname`, jamais par `includes` (un faux domaine passerait).
 */

export interface YouTubeVideo {
  id: string
  /** Début en secondes (paramètre t ou start), 0 sinon. */
  start: number
}

const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be'
])

const ID = /^[A-Za-z0-9_-]{11}$/

/** « 1h2m3s », « 90s », « 90 » → secondes. */
function parseStart(raw: string | null): number {
  if (!raw) return 0
  if (/^\d+$/.test(raw)) return parseInt(raw, 10)
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw)
  if (!m || (!m[1] && !m[2] && !m[3])) return 0
  return (
    parseInt(m[1] || '0', 10) * 3600 + parseInt(m[2] || '0', 10) * 60 + parseInt(m[3] || '0', 10)
  )
}

/** Vidéo YouTube d'un lien (texte déposé, une URL par ligne possible), ou null. */
export function parseYouTubeLink(text: string): YouTubeVideo | null {
  const first = (text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#'))
  if (!first) return null
  let url: URL
  try {
    url = new URL(first)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.toLowerCase()
  if (!HOSTS.has(host)) return null
  let id = ''
  if (host === 'youtu.be') {
    id = url.pathname.slice(1).split('/')[0]
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v') || ''
  } else {
    const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname)
    if (m) id = m[1]
  }
  if (!ID.test(id)) return null
  return { id, start: parseStart(url.searchParams.get('t') || url.searchParams.get('start')) }
}

/** Page de la vidéo à afficher dans le panneau. */
export function youTubeWatchUrl(video: YouTubeVideo): string {
  return (
    'https://www.youtube.com/watch?v=' +
    encodeURIComponent(video.id) +
    (video.start > 0 ? '&t=' + video.start + 's' : '')
  )
}
