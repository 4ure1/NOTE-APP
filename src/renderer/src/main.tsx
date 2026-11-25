/*! NOTE-APP — © 2026 4URE1 — https://github.com/4ure1 — Licence MIT. */
// Police de l'interface embarquée (hors ligne) : Inter, en version variable (toutes les graisses)
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/inter/wght-italic.css'
import './assets/main.css'
import './monacoConfig'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applySavedAppTheme } from './utils/appTheme'
import { swapVaultSession } from '../../shared/vaultSession'
import { installCodeTokensResponder } from './utils/codeTokensResponder'
import { installShapeSaver } from './utils/myShapes'
import { installPreviewBusy } from './utils/previewBusy'
import { APP_NAME, AUTHOR_GITHUB, COPYRIGHT } from './utils/credits'

console.info(
  '%c' + APP_NAME + ' %c ' + COPYRIGHT + ' ' + AUTHOR_GITHUB,
  'color:#4fc1ff;font-weight:bold',
  'color:#9d9d9d'
)

applySavedAppTheme()
// Couleurs du code dans les aperçus (analyse côté app, rien n'est écrit dans la note)
installCodeTokensResponder(window)
// « Ajouter à Mes formes » depuis un aperçu
installShapeSaver(window)
// Échap pendant un dessin dans un aperçu
installPreviewBusy(window)

// Notes ouvertes et dossiers dépliés : ceux du coffre ouvert (src/shared/vaultSession.ts), avant l'affichage
async function restoreVaultSession(): Promise<void> {
  try {
    const res = await window.api.listVaults()
    if (res.success && !res.activeMissing) swapVaultSession(localStorage, res.activeVaultId)
  } catch (err) {
    console.error('[Coffres] session du coffre', err)
  }
}

void restoreVaultSession().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
})
