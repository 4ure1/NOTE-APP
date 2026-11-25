import { BrowserWindow, session } from 'electron'
import { randomUUID } from 'crypto'

/**
 * HTML → PDF par une fenêtre cachée. La page est servie par un protocole propre à une session jetable (rien
 * sur le disque) : une adresse data: s'arrête à 2 Mo, trop peu pour des images. Aucun accès à la session de
 * l'app (cookies, protocole note-pdf) ni aux fichiers.
 */
const SCHEME = 'nf-print'

export async function printHtmlToPdf(
  html: string,
  options: Electron.PrintToPDFOptions
): Promise<Buffer> {
  // Sans « persist: » : en mémoire seulement
  const ses = session.fromPartition('nf-print-' + randomUUID(), { cache: false })
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  ses.protocol.handle(
    SCHEME,
    () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  )
  let win: BrowserWindow | null = null
  try {
    win = new BrowserWindow({
      show: false,
      webPreferences: {
        session: ses,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    })
    await win.loadURL(SCHEME + '://note/')
    return await win.webContents.printToPDF(options)
  } finally {
    win?.destroy()
    ses.protocol.unhandle(SCHEME)
  }
}
