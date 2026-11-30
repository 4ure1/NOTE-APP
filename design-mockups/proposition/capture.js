// Capture PNG des maquettes de la proposition (ne charge que ces fichiers HTML locaux)
// Lancer depuis la racine : npx electron design-mockups/proposition/capture.js
const { app, BrowserWindow } = require('electron')
const path = require('path')
const fs = require('fs')

app.commandLine.appendSwitch('disable-gpu')

app.whenReady().then(async () => {
  const outDir = path.join(__dirname, 'screenshots')
  fs.mkdirSync(outDir, { recursive: true })
  const pages = ['apres-1-accueil', 'apres-2-editeur', 'apres-3-details']
  const win = new BrowserWindow({ width: 1440, height: 900, show: false, useContentSize: true })
  for (const name of pages) {
    await win.loadFile(path.join(__dirname, `${name}.html`))
    await new Promise((r) => setTimeout(r, 500))
    const image = await win.webContents.capturePage()
    fs.writeFileSync(path.join(outDir, `${name}.png`), image.toPNG())
    console.log(`Capturé : ${name}.png`)
  }
  app.quit()
})
