/**
 * Ce que l'interface retient pour un coffre (notes ouvertes, dossiers dépliés) : mis de côté quand on quitte
 * un coffre, repris quand on y revient. Appelé au démarrage de l'interface, avant l'affichage.
 */
export const VAULT_SESSION_KEYS = ['app_last_selected_files', 'sidebar_open_folders']
const CURRENT_KEY = 'nf_session_vault'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function swapVaultSession(store: Store, vaultId: string): void {
  const previous = store.getItem(CURRENT_KEY)
  if (previous === vaultId) return
  if (previous !== null) {
    for (const key of VAULT_SESSION_KEYS) {
      const current = store.getItem(key)
      if (current !== null) store.setItem(`vault_${previous}_${key}`, current)
      const saved = store.getItem(`vault_${vaultId}_${key}`)
      if (saved !== null) store.setItem(key, saved)
      else store.removeItem(key)
    }
  }
  store.setItem(CURRENT_KEY, vaultId)
}
