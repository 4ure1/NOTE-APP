import React, { useEffect, useState } from 'react'
import Modal from './Modal'
import { askConfirm } from './ConfirmDialog'
import { CodeIcon, PuzzleIcon, SparklesIcon, XIcon } from './Icons'
import {
  DEFAULT_INLINE_AI_CONFIG,
  type CustomExtensionKind,
  type InlineAiConfig,
  type InlineAiProvider,
  type InstalledExtension,
  type LocalVscodeExtensionInfo
} from '../../../shared/vscodeExtensions'

interface ExtensionsModalProps {
  isOpen: boolean
  onClose: () => void
}

type ExtTab = 'copilot' | 'extensions' | 'create'

const DEFAULT_SNIPPETS_TEMPLATE = `{
  "Alerte Info": {
    "prefix": "info-box",
    "body": [
      "<div class=\\"callout\\">",
      "  <strong>\${1:Titre}</strong>",
      "  <p>\${2:Contenu}</p>",
      "</div>"
    ],
    "description": "Encadré d'information"
  }
}`

const DEFAULT_THEME_TEMPLATE = `{
  "type": "dark",
  "colors": {
    "editor.background": "#12131a",
    "editor.foreground": "#e2e8f0"
  },
  "tokenColors": [
    { "scope": "comment", "settings": { "foreground": "#64748b", "fontStyle": "italic" } },
    { "scope": "keyword", "settings": { "foreground": "#c084fc" } },
    { "scope": "string", "settings": { "foreground": "#34d399" } }
  ]
}`

const DEFAULT_COMMAND_TEMPLATE = `// Retourne le texte à insérer dans l'éditeur
return '<p><strong>Date :</strong> ' + new Date().toLocaleDateString('fr-FR') + '</p>';`

