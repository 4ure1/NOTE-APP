/*! NOTE-APP — © 2026 4URE1 — https://github.com/4ure1 — Licence MIT. */
// Coffres-forts côté interface : lecture de la liste et actions communes (sélecteur, Paramètres, écran de choix)
import { useCallback, useEffect, useState } from 'react'
import type { VaultInfo } from '../../../shared/vaults'
import { askConfirm } from '../components/ConfirmDialog'
import { notifyApiError } from './apiError'

export interface VaultListState {
  fromEnv: boolean
  activeMissing: boolean
  vaults: VaultInfo[]
}

// Événement émis après toute modification de la liste : sélecteur, Paramètres et écran de choix se relisent
export const VAULTS_CHANGED_EVENT = 'nf-vaults-changed'

export function useVaults(): { state: VaultListState | null; reload: () => void } {
  const [state, setState] = useState<VaultListState | null>(null)
  const reload = useCallback(() => {
    window.api
      .listVaults()
      .then((res) => {
        if (res.success) {
          setState({ fromEnv: res.fromEnv, activeMissing: res.activeMissing, vaults: res.vaults })
        } else notifyApiError('Coffres', new Error(res.error))
      })
      .catch((err: unknown) => notifyApiError('Coffres', err))
  }, [])
  useEffect(() => {
    reload()
    window.addEventListener(VAULTS_CHANGED_EVENT, reload)
    return () => window.removeEventListener(VAULTS_CHANGED_EVENT, reload)
  }, [reload])
  return { state, reload }
}

export const notifyVaultsChanged = (): void => {
  window.dispatchEvent(new Event(VAULTS_CHANGED_EVENT))
}

// Change de coffre : le main écrit la saisie en attente puis recharge l'interface. En attendant, l'app est
// figée sous un voile, pour qu'aucune frappe n'arrive après cet enregistrement.
export async function openVault(id: string, name: string): Promise<void> {
  const veil = document.createElement('div')
  veil.className = 'vault-switching'
  veil.setAttribute('role', 'status')
  veil.textContent = `Ouverture de « ${name} »…`
  const root = document.getElementById('root')
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  root?.setAttribute('inert', '')
  document.body.appendChild(veil)
  try {
    const res = await window.api.switchVault(id)
    if (!res.success && !res.canceled) notifyApiError('Coffres', new Error(res.error))
    else if (res.success) notifyVaultsChanged()
  } catch (err) {
    notifyApiError('Coffres', err)
  } finally {
    // Changement réussi : cette page a déjà disparu. Sinon l'app redevient utilisable.
    root?.removeAttribute('inert')
    veil.remove()
  }
}

// Ouvre un coffre de la liste
export async function switchToVault(vault: VaultInfo): Promise<void> {
  if (vault.active && vault.exists) return
  if (!vault.exists) {
    notifyApiError('Coffres', new Error(`Dossier introuvable : ${vault.path}`))
    return
  }
  await openVault(vault.id, vault.name)
}

// Ajoute un dossier existant choisi dans la fenêtre du système, puis propose de l'ouvrir
export async function openFolderAsVault(): Promise<void> {
  try {
    const picked = await window.api.pickVaultFolder('open')
    if (!picked.success) {
      if (!picked.canceled && picked.error) notifyApiError('Coffres', new Error(picked.error))
      return
    }
    const res = await window.api.addVault({ mode: 'open', path: picked.path })
    if (!res.success) {
      notifyApiError('Coffres', new Error(res.error))
      return
    }
    notifyVaultsChanged()
    await offerToOpen(res.vault)
  } catch (err) {
    notifyApiError('Coffres', err)
  }
}

export async function offerToOpen(vault: {
  id: string
  name: string
  path: string
}): Promise<void> {
  const ok = await askConfirm({
    title: `Ouvrir « ${vault.name} » maintenant ?`,
    message: `Le coffre est enregistré (${vault.path}).`,
    confirmLabel: 'Ouvrir'
  })
  if (ok) await openVault(vault.id, vault.name)
}
