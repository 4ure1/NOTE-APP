import { describe, expect, it } from 'vitest'
import {
  classifyRpcMessage,
  prepareMidLineSuffix,
  replyToServerRequest,
  trimEchoedRest
} from './copilotRpc'

describe('messages JSON-RPC du serveur Copilot', () => {
  it('distingue réponse, demande du serveur et notification', () => {
    expect(classifyRpcMessage({ jsonrpc: '2.0', id: 3, result: { ok: 1 } })).toEqual({
      kind: 'response',
      id: 3,
      result: { ok: 1 }
    })
    expect(classifyRpcMessage({ id: 4, error: { code: -1, message: 'non' } })).toEqual({
      kind: 'response',
      id: 4,
      result: undefined,
      error: { code: -1, message: 'non' }
    })
    // Même numéro qu'une demande de l'app, mais c'est une demande du serveur (elle a une méthode)
    expect(
      classifyRpcMessage({ id: 3, method: 'workspace/configuration', params: { items: [] } })
    ).toEqual({ kind: 'request', id: 3, method: 'workspace/configuration', params: { items: [] } })
    expect(classifyRpcMessage({ method: 'window/logMessage', params: { message: 'x' } })).toEqual({
      kind: 'notification',
      method: 'window/logMessage',
      params: { message: 'x' }
    })
  })

  it('messages mal formés : ignorés', () => {
    expect(classifyRpcMessage(null)).toEqual({ kind: 'invalid' })
    expect(classifyRpcMessage('x')).toEqual({ kind: 'invalid' })
    expect(classifyRpcMessage({ id: 1 })).toEqual({ kind: 'invalid' })
  })

  it('répond aux réglages demandés, section par section', () => {
    const settings = { github: { copilot: { enable: { '*': true } } }, enableAutoCompletions: true }
    expect(
      replyToServerRequest(
        'workspace/configuration',
        { items: [{ section: 'github.copilot' }, { section: 'http' }, {}] },
        settings
      )
    ).toEqual({ result: [{ enable: { '*': true } }, null, settings] })
  })

  it('milieu de ligne avant des fermetures : ligne coupée au curseur, reste retiré de la proposition', () => {
    expect(prepareMidLineSuffix('</p>\n<p>b</p>')).toEqual({ suffix: '\n<p>b</p>', rest: '</p>' })
    expect(prepareMidLineSuffix(')";')).toEqual({ suffix: '', rest: ')";' })
    // Du vrai texte après le curseur : rien n'est changé
    expect(prepareMidLineSuffix(' et le sud</p>')).toEqual({ suffix: ' et le sud</p>', rest: '' })
    expect(prepareMidLineSuffix('\nsuite')).toEqual({ suffix: '\nsuite', rest: '' })
    expect(trimEchoedRest("l'est et l'ouest</p>", '</p>')).toBe("l'est et l'ouest")
    expect(trimEchoedRest("l'est", '</p>')).toBe("l'est")
    expect(trimEchoedRest('x', '')).toBe('x')
  })

  it('accepte les demandes d’interface, refuse les autres sans planter', () => {
    expect(replyToServerRequest('window/workDoneProgress/create', {}, {})).toEqual({ result: null })
    expect(replyToServerRequest('window/showMessageRequest', {}, {})).toEqual({ result: null })
    const other = replyToServerRequest('inconnue/methode', {}, {})
    expect('error' in other && other.error.code).toBe(-32601)
  })
})
