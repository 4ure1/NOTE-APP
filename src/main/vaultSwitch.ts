/**
 * Changement de coffre sans relancer l'app : ordre des étapes, indépendant d'Electron (testé).
 *
 * L'interface est vidée AVANT que le dossier de notes change : aucune écriture partie de l'ancien coffre ne
 * peut arriver dans le nouveau. Si le nouveau coffre ne s'ouvre pas, l'ancien est repris.
 */
export interface VaultSwitchSteps {
  /** Écrit la saisie en attente dans le coffre actuel. */
  flush: () => Promise<{ success: boolean; error?: string }>
  /** Saisie impossible à écrire : true pour changer quand même. */
  confirmLoss: (error: string) => boolean
  /** Refuse les demandes de l'interface pendant le changement. */
  block: () => void
  unblock: () => void
  /** Vide l'interface (page blanche) : l'ancienne page ne peut plus rien demander. */
  blank: () => Promise<void>
  /** Arrête ce qui travaille sur l'ancien coffre (agent, surveillance du dossier). */
  stop: () => void
  /** Fait du dossier le coffre de travail ; lève une erreur s'il n'est pas utilisable. */
  apply: (notesDir: string) => void
  /** Enregistre le choix (app-setup.json). */
  persist: () => void
  /** Recharge l'interface. */
  load: () => Promise<void>
}

export type VaultSwitchResult =
  | { success: true }
  | { success: false; error: string; canceled?: boolean; reloaded?: boolean }

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err))

export async function runVaultSwitch(
  from: string,
  to: string,
  steps: VaultSwitchSteps
): Promise<VaultSwitchResult> {
  const flushed = await steps.flush()
  if (!flushed.success && !steps.confirmLoss(flushed.error || '')) {
    return { success: false, canceled: true, error: 'Changement de coffre annulé.' }
  }

  steps.block()
  try {
    await steps.blank()
  } catch (err) {
    // L'interface est toujours là et rien n'a changé
    steps.unblock()
    return { success: false, error: messageOf(err) }
  }

  let error: string | null = null
  try {
    steps.stop()
    steps.apply(to)
    steps.persist()
  } catch (err) {
    error = messageOf(err)
    console.error('[Vaults] changement impossible, retour au coffre précédent :', err)
    try {
      steps.apply(from)
    } catch (err2) {
      console.error('[Vaults] retour au coffre précédent :', err2)
    }
  } finally {
    steps.unblock()
  }

  try {
    await steps.load()
  } catch (err) {
    console.error('[Vaults] rechargement de l’interface :', err)
    error = error ?? messageOf(err)
  }
  return error === null ? { success: true } : { success: false, error, reloaded: true }
}
