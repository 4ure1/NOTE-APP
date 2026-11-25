/**
 * Image choisie sur le disque, prête à être écrite dans la note (data:, hors ligne, aucun fichier à part).
 * Les grandes photos sont réduites : elles alourdiraient la note et ralentiraient chaque enregistrement.
 */
const MAX_SIDE = 1400
const MAX_LENGTH = 1_500_000
const KEEP_AS_IS = 200_000

/** Taille réduite qui tient dans un carré, proportions gardées. */
export function fitInside(width: number, height: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1))
  return { w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(height * scale)) }
}

function readDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Image illisible'))
    reader.readAsDataURL(file)
  })
}

function escapeAttribute(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

export async function imageFileToHtml(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.type)) {
    throw new Error('Format d’image non pris en charge (PNG, JPEG, GIF, WebP, AVIF ou BMP).')
  }
  let src: string
  if (file.size <= KEEP_AS_IS || file.type === 'image/gif') {
    src = await readDataUrl(file)
  } else {
    const bitmap = await createImageBitmap(file)
    const { w, h } = fitInside(bitmap.width, bitmap.height, MAX_SIDE)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    // WebP garde la transparence
    src = canvas.toDataURL('image/webp', 0.85)
  }
  if (src.length > MAX_LENGTH) throw new Error('Image trop lourde pour une note (1 Mo au plus).')
  const alt = escapeAttribute(file.name.replace(/\.[^.]+$/, ''))
  return `<p><img src="${src}" alt="${alt}"></p>`
}
