// Capture PNG de la maquette (fichier local uniquement)
// Lancer depuis la racine : npx electron design-mockups/insertion/capture.js
const { app, BrowserWindow } = require('electron')
const path = require('path')
const fs = require('fs')

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const outDir = path.join(__dirname, 'screenshots')
  fs.mkdirSync(outDir, { recursive: true })
  const win = new BrowserWindow({ width: 1440, height: 900, show: false, frame: false, useContentSize: true })
  win.setContentSize(1440, 900)
  win.webContents.on('dom-ready', () => win.webContents.insertCSS('.pop{animation:none !important}'))
  for (const state of ['a-table', 'a-icons', 'a-card', 'a-drag', 'b-icons', 'c']) {
    await win.loadURL('about:blank')
    await win.loadFile(path.join(__dirname, 'index.html'), { hash: state })
    await new Promise((r) => setTimeout(r, 900))
    fs.writeFileSync(path.join(outDir, `${state}.png`), (await win.webContents.capturePage()).toPNG())
    console.log(`Capturé : ${state}.png`)
  }
  app.quit()
})
