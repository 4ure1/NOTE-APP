// Capture PNG de la maquette (fichier local uniquement)
// Lancer depuis la racine : npx electron design-mockups/formes/capture.js
const { app, BrowserWindow } = require('electron')
const path = require('path')
const fs = require('fs')

app.commandLine.appendSwitch('disable-gpu')
app.whenReady().then(async () => {
  const outDir = path.join(__dirname, 'screenshots')
  fs.mkdirSync(outDir, { recursive: true })
  const win = new BrowserWindow({ width: 1180, height: 740, show: false, frame: false, useContentSize: true })
  for (const [i, name] of ['1-formes', '2-uml', '3-dessin', '4-mes-formes'].entries()) {
    await win.loadFile(path.join(__dirname, 'index.html'), { search: 's=' + i })
    await new Promise((r) => setTimeout(r, 700))
    fs.writeFileSync(path.join(outDir, `${name}.png`), (await win.webContents.capturePage()).toPNG())
  }
  app.quit()
})
