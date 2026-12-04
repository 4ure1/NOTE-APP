import { describe, expect, it } from 'vitest'
import { parseYouTubeLink, youTubeWatchUrl } from './youtubeLink'

describe('liens YouTube déposés', () => {
  it('reconnaît les formes courantes', () => {
    const id = 'dQw4w9WgXcQ'
    for (const link of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&list=PL1`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`
    ]) {
      expect(parseYouTubeLink(link), link).toEqual({ id, start: 0 })
    }
  })

  it('lit le début de la vidéo', () => {
    expect(parseYouTubeLink('https://youtu.be/dQw4w9WgXcQ?t=90')?.start).toBe(90)
    expect(parseYouTubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s')?.start).toBe(90)
    expect(parseYouTubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=abc')?.start).toBe(0)
  })

  it('refuse les autres sites, même déguisés', () => {
    expect(parseYouTubeLink('https://youtube.com.evil.fr/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(parseYouTubeLink('https://evil.fr/?u=youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(parseYouTubeLink('javascript:alert(1)')).toBeNull()
    expect(parseYouTubeLink('https://www.youtube.com/watch?v=court')).toBeNull()
    expect(parseYouTubeLink('notes/cours.pdf')).toBeNull()
  })

  it('première URL d’une liste text/uri-list', () => {
    expect(parseYouTubeLink('# commentaire\r\nhttps://youtu.be/dQw4w9WgXcQ\r\n')?.id).toBe(
      'dQw4w9WgXcQ'
    )
  })

  it('page de la vidéo', () => {
    expect(youTubeWatchUrl({ id: 'dQw4w9WgXcQ', start: 0 })).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    )
    expect(youTubeWatchUrl({ id: 'dQw4w9WgXcQ', start: 90 })).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s'
    )
  })
})
