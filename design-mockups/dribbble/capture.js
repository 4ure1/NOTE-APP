// Capture PNG des maquettes « dribbble » (fichiers HTML locaux uniquement)
// Lancer depuis la racine : npx electron design-mockups/dribbble/capture.js [d1 d2 …]
const { app, BrowserWindow } = require('electron')
const path = require('path')
const fs = require('fs')

app.commandLine.appendSwitch('disable-gpu')

app.whenReady().then(async () => {
  const outDir = path.join(__dirname, 'screenshots')
  fs.mkdirSync(outDir, { recursive: true })
  const args = process.argv.slice(2).filter((a) => /^[desw]\d/.test(a))
  const pages = args.length ? args : ['d1', 'd2', 'd3', 'd4', 'd5']
  const win = new BrowserWindow({ width: 1440, height: 900, show: false, frame: false, useContentSize: true })
  win.setContentSize(1440, 900)
  for (const name of pages) {
    const file = path.join(__dirname, `${name}.html`)
    if (!fs.existsSync(file)) continue
    await win.loadFile(file)
    await new Promise((r) => setTimeout(r, 1200))
    const image = await win.webContents.capturePage()
    fs.writeFileSync(path.join(outDir, `${name}.png`), image.toPNG())
    console.log(`Capturé : ${name}.png`)
  }
  app.quit()
})
