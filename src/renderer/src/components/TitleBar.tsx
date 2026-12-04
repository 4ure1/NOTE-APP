/*! NOTE-APP — © 2026 4URE1 — https://github.com/4ure1 — Licence MIT. */
import React, { useEffect, useState } from 'react'

type WindowAction = 'minimize' | 'toggle-maximize' | 'close'

function control(action: WindowAction): void {
  window.api.windowControl(action).catch((err: unknown) => console.error('[WindowControls]', err))
}

/** Fenêtre agrandie ou non (icône du bouton du milieu), suivie par le main. */
function useMaximized(): boolean {
  const [maximized, setMaximized] = useState(true)
  useEffect(() => {
    window.api
      .windowControl('state')
      .then((res) => {
        if (res.success) setMaximized(res.maximized)
      })
      .catch((err: unknown) => console.error('[WindowControls]', err))
    return window.api.onWindowMaximized(setMaximized)
  }, [])
  return maximized
}

/** Réduire, agrandir / restaurer, fermer : petits boutons discrets (fenêtre sans cadre). */
export function WindowButtons(): React.JSX.Element {
  const maximized = useMaximized()
  return (
    <div className="wc-buttons">
      <button
        type="button"
        onClick={() => control('minimize')}
        aria-label="Réduire"
        title="Réduire"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M1.5 5h7" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => control('toggle-maximize')}
        aria-label={maximized ? 'Restaurer' : 'Agrandir'}
        title={maximized ? 'Restaurer' : 'Agrandir'}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="none">
          {maximized ? (
            <path d="M2 3.5h4.5V8H2zM3.5 3.5V2H8v4.5H6.5" stroke="currentColor" strokeWidth="1.1" />
          ) : (
            <path d="M2 2h6v6H2z" stroke="currentColor" strokeWidth="1.1" />
          )}
        </svg>
      </button>
      <button
        type="button"
        className="close"
        onClick={() => control('close')}
        aria-label="Fermer"
        title="Fermer"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      </button>
    </div>
  )
}

/** Rappel du coffre de test (variable NOTE_APP_NOTES_DIR), lu une fois. */
function useTestVault(): boolean {
  const [testVault, setTestVault] = useState(false)
  useEffect(() => {
    window.api
      .getAppSetup()
      .then((setup) => setTestVault(setup.fromEnv))
      .catch((err: unknown) => console.error('[WindowControls]', err))
  }, [])
  return testVault
}

// Rangées du haut des vues (éditeur, PDF, côte à côte, assistant, tableau, YouTube…) : celle qui touche
// le bord droit laisse la place aux boutons de la fenêtre, celle qui touche le bord gauche au bouton
// de la barre latérale quand elle est masquée
const TOP_ROWS = '.eh-bar, .sbs-strip, .ai-tabs, .wf-head, [data-top-row]'

function useTopRowSafeArea(leftButton: boolean): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const apply = (): void => {
      timer = null
      const w = window.innerWidth
      document.querySelectorAll<HTMLElement>(TOP_ROWS).forEach((el) => {
        const r = el.getBoundingClientRect()
        const visible = r.width > 0 && r.height > 0 && r.top < 4
        el.classList.toggle('wc-safe-right', visible && r.right >= w - 2)
        el.classList.toggle('wc-safe-left', visible && leftButton && r.left <= 2)
      })
    }
    // Regroupé (la saisie dans l'éditeur modifie le DOM sans arrêt) : une mesure au plus tous les 120 ms
    const schedule = (): void => {
      if (!timer) timer = setTimeout(apply, 120)
    }
    apply()
    // Vues et panneaux qui s'ouvrent, se ferment ou changent de largeur
    const mo = new MutationObserver(schedule)
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class']
    })
    window.addEventListener('resize', schedule)
    return () => {
      mo.disconnect()
      window.removeEventListener('resize', schedule)
      if (timer) clearTimeout(timer)
      document
        .querySelectorAll<HTMLElement>('.wc-safe-right, .wc-safe-left')
        .forEach((el) => el.classList.remove('wc-safe-right', 'wc-safe-left'))
    }
  }, [leftButton])
}

/**
 * À rendre en DERNIER dans l'app : Electron applique les zones de déplacement dans l'ordre du document,
 * un en-tête placé après ces boutons les recouvrirait (clic avalé).
 *
 * Commandes de la fenêtre sans cadre, sur la rangée des en-têtes (pas de couche en plus) : réduire,
 * agrandir et fermer en haut à droite, comme sous Windows ; en haut à gauche, de quoi réafficher la
 * barre latérale quand elle est masquée. On déplace la fenêtre par le vide des en-têtes (double-clic :
 * agrandir / restaurer).
 */
export default function TitleBar({
  onShowSidebar
}: {
  /** Barre latérale masquée : bouton pour la réafficher. */
  onShowSidebar?: () => void
}): React.JSX.Element {
  const testVault = useTestVault()
  useTopRowSafeArea(!!onShowSidebar)
  // Badge TEST-VAULT à côté des boutons : la rangée du bord droit laisse plus de place
  useEffect(() => {
    document.documentElement.classList.toggle('wc-test-on', testVault)
    return () => document.documentElement.classList.remove('wc-test-on')
  }, [testVault])
  return (
    <>
      {onShowSidebar && (
        <button
          type="button"
          className="wc-show-sidebar"
          onClick={onShowSidebar}
          title="Afficher la barre latérale (Ctrl+B)"
          aria-label="Afficher la barre latérale"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M9 3v18" />
          </svg>
        </button>
      )}
      <div className="wc-fixed">
        {testVault && (
          <span className="wc-test" title="Dossier de test (NOTE_APP_NOTES_DIR)">
            TEST-VAULT
          </span>
        )}
        <WindowButtons />
      </div>
    </>
  )
}
