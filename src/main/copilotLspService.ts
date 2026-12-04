import { app } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import fs from 'fs'
import path from 'path'
import type { InlineCompletionRequest } from '../shared/vscodeExtensions'
import {
  classifyRpcMessage,
  prepareMidLineSuffix,
  replyToServerRequest,
  trimEchoedRest
} from '../shared/copilotRpc'

// Réglages envoyés au serveur (didChangeConfiguration) et rendus quand il les redemande
const COPILOT_SETTINGS: Record<string, unknown> = {
  github: {
    copilot: {
      enable: { '*': true, html: true, markdown: true, plaintext: true }
    }
  },
  enableAutoCompletions: true
}

export interface CopilotAuthStatus {
  status: string
  user?: string
  userCode?: string
  verificationUri?: string
  error?: string
}

interface PendingRpc {
  resolve: (val: unknown) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

class CopilotLspClient {
  private proc: ChildProcessWithoutNullStreams | null = null
  private initialized = false
  private initPromise: Promise<void> | null = null
  private seq = 1
  private pending = new Map<number, PendingRpc>()
  private buffer = Buffer.alloc(0)
  private docVersion = 1
  private openedUri: string | null = null
  private stderrTail = ''

  private resolveServerScript(): string | null {
    const candidates = [
      path.join(process.cwd(), 'node_modules/@github/copilot-language-server/dist/language-server.js'),
      path.join(app.getAppPath(), 'node_modules/@github/copilot-language-server/dist/language-server.js'),
      path.join(
        process.resourcesPath || '',
        'app.asar.unpacked/node_modules/@github/copilot-language-server/dist/language-server.js'
      )
    ]
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c
    }
    return null
  }