const PROVIDER_DEFAULTS: Record<InlineAiProvider, { endpoint: string; model: string }> = {
  local: { endpoint: '', model: 'local-context' },
  'copilot-lsp': { endpoint: '', model: 'github-copilot' },
  github: {
    endpoint: 'https://models.github.ai/inference/chat/completions',
    model: 'openai/gpt-4o-mini'
  },
  ollama: { endpoint: 'http://127.0.0.1:11434/api/generate', model: 'qwen2.5-coder:7b' },
  openai: { endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
  anthropic: {
    endpoint: 'https://api.anthropic.com/v1/messages',
    model: 'claude-3-5-haiku-latest'
  },
  gemini: { endpoint: '', model: 'gemini-2.0-flash' },
  custom: { endpoint: 'http://127.0.0.1:1234/v1/chat/completions', model: 'local-model' }
}

// Fournisseurs en cartes : ce qu'il faut pour chacun dit d'un coup d'œil (badges)
const PROVIDERS: Array<{
  id: InlineAiProvider
  name: string
  desc: string
  badges: string[]
}> = [
  {
    id: 'copilot-lsp',
    name: 'GitHub Copilot',
    desc: 'Le vrai Copilot, avec ton compte GitHub.',
    badges: ['Compte GitHub']
  },
  {
    id: 'local',
    name: 'Règles locales',
    desc: 'Fermeture des balises, LaTeX courant. Pas d’IA.',
    badges: ['Hors ligne', 'Gratuit']
  },
  {
    id: 'ollama',
    name: 'Ollama',
    desc: 'Un modèle installé sur ce PC.',
    badges: ['Hors ligne', 'Gratuit']
  },
  {
    id: 'github',
    name: 'GitHub Models',
    desc: 'Modèles de chat avec un jeton models:read.',
    badges: ['Jeton GitHub']
  },
  {
    id: 'openai',
    name: 'OpenAI et compatibles',
    desc: 'OpenAI, OpenRouter, Groq, DeepSeek…',
    badges: ['Clé API']
  },
  { id: 'anthropic', name: 'Claude', desc: 'API Anthropic.', badges: ['Clé API'] },
  { id: 'gemini', name: 'Gemini', desc: 'API Google.', badges: ['Clé API'] },
  {
    id: 'custom',
    name: 'Serveur local',
    desc: 'LM Studio ou autre serveur compatible OpenAI.',
    badges: ['Hors ligne']
  }
]

const CSS = `
.nf-ex{display:flex;flex-direction:column;min-height:0;flex:1;font-size:var(--fs-sm);color:var(--text-primary);}
.nf-ex-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px 0;}
.nf-ex-title{display:flex;align-items:center;gap:10px;}
.nf-ex-title h2{margin:0;font-size:var(--fs-lg);font-weight:600;color:var(--text-strong);}
.nf-ex-title p{margin:1px 0 0;color:var(--text-muted);font-size:var(--fs-xs);}
.nf-ex-logo{display:grid;place-items:center;width:34px;height:34px;border-radius:9px;background:var(--element-active);color:var(--accent-strong);}
.nf-ex-x{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;border:0;background:transparent;color:var(--text-muted);cursor:pointer;}
.nf-ex-x:hover{background:var(--element-bg-hover);color:var(--text-strong);}
.nf-ex-tabs{display:flex;gap:2px;padding:12px 18px 0;border-bottom:1px solid var(--border-subtle);}
.nf-ex-tab{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--text-muted);padding:8px 12px;font:inherit;font-size:var(--fs-sm);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;}
.nf-ex-tab:hover{color:var(--text-strong);}
.nf-ex-tab.on{color:var(--text-strong);border-bottom-color:var(--accent-color);}
.nf-ex-count{font-size:11px;padding:0 6px;border-radius:999px;background:var(--surface-control);color:var(--text-secondary);}
.nf-ex-body{padding:16px 18px 18px;overflow:auto;flex:1;display:flex;flex-direction:column;gap:14px;}
.nf-ex-intro{margin:0;color:var(--text-secondary);line-height:1.5;}
.nf-ex-intro kbd,.nf-ex-note kbd{font-family:var(--font-mono);font-size:10.5px;padding:1px 5px;border-radius:4px;background:var(--surface-control);border:1px solid var(--border-subtle);}
.nf-ex-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}
.nf-ex-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:11px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-control);color:var(--text-secondary);text-align:left;font:inherit;cursor:pointer;transition:border-color .12s,background .12s;}
.nf-ex-card:hover{border-color:var(--border-strong);}
.nf-ex-card.on{border-color:var(--accent-color);background:var(--element-active);}
.nf-ex-card strong{color:var(--text-strong);font-size:var(--fs-sm);}
.nf-ex-card span.d{font-size:11.5px;line-height:1.35;}
.nf-ex-badges{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto;}
.nf-ex-badge{font-size:10.5px;padding:1px 7px;border-radius:999px;background:var(--surface-sunken);color:var(--text-muted);border:1px solid var(--border-subtle);}
.nf-ex-badge.ok{color:var(--success-color);border-color:var(--success-color);}
.nf-ex-panel{display:flex;flex-direction:column;gap:12px;padding:14px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--surface-panel);}
.nf-ex-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.nf-ex-between{justify-content:space-between;}
.nf-ex-2{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.nf-ex-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;}
.nf-ex-field{display:flex;flex-direction:column;gap:4px;color:var(--text-muted);font-size:var(--fs-xs);}
.nf-ex-in{width:100%;box-sizing:border-box;padding:7px 10px;border-radius:8px;border:1px solid var(--border-input);background:var(--surface-input);color:var(--text-primary);font:inherit;font-size:var(--fs-sm);}
.nf-ex-in:focus{outline:none;border-color:var(--accent-color);}
.nf-ex-in:disabled{opacity:.55;}
.nf-ex-mono{font-family:var(--font-mono);font-size:12.5px;resize:vertical;line-height:1.5;}
.nf-ex-note{margin:0;color:var(--text-muted);font-size:11.5px;line-height:1.45;}
.nf-ex-warn{color:var(--accent-amber);}
.nf-ex-status{display:inline-flex;align-items:center;gap:7px;font-size:var(--fs-sm);color:var(--text-secondary);}
.nf-ex-dot{width:8px;height:8px;border-radius:50%;background:var(--text-muted);}
.nf-ex-dot.ok{background:var(--success-color);}
.nf-ex-dot.wait{background:var(--accent-amber);}
.nf-ex-code{font-family:var(--font-mono);font-size:15px;font-weight:700;letter-spacing:2px;padding:3px 10px;border-radius:6px;background:var(--surface-sunken);color:var(--text-strong);}
.nf-ex-msg{font-size:var(--fs-xs);color:var(--text-secondary);}
.nf-ex-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--surface-control);color:var(--text-secondary);font:inherit;font-size:var(--fs-xs);cursor:pointer;}
.nf-ex-btn:hover{border-color:var(--border-strong);color:var(--text-strong);}
.nf-ex-btn.danger:hover{border-color:var(--danger-color);color:var(--danger-color);}
.nf-ex-primary{padding:7px 14px;border-radius:8px;border:0;background:var(--accent-color);color:#fff;font:inherit;font-size:var(--fs-xs);font-weight:600;cursor:pointer;}
.nf-ex-primary:hover{background:var(--accent-color-hover);}
.nf-ex-list{display:flex;flex-direction:column;border:1px solid var(--border-subtle);border-radius:10px;overflow:hidden;}
.nf-ex-item{display:flex;gap:12px;align-items:center;padding:11px 12px;background:var(--surface-panel);}
.nf-ex-item+.nf-ex-item{border-top:1px solid var(--border-subtle);}
.nf-ex-item-ic{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:8px;background:var(--surface-control);color:var(--text-secondary);}
.nf-ex-item-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.nf-ex-item-main strong{color:var(--text-strong);}
.nf-ex-meta{font-size:11.5px;color:var(--text-muted);}
.nf-ex-empty{padding:28px 16px;text-align:center;color:var(--text-muted);border:1px dashed var(--border-subtle);border-radius:10px;}
.nf-ex-switch{position:relative;flex:none;width:32px;height:18px;border-radius:999px;border:0;background:var(--border-strong);cursor:pointer;transition:background .15s;}
.nf-ex-switch::after{content:"";position:absolute;top:3px;left:3px;width:12px;height:12px;border-radius:50%;background:var(--text-strong);transition:transform .15s;}
.nf-ex-switch.on{background:var(--accent-color);}
.nf-ex-switch.on::after{transform:translateX(14px);}
.nf-ex-scan{display:flex;flex-direction:column;gap:6px;max-height:240px;overflow:auto;}
.nf-ex-scan-item{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;background:var(--surface-control);}
@media (max-width: 900px){.nf-ex-cards{grid-template-columns:repeat(2,minmax(0,1fr));}.nf-ex-3{grid-template-columns:1fr;}}
`

export function ExtensionsModal({
  isOpen,
  onClose
}: ExtensionsModalProps): React.ReactElement | null {
  const [tab, setTab] = useState<ExtTab>('copilot')
  const [aiConfig, setAiConfig] = useState<InlineAiConfig>(DEFAULT_INLINE_AI_CONFIG)
  const [aiStatus, setAiStatus] = useState<string>('')
  const [copilotAuth, setCopilotAuth] = useState<{
    status: string
    user?: string
    userCode?: string
    verificationUri?: string
  }>({ status: 'unknown' })
  const [extensions, setExtensions] = useState<InstalledExtension[]>([])
  const [scanned, setScanned] = useState<LocalVscodeExtensionInfo[] | null>(null)
  const [scanFilter, setScanFilter] = useState('')
  const [extMsg, setExtMsg] = useState('')

  const [newName, setNewName] = useState('Mon Extension')
  const [newDesc, setNewDesc] = useState('Snippets personnalisés pour mes notes')
  const [newKind, setNewKind] = useState<CustomExtensionKind>('snippets')
  const [newPayload, setNewPayload] = useState(DEFAULT_SNIPPETS_TEMPLATE)

  const refreshExtensions = async (): Promise<void> => {
    if (!window.api?.listExtensions) return
    const list = await window.api.listExtensions()
    setExtensions(list)
    window.dispatchEvent(new Event('nf-extensions-changed'))
  }

  useEffect(() => {
    if (!isOpen) return
    if (window.api?.getInlineAiConfig) {
      void window.api.getInlineAiConfig().then((cfg) => setAiConfig(cfg))
    }
    if (window.api?.listExtensions) {
      void window.api.listExtensions().then((list) => setExtensions(list))
    }
    if (window.api?.copilotLspStatus) {
      void window.api.copilotLspStatus().then((st) => setCopilotAuth(st))
    }
  }, [isOpen])

  if (!isOpen) return null

  const saveAi = async (next: InlineAiConfig): Promise<boolean> => {
    setAiConfig(next)
    if (!window.api?.saveInlineAiConfig) {
      setAiStatus('API preload indisponible (redémarrez l’application).')
      return false
    }
    try {
      const saved = await window.api.saveInlineAiConfig(next)
      setAiConfig(saved)
      // Le bouton « Suggestions » de la barre suit ce réglage
      window.dispatchEvent(new CustomEvent('nf-inline-ai-enabled', { detail: saved.enabled }))
      setAiStatus('Réglages enregistrés.')
      return true
    } catch (err) {
      setAiStatus(`Erreur d’enregistrement : ${err instanceof Error ? err.message : String(err)}`)
      return false
    }
  }

  const testAi = async (): Promise<void> => {
    if (!window.api?.aiInlineComplete) {
      setAiStatus('API preload indisponible (redémarrez l’application).')
      return
    }
    setAiStatus('Test en cours…')
    try {
      await saveAi(aiConfig)
      const res = await window.api.aiInlineComplete({
        prefix: '<div class="card">\n  <h2>Résumé</h2>\n  <p>',
        suffix: '',
        language: 'html'
      })
      if (res.error) setAiStatus(`Erreur : ${res.error}`)
      else if (res.text) setAiStatus(`Suggestion reçue : « ${res.text.slice(0, 80)} »`)
      else setAiStatus('Aucune suggestion pour ce texte d’essai.')
    } catch (err) {
      setAiStatus(`Erreur de test : ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const chooseProvider = (p: InlineAiProvider): void => {
    const def = PROVIDER_DEFAULTS[p]
    void saveAi({
      ...aiConfig,
      provider: p,
      endpoint: def.endpoint || aiConfig.endpoint,
      model: def.model
    })
  }

  const copilotConnected = copilotAuth.status === 'OK' || copilotAuth.status === 'MaybeOk'

  const signInCopilot = async (): Promise<void> => {
    if (!window.api?.copilotLspSignIn || !window.api?.copilotLspConfirm) {
      setAiStatus('Redémarrez l’application pour activer Copilot.')
      return
    }
    setAiStatus('Connexion à GitHub…')
    const init = await window.api.copilotLspSignIn()
    setCopilotAuth(init)
    if (init.error) {
      setAiStatus(`Erreur Copilot : ${init.error}`)
      return
    }
    if (!init.userCode) return
    try {
      await navigator.clipboard.writeText(init.userCode)
    } catch (err) {
      console.debug('[Extensions] presse-papiers', err)
    }
    setAiStatus('Code copié. Collez-le dans la page GitHub ouverte dans votre navigateur…')
    const confirmed = await window.api.copilotLspConfirm(init.userCode)
    setCopilotAuth(confirmed)
    if (confirmed.status === 'OK' || confirmed.status === 'MaybeOk') {
      await saveAi({ ...aiConfig, provider: 'copilot-lsp', enabled: true })
      setAiStatus(`Connecté à GitHub Copilot${confirmed.user ? ` (${confirmed.user})` : ''}.`)
    } else if (confirmed.error) {
      setAiStatus(`Erreur de confirmation : ${confirmed.error}`)
    }
  }

  const signOutCopilot = async (): Promise<void> => {
    if (!window.api?.copilotLspSignOut) return
    setCopilotAuth(await window.api.copilotLspSignOut())
    setAiStatus('Déconnecté de GitHub Copilot.')
  }

  const handleImportVsix = async (): Promise<void> => {
    if (!window.api?.importVsixDialog) return
    const res = await window.api.importVsixDialog()
    if (res.canceled) return
    if (res.error) setExtMsg(`Erreur : ${res.error}`)
    else if (res.extension) {
      setExtMsg(`Extension importée : ${res.extension.displayName}`)
      await refreshExtensions()
    }
  }

  const handleImportFolder = async (): Promise<void> => {
    if (!window.api?.importExtensionFolderDialog) return
    const res = await window.api.importExtensionFolderDialog()
    if (res.canceled) return
    if (res.error) setExtMsg(`Erreur : ${res.error}`)
    else if (res.extension) {
      setExtMsg(`Extension importée : ${res.extension.displayName}`)
      await refreshExtensions()
    }
  }

  const handleScanVscode = async (): Promise<void> => {
    if (!window.api?.scanVscodeExtensions) return
    const list = await window.api.scanVscodeExtensions()
    setScanned(list)
    setExtMsg(
      list.length
        ? `${list.length} extensions trouvées dans ~/.vscode/extensions`
        : 'Aucune extension trouvée dans ~/.vscode/extensions.'
    )
  }

  const handleImportLocalVscode = async (folderPath: string): Promise<void> => {
    if (!window.api?.importVscodeFolder) return
    const res = await window.api.importVscodeFolder(folderPath)
    if (res.error) setExtMsg(`Erreur : ${res.error}`)
    else if (res.extension) {
      setExtMsg(`Importée : ${res.extension.displayName}`)
      await refreshExtensions()
    }
  }

  const handleDelete = async (ext: InstalledExtension): Promise<void> => {
    const ok = await askConfirm({
      title: `Supprimer « ${ext.displayName} » ?`,
      message: 'L’extension et ses fichiers seront retirés de l’app.',
      confirmLabel: 'Supprimer',
      danger: true
    })
    if (!ok) return
    try {
      await window.api.deleteExtension(ext.id)
      await refreshExtensions()
    } catch (err) {
      setExtMsg(`Erreur : ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const handleCreateCustom = async (): Promise<void> => {
    if (!window.api?.createCustomExtension || !newName.trim()) return
    try {
      const created = await window.api.createCustomExtension({
        name: newName.trim(),
        description: newDesc.trim(),
        kind: newKind,
        payload: newPayload
      })
      setExtMsg(`Extension créée : ${created.displayName}`)
      await refreshExtensions()
      setTab('extensions')
    } catch (err) {
      setExtMsg(`Erreur : ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const needsKey = aiConfig.provider !== 'local' && aiConfig.provider !== 'copilot-lsp'

  return (
    <Modal
      labelledBy="nf-ex-title"
      onClose={onClose}
      panelStyle={{ width: 880, maxWidth: '96vw', height: '86vh', maxHeight: 760 }}
    >
      <style>{CSS}</style>
      <div className="nf-ex">
        <div className="nf-ex-head">
          <div className="nf-ex-title">
            <span className="nf-ex-logo">
              <PuzzleIcon size={18} />
            </span>
            <div>
              <h2 id="nf-ex-title">Extensions</h2>
              <p>Suggestions en ligne dans le code, snippets et thèmes VS Code</p>
            </div>
          </div>
          <button type="button" className="nf-ex-x" onClick={onClose} aria-label="Fermer">
            <XIcon size={16} />
          </button>
        </div>

        <div className="nf-ex-tabs" role="tablist">
          {(
            [
              { id: 'copilot', label: 'Suggestions en ligne', icon: <SparklesIcon size={14} /> },
              {
                id: 'extensions',
                label: 'Installées',
                icon: <PuzzleIcon size={14} />,
                count: extensions.length
              },
              { id: 'create', label: 'Créer', icon: <CodeIcon size={14} /> }
            ] as Array<{ id: ExtTab; label: string; icon: React.ReactElement; count?: number }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={'nf-ex-tab' + (tab === t.id ? ' on' : '')}
              onClick={() => setTab(t.id)}
            >
              {t.icon}
              {t.label}
              {t.count !== undefined && <span className="nf-ex-count">{t.count}</span>}
            </button>
          ))}
        </div>

        <div className="nf-ex-body">
          {tab === 'copilot' && (
            <>
              <div className="nf-ex-row nf-ex-between">
                <p className="nf-ex-intro">
                  Texte fantôme dans l’éditeur de code : <kbd>Tab</kbd> pour accepter,{' '}
                  <kbd>Échap</kbd> pour ignorer.
                </p>
                <label className="nf-ex-row" style={{ cursor: 'pointer' }}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={aiConfig.enabled}
                    aria-label="Activer les suggestions en ligne"
                    className={'nf-ex-switch' + (aiConfig.enabled ? ' on' : '')}
                    onClick={() => void saveAi({ ...aiConfig, enabled: !aiConfig.enabled })}
                  />
                  <span className="nf-ex-msg">{aiConfig.enabled ? 'Activées' : 'Désactivées'}</span>
                </label>
              </div>

              <div className="nf-ex-cards" role="radiogroup" aria-label="Fournisseur">
                {PROVIDERS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={aiConfig.provider === p.id}
                    className={'nf-ex-card' + (aiConfig.provider === p.id ? ' on' : '')}
                    onClick={() => chooseProvider(p.id)}
                  >
                    <strong>{p.name}</strong>
                    <span className="d">{p.desc}</span>
                    <span className="nf-ex-badges">
                      {p.id === 'copilot-lsp' && copilotConnected ? (
                        <span className="nf-ex-badge ok">Connecté</span>
                      ) : (
                        p.badges.map((b) => (
                          <span key={b} className="nf-ex-badge">
                            {b}
                          </span>
                        ))
                      )}
                    </span>
                  </button>
                ))}
              </div>

              <div className="nf-ex-panel">
                {aiConfig.provider === 'copilot-lsp' && (
                  <>
                    <div className="nf-ex-row nf-ex-between">
                      <span className="nf-ex-status">
                        <span
                          className={
                            'nf-ex-dot' +
                            (copilotConnected ? ' ok' : copilotAuth.userCode ? ' wait' : '')
                          }
                        />
                        {copilotConnected
                          ? `Connecté à GitHub${copilotAuth.user ? ` (${copilotAuth.user})` : ''}`
                          : copilotAuth.userCode
                            ? 'En attente de validation sur GitHub'
                            : copilotAuth.status === 'NotSignedIn' ||
                                copilotAuth.status === 'unknown'
                              ? 'Non connecté'
                              : copilotAuth.status}
                      </span>
                      {copilotConnected ? (
                        <button
                          type="button"
                          className="nf-ex-btn danger"
                          onClick={() => void signOutCopilot()}
                        >
                          Se déconnecter
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="nf-ex-primary"
                          onClick={() => void signInCopilot()}
                        >
                          Se connecter avec GitHub
                        </button>
                      )}
                    </div>
                    {copilotAuth.userCode && !copilotConnected && (
                      <div className="nf-ex-row">
                        <span className="nf-ex-msg">Code à saisir</span>
                        <span className="nf-ex-code">{copilotAuth.userCode}</span>
                        <span className="nf-ex-msg">
                          sur {copilotAuth.verificationUri || 'https://github.com/login/device'}
                        </span>
                      </div>
                    )}
                    <p className="nf-ex-note">
                      Un abonnement GitHub Copilot (gratuit ou payant) est nécessaire.
                    </p>
                  </>
                )}

                {aiConfig.provider === 'local' && (
                  <p className="nf-ex-note">
                    Rien à régler : des règles simples, sans réseau ni modèle.
                  </p>
                )}

                {needsKey && (
                  <>
                    <div className="nf-ex-2">
                      <label className="nf-ex-field">
                        Adresse de l’API
                        <input
                          className="nf-ex-in"
                          value={aiConfig.endpoint}
                          onChange={(e) =>
                            setAiConfig((prev) => ({ ...prev, endpoint: e.target.value }))
                          }
                          placeholder={PROVIDER_DEFAULTS[aiConfig.provider].endpoint || 'https://…'}
                        />
                      </label>
                      <label className="nf-ex-field">
                        Modèle
                        <input
                          className="nf-ex-in"
                          value={aiConfig.model}
                          onChange={(e) =>
                            setAiConfig((prev) => ({ ...prev, model: e.target.value }))
                          }
                        />
                      </label>
                    </div>
                    <label className="nf-ex-field">
                      {aiConfig.provider === 'github'
                        ? 'Jeton GitHub (permission Models : Read)'
                        : aiConfig.provider === 'ollama' || aiConfig.provider === 'custom'
                          ? 'Clé API (souvent inutile en local)'
                          : 'Clé API'}
                      <input
                        className="nf-ex-in"
                        type="password"
                        value={aiConfig.apiKey}
                        onChange={(e) =>
                          setAiConfig((prev) => ({ ...prev, apiKey: e.target.value }))
                        }
                        placeholder={aiConfig.provider === 'github' ? 'github_pat_…' : 'sk-…'}
                        autoComplete="off"
                      />
                    </label>
                    <p className="nf-ex-note nf-ex-warn">
                      La clé est enregistrée dans le dossier de notes (.config.json) : elle suit ce
                      dossier s’il est synchronisé ou partagé.
                    </p>
                  </>
                )}

                <div className="nf-ex-row">
                  {needsKey && (
                    <button
                      type="button"
                      className="nf-ex-primary"
                      onClick={() => void saveAi(aiConfig)}
                    >
                      Enregistrer
                    </button>
                  )}
                  <button type="button" className="nf-ex-btn" onClick={() => void testAi()}>
                    Tester une suggestion
                  </button>
                  {aiStatus && <span className="nf-ex-msg">{aiStatus}</span>}
                </div>
              </div>
            </>
          )}

          {tab === 'extensions' && (
            <>
              <div className="nf-ex-row">
                <button
                  type="button"
                  className="nf-ex-primary"
                  onClick={() => void handleImportVsix()}
                >
                  Importer un .vsix
                </button>
                <button
                  type="button"
                  className="nf-ex-btn"
                  onClick={() => void handleImportFolder()}
                >
                  Importer un dossier
                </button>
                <button type="button" className="nf-ex-btn" onClick={() => void handleScanVscode()}>
                  Chercher dans mon VS Code
                </button>
                {extMsg && <span className="nf-ex-msg">{extMsg}</span>}
              </div>

              {extensions.length === 0 ? (
                <div className="nf-ex-empty">
                  Aucune extension pour le moment. Importez un fichier .vsix, cherchez dans votre VS
                  Code ou créez la vôtre.
                </div>
              ) : (
                <div className="nf-ex-list">
                  {extensions.map((ext) => (
                    <div key={ext.id} className="nf-ex-item">
                      <span className="nf-ex-item-ic">
                        <PuzzleIcon size={16} />
                      </span>
                      <div className="nf-ex-item-main">
                        <div className="nf-ex-row" style={{ gap: 6 }}>
                          <strong>{ext.displayName}</strong>
                          <span className="nf-ex-badge">
                            {ext.source === 'custom' ? 'Perso' : ext.source.toUpperCase()}
                          </span>
                        </div>
                        {ext.description && <span className="nf-ex-meta">{ext.description}</span>}
                        <span className="nf-ex-meta">
                          {ext.publisher} · v{ext.version} · {ext.snippets.length} snippets ·{' '}
                          {ext.themes.length} thèmes · {ext.commands.length} commandes
                        </span>
                        {ext.warnings.map((w, wi) => (
                          <span key={wi} className="nf-ex-meta nf-ex-warn">
                            {w}
                          </span>
                        ))}
                        {ext.enabled && ext.themes.length > 0 && (
                          <div className="nf-ex-row" style={{ marginTop: 4 }}>
                            {ext.themes.map((th) => (
                              <button
                                key={th.id}
                                type="button"
                                className="nf-ex-btn"
                                onClick={() =>
                                  window.dispatchEvent(
                                    new CustomEvent('nf-monaco-theme', { detail: th.id })
                                  )
                                }
                              >
                                Appliquer le thème {th.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ext.enabled}
                        aria-label={(ext.enabled ? 'Désactiver ' : 'Activer ') + ext.displayName}
                        title={ext.enabled ? 'Activée' : 'Désactivée'}
                        className={'nf-ex-switch' + (ext.enabled ? ' on' : '')}
                        onClick={async () => {
                          await window.api.toggleExtension(ext.id, !ext.enabled)
                          await refreshExtensions()
                        }}
                      />
                      <button
                        type="button"
                        className="nf-ex-btn danger"
                        onClick={() => void handleDelete(ext)}
                      >
                        Supprimer
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {scanned && scanned.length > 0 && (
                <div className="nf-ex-panel">
                  <div className="nf-ex-row nf-ex-between">
                    <strong>Dans votre VS Code</strong>
                    <input
                      className="nf-ex-in"
                      style={{ width: 260 }}
                      value={scanFilter}
                      onChange={(e) => setScanFilter(e.target.value)}
                      placeholder="Filtrer (thème, snippets, python…)"
                      aria-label="Filtrer les extensions trouvées"
                    />
                  </div>
                  <div className="nf-ex-scan">
                    {scanned
                      .filter((s) =>
                        `${s.displayName} ${s.id} ${s.description}`
                          .toLowerCase()
                          .includes(scanFilter.toLowerCase())
                      )
                      .map((s) => (
                        <div key={s.folderName} className="nf-ex-scan-item">
                          <div className="nf-ex-item-main">
                            <strong>{s.displayName}</strong>
                            <span className="nf-ex-meta">
                              {[
                                s.hasSnippets ? 'Snippets' : '',
                                s.hasThemes ? 'Thème' : '',
                                s.hasLanguages ? 'Langages' : '',
                                s.isBinaryOrAuthLocked ? 'Nécessite VS Code' : ''
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Métadonnées'}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="nf-ex-btn"
                            onClick={() => void handleImportLocalVscode(s.folderPath)}
                          >
                            Importer
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'create' && (
            <>
              <div className="nf-ex-3">
                <label className="nf-ex-field">
                  Nom
                  <input
                    className="nf-ex-in"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </label>
                <label className="nf-ex-field">
                  Type
                  <select
                    className="nf-ex-in"
                    value={newKind}
                    onChange={(e) => {
                      const k = e.target.value as CustomExtensionKind
                      setNewKind(k)
                      setNewPayload(
                        k === 'snippets'
                          ? DEFAULT_SNIPPETS_TEMPLATE
                          : k === 'theme'
                            ? DEFAULT_THEME_TEMPLATE
                            : DEFAULT_COMMAND_TEMPLATE
                      )
                    }}
                  >
                    <option value="snippets">Snippets VS Code</option>
                    <option value="theme">Thème de l’éditeur de code</option>
                    <option value="command">Commande personnalisée (JS)</option>
                  </select>
                </label>
                <label className="nf-ex-field">
                  Description
                  <input
                    className="nf-ex-in"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                  />
                </label>
              </div>
              <label className="nf-ex-field">
                Contenu ({newKind === 'command' ? 'JavaScript' : 'JSON'})
                <textarea
                  rows={14}
                  className="nf-ex-in nf-ex-mono"
                  value={newPayload}
                  onChange={(e) => setNewPayload(e.target.value)}
                  spellCheck={false}
                />
              </label>
              <div className="nf-ex-row">
                <button
                  type="button"
                  className="nf-ex-primary"
                  onClick={() => void handleCreateCustom()}
                >
                  Créer et activer
                </button>
                {extMsg && <span className="nf-ex-msg">{extMsg}</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
