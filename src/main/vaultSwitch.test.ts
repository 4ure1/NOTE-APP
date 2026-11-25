import { describe, expect, it, vi } from 'vitest'
import { runVaultSwitch, type VaultSwitchSteps } from './vaultSwitch'

function setup(over: Partial<VaultSwitchSteps> = {}): { log: string[]; steps: VaultSwitchSteps } {
  const log: string[] = []
  const note =
    (name: string) =>
    (...args: unknown[]): void => {
      log.push([name, ...args].join(' '))
    }
  const steps: VaultSwitchSteps = {
    flush: async () => {
      log.push('flush')
      return { success: true }
    },
    confirmLoss: () => {
      log.push('confirm')
      return false
    },
    block: note('block'),
    unblock: note('unblock'),
    blank: async () => note('blank')(),
    stop: note('stop'),
    apply: note('apply'),
    persist: note('persist'),
    load: async () => note('load')(),
    ...over
  }
  return { log, steps }
}

describe('changement de coffre sans relancer', () => {
  it('saisie écrite, interface vidée, puis seulement le dossier change', async () => {
    const { log, steps } = setup()
    expect(await runVaultSwitch('A', 'B', steps)).toEqual({ success: true })
    expect(log).toEqual([
      'flush',
      'block',
      'blank',
      'stop',
      'apply B',
      'persist',
      'unblock',
      'load'
    ])
  })

  it('saisie impossible à écrire : annulé si l’utilisateur refuse, rien ne change', async () => {
    const { log, steps } = setup({ flush: async () => ({ success: false, error: 'disque plein' }) })
    const res = await runVaultSwitch('A', 'B', steps)
    expect(res).toMatchObject({ success: false, canceled: true })
    expect(log).toEqual(['confirm'])
  })

  it('saisie impossible à écrire, l’utilisateur accepte : le changement se fait', async () => {
    const confirmLoss = vi.fn(() => true)
    const { steps } = setup({
      flush: async () => ({ success: false, error: 'disque plein' }),
      confirmLoss
    })
    expect(await runVaultSwitch('A', 'B', steps)).toEqual({ success: true })
    expect(confirmLoss).toHaveBeenCalledWith('disque plein')
  })

  it('interface impossible à vider : le dossier ne change jamais', async () => {
    const { log, steps } = setup({ blank: () => Promise.reject(new Error('bloquée')) })
    expect(await runVaultSwitch('A', 'B', steps)).toEqual({ success: false, error: 'bloquée' })
    expect(log).toEqual(['flush', 'block', 'unblock'])
  })

  it('nouveau coffre inutilisable : l’ancien est repris, non enregistré, interface rechargée', async () => {
    const log: string[] = []
    const { steps } = setup({
      apply: (dir) => {
        log.push(dir)
        if (dir === 'B') throw new Error('accès refusé')
      },
      persist: () => log.push('persist'),
      unblock: () => log.push('unblock'),
      load: async () => void log.push('load')
    })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const res = await runVaultSwitch('A', 'B', steps)
    expect(res).toEqual({ success: false, error: 'accès refusé', reloaded: true })
    expect(log).toEqual(['B', 'A', 'unblock', 'load'])
  })

  it('choix impossible à enregistrer : retour à l’ancien coffre', async () => {
    const dirs: string[] = []
    const { steps } = setup({
      apply: (dir) => void dirs.push(dir),
      persist: () => {
        throw new Error('lecture seule')
      }
    })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect((await runVaultSwitch('A', 'B', steps)).success).toBe(false)
    expect(dirs).toEqual(['B', 'A'])
  })
})