  private handleStdout(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk])
    while (true) {
      const headerEnd = this.buffer.indexOf('\r\n\r\n')
      if (headerEnd === -1) break
      const headerStr = this.buffer.subarray(0, headerEnd).toString('ascii')
      const match = headerStr.match(/Content-Length:\s*(\d+)/i)
      if (!match) {
        this.buffer = this.buffer.subarray(headerEnd + 4)
        continue
      }
      const len = parseInt(match[1], 10)
      const bodyStart = headerEnd + 4
      if (this.buffer.length < bodyStart + len) break
      const bodyStr = this.buffer.subarray(bodyStart, bodyStart + len).toString('utf-8')
      this.buffer = this.buffer.subarray(bodyStart + len)
      let parsed: unknown
      try {
        parsed = JSON.parse(bodyStr)
      } catch (err) {
        console.error('[Copilot] message illisible du serveur', err)
        continue
      }
      const msg = classifyRpcMessage(parsed)
      if (msg.kind === 'request') {
        // Demande du serveur (réglages…) : il attend une réponse, sinon il peut rester bloqué
        const reply = replyToServerRequest(msg.method, msg.params, COPILOT_SETTINGS)
        this.sendMessage({ jsonrpc: '2.0', id: msg.id, ...reply })
      } else if (msg.kind === 'notification') {
        if (msg.method === 'window/logMessage' || msg.method === 'window/showMessage') {
          const p = (msg.params || {}) as { type?: number; message?: string }
          // type 1 : erreur, 2 : avertissement
          if (p.type === 1 || p.type === 2) console.warn('[Copilot]', p.message || '')
        }
      } else if (msg.kind === 'response' && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!
        this.pending.delete(msg.id)
        clearTimeout(p.timer)
        if (msg.error) {
          const err = new Error(msg.error.message || 'Erreur du serveur Copilot') as Error & {
            code?: number
          }
          err.code = msg.error.code
          p.reject(err)
        } else {
          p.resolve(msg.result)
        }
      }
    }
  }

  private sendMessage(payload: Record<string, unknown>): void {
    if (!this.proc || !this.proc.stdin.writable) return
    const json = JSON.stringify(payload)
    const byteLen = Buffer.byteLength(json, 'utf-8')
    this.proc.stdin.write(`Content-Length: ${byteLen}\r\n\r\n${json}`, 'utf-8')
  }

  private request(method: string, params?: unknown, timeoutMs = 15000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.proc) {
        reject(new Error('Serveur Copilot non démarré.'))
        return
      }
      const id = this.seq++
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new Error(`Timeout Copilot LSP (${method})`))
        }
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      this.sendMessage({ jsonrpc: '2.0', id, method, params: params ?? {} })
    })
  }

  private notify(method: string, params?: unknown): void {
    this.sendMessage({ jsonrpc: '2.0', method, params: params ?? {} })
  }

  async ensureStarted(): Promise<void> {
    if (this.initialized && this.proc) return
    if (this.initPromise) return this.initPromise

    this.initPromise = (async () => {
      const script = this.resolveServerScript()
      if (!script) {
        throw new Error('Package @github/copilot-language-server introuvable.')
      }
      const proc = spawn(process.execPath, [script, '--stdio'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
      })
      this.proc = proc
      proc.stdout.on('data', (d: Buffer) => this.handleStdout(d))
      // Journal du serveur : toujours lu (un tuyau plein bloquait le serveur), seule la fin est gardée
      proc.stderr.on('data', (d: Buffer) => {
        this.stderrTail = (this.stderrTail + d.toString('utf-8')).slice(-4000)
      })
      proc.on('error', (err) => {
        console.error('[Copilot] démarrage du serveur impossible', err)
      })
      proc.on('exit', (code) => {
        if (code) {
          console.error('[Copilot] serveur arrêté (code ' + code + ')', this.stderrTail.slice(-800))
        }
        this.proc = null
        this.initialized = false
        this.initPromise = null
        this.openedUri = null
        for (const p of this.pending.values()) {
          clearTimeout(p.timer)
          p.reject(new Error('Serveur Copilot arrêté.'))
        }
        this.pending.clear()
      })

      await this.request('initialize', {
        processId: process.pid,
        rootUri: null,
        capabilities: {
          workspace: { configuration: true },
          textDocument: {
            inlineCompletion: { dynamicRegistration: false }
          }
        },
        initializationOptions: {
          editorInfo: { name: 'note-app', version: '1.0.0' },
          editorPluginInfo: { name: 'note-app-copilot', version: '1.0.0' }
        }
      })
      this.notify('initialized', {})
      this.notify('workspace/didChangeConfiguration', { settings: COPILOT_SETTINGS })
      this.initialized = true
    })()

    try {
      await this.initPromise
    } catch (err) {
      this.initPromise = null
      throw err
    }
  }

  async checkStatus(): Promise<CopilotAuthStatus> {
    try {
      await this.ensureStarted()
      const res = (await this.request('checkStatus', {})) as {
        status?: string
        user?: string
      }
      return { status: res?.status || 'NotSignedIn', user: res?.user }
    } catch (err) {
      return {
        status: 'Error',
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  async signIn(): Promise<CopilotAuthStatus> {
    try {
      await this.ensureStarted()
      let res: { status?: string; user?: string; userCode?: string; verificationUri?: string }
      try {
        res = (await this.request('signIn', {})) as typeof res
      } catch (err) {
        const code = (err as { code?: number })?.code
        if (code === -32601) {
          res = (await this.request('signInInitiate', {})) as typeof res
        } else {
          throw err
        }
      }
      return {
        status: res?.status || 'PromptUserDeviceFlow',
        user: res?.user,
        userCode: res?.userCode,
        verificationUri: res?.verificationUri
      }
    } catch (err) {
      return { status: 'Error', error: err instanceof Error ? err.message : String(err) }
    }
  }

  async confirmSignIn(userCode: string): Promise<CopilotAuthStatus> {
    try {
      await this.ensureStarted()
      const res = (await this.request(
        'signInConfirm',
        { userCode },
        120000
      )) as { status?: string; user?: string }
      this.authCheckedAt = 0
      return { status: res?.status || 'NotSignedIn', user: res?.user }
    } catch (err) {
      return { status: 'Error', error: err instanceof Error ? err.message : String(err) }
    }
  }

  async signOut(): Promise<CopilotAuthStatus> {
    try {
      await this.ensureStarted()
      await this.request('signOut', {})
      this.authCheckedAt = 0
      return { status: 'NotSignedIn' }
    } catch (err) {
      return { status: 'Error', error: err instanceof Error ? err.message : String(err) }
    }
  }

  private authCheckedAt = 0
  private signedIn = false

  async inlineComplete(req: InlineCompletionRequest): Promise<{ text: string; error?: string }> {
    try {
      await this.ensureStarted()
      // Non connecté : le serveur renvoie du vide sans dire pourquoi. État revérifié chaque minute.
      if (Date.now() - this.authCheckedAt > 60_000) {
        const st = await this.checkStatus()
        this.authCheckedAt = Date.now()
        // Mêmes états « connecté » que la fenêtre Extensions
        this.signedIn = st.status === 'OK' || st.status === 'AlreadySignedIn' || st.status === 'MaybeOk'
      }
      if (!this.signedIn) {
        return { text: '', error: 'Copilot : non connecté à GitHub (Extensions › Copilot).' }
      }
      const langMap: Record<string, string> = {
        html: 'html',
        markdown: 'markdown',
        javascript: 'javascript',
        typescript: 'typescript',
        css: 'css',
        json: 'json',
        python: 'python'
      }
      const extMap: Record<string, string> = {
        html: 'html',
        markdown: 'md',
        javascript: 'js',
        typescript: 'ts',
        css: 'css',
        json: 'json',
        python: 'py'
      }
      const lang = langMap[req.language] || 'markdown'
      const ext = extMap[lang] || 'md'
      const uri = `file:///note-app/active.${ext}`
      // Milieu de ligne avant `</p>` : envoyé comme une fin de ligne (Copilot y propose plus volontiers)
      const midLine = prepareMidLineSuffix(req.suffix || '')
      const fullText = (req.prefix || '') + midLine.suffix
      const linesBefore = (req.prefix || '').split('\n')
      const line = Math.max(0, linesBefore.length - 1)
      const character = (linesBefore[linesBefore.length - 1] || '').length

      if (this.openedUri !== uri) {
        if (this.openedUri) {
          this.notify('textDocument/didClose', { textDocument: { uri: this.openedUri } })
        }
        this.openedUri = uri
        this.docVersion = 1
        this.notify('textDocument/didOpen', {
          textDocument: { uri, languageId: lang, version: this.docVersion, text: fullText }
        })
      } else {
        this.docVersion += 1
        this.notify('textDocument/didChange', {
          textDocument: { uri, version: this.docVersion },
          contentChanges: [{ text: fullText }]
        })
      }

      interface LspInlineRange {
        start?: { line?: number; character?: number }
        end?: { line?: number; character?: number }
      }
      interface LspInlineItem {
        insertText?: string
        range?: LspInlineRange
      }

      const stripLinePrefix = (raw: string, range?: LspInlineRange): string => {
        if (!raw) return ''
        const currentLine = linesBefore[linesBefore.length - 1] || ''
        const startLine = range?.start?.line ?? line
        const endLine = range?.end?.line ?? line
        if (startLine === line && endLine === line) {
          const startChar = Math.max(0, Math.min(currentLine.length, range?.start?.character ?? 0))
          const endChar = Math.max(
            startChar,
            Math.min(currentLine.length, range?.end?.character ?? character)
          )
          const replacedPrefix = currentLine.slice(startChar, endChar)
          if (replacedPrefix && raw.startsWith(replacedPrefix)) {
            return raw.slice(replacedPrefix.length)
          }
        }
        return raw
      }

      const res = (await this.request(
        'textDocument/inlineCompletion',
        {
          textDocument: { uri, version: this.docVersion },
          position: { line, character },
          // 1 = demande automatique (frappe) ; options de mise en forme attendues par le serveur Copilot
          context: { triggerKind: 1 },
          formattingOptions: { tabSize: 2, insertSpaces: true }
        },
        6000
      )) as { items?: LspInlineItem[] } | LspInlineItem[] | null

      const items = Array.isArray(res) ? res : res?.items || []
      const first = items[0]
      let text = typeof first?.insertText === 'string' ? stripLinePrefix(first.insertText, first.range) : ''

      if (!text) {
        const legacyRes = (await this.request(
          'getCompletions',
          {
            doc: {
              source: fullText,
              tabSize: 2,
              indentSize: 2,
              insertSpaces: true,
              path: `/note-app/active.${ext}`,
              uri,
              relativePath: `active.${ext}`,
              languageId: lang,
              position: { line, character },
              version: this.docVersion
            }
          },
          6000
        )) as { completions?: Array<{ text?: string; range?: LspInlineRange }> } | null
        const comp = legacyRes?.completions?.[0]
        if (typeof comp?.text === 'string') {
          text = stripLinePrefix(comp.text, comp.range)
        }
      }

      return { text: trimEchoedRest(text, midLine.rest) }
    } catch (err) {
      // Demande remplacée par une plus récente (frappe continue) : normal, pas une erreur à montrer
      const code = (err as { code?: number })?.code
      const message = err instanceof Error ? err.message : String(err)
      if (code === -32800 || /superseded|cancel/i.test(message)) return { text: '' }
      return { text: '', error: message }
    }
  }

  dispose(): void {
    if (this.proc) {
      this.proc.kill()
      this.proc = null
    }
  }
}

export const copilotLsp = new CopilotLspClient()
