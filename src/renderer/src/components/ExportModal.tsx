import React, { useId, useState } from 'react'
import Modal from './Modal'
import { docxModelOf } from '../utils/exportDocx'
import { markdownToHtml } from '../utils/markdownHtml'
import { describeExportGaps, exportCopyOf, exportExtraCss } from '../utils/exportCopy'
import { PdfIcon, DocIcon, GlobeIcon, ShareIcon, XIcon } from './Icons'

interface ExportModalProps {
  isOpen: boolean
  onClose: () => void
  noteTitle: string
  content: string
  htmlRendered?: string
  currentFilePath: string
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  noteTitle,
  content,
  htmlRendered,
  currentFilePath
}) => {
  const [selectedFormat, setSelectedFormat] = useState<'pdf' | 'docx' | 'html'>('pdf')
  const [title, setTitle] = useState(noteTitle || 'Ma Note')
  const [isExporting, setIsExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState<{ text: string; error?: boolean } | null>(null)
  // Échap ne ferme pas pendant la génération (comme le bouton Annuler, désactivé)
  const handleDismiss = (): void => {
    if (!isExporting) onClose()
  }
  const titleId = useId()
  const docTitleId = useId()

  if (!isOpen) return null

  const handleExport = async () => {
    setIsExporting(true)
    setExportMessage(null)
    try {
      if (window.api?.exportNote) {
        // Note Markdown : mise en forme par le moteur de l'aperçu
        const options = { math: !!htmlRendered }
        const source = htmlRendered ?? markdownToHtml(content)
        // Word : note lue en blocs, images locales intégrées d'abord
        let docx: unknown
        let lost: { missing?: string[]; remoteImages?: number } = {}
        if (selectedFormat === 'docx') {
          const ready = await window.api.embedNoteAssets(source, currentFilePath)
          if (!ready.success) throw new Error(ready.error)
          lost = { missing: ready.missing, remoteImages: ready.remoteImages }
          docx = await docxModelOf(ready.html, options)
        }
        const res = await window.api.exportNote({
          format: selectedFormat,
          title: title.trim() || 'Note',
          content,
          // Les couleurs du code ne sont qu'affichées dans l'aperçu : écrites ici, dans l'export seulement
          htmlRendered: selectedFormat === 'docx' ? source : await exportCopyOf(source, options),
          notePath: currentFilePath,
          extraCss: exportExtraCss(),
          docx
        })

        if (res.success && res.filePath) {
          const gaps = describeExportGaps({ ...lost, ...res })
          setExportMessage({
            text: `Exporté avec succès : ${res.filePath}` + (gaps ? `. À savoir : ${gaps}.` : '')
          })
          setTimeout(
            () => {
              onClose()
            },
            gaps ? 6000 : 1800
          )
        } else if (res.error && res.error !== "Annulé par l'utilisateur") {
          setExportMessage({ text: `Erreur : ${res.error}`, error: true })
        }
      }
    } catch (err: any) {
      setExportMessage({ text: `Erreur inattendue : ${err.message}`, error: true })
    } finally {
      setIsExporting(false)
    }
  }

  const formats = [
    {
      id: 'pdf',
      name: 'Document PDF Pro',
      icon: <PdfIcon size={20} />,
      desc: 'Mise en page A4 impeccable, numérotation de pages X/Y et application intégrale des styles de votre thème.',
      badge: 'Imprimable'
    },
    {
      id: 'docx',
      name: 'Document Word (.docx)',
      icon: <DocIcon size={20} />,
      desc: 'Document Word modifiable : titres, couleurs, listes, tableaux, code, encadrés, images. Canvas et formules en images.',
      badge: 'Éditable'
    },
    {
      id: 'html',
      name: 'Page à partager (.html)',
      icon: <GlobeIcon size={20} />,
      desc: 'Un seul fichier avec tout dedans (style, images, formules), qui s’adapte à l’écran : à envoyer sur un téléphone ou par e-mail.',
      badge: 'Léger'
    }
  ] as const

  return (
    <Modal labelledBy={titleId} onClose={handleDismiss} panelStyle={{ maxWidth: '560px' }}>
      {/* Header */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--surface-input)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--surface-raised)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShareIcon size={20} />
          <h3
            id={titleId}
            style={{ margin: 0, fontSize: 'var(--fs-lg)', color: 'var(--text-strong)' }}
          >
            Exporter la note
          </h3>
        </div>
        <button
          onClick={onClose}
          aria-label="Fermer"
          title="Fermer (Échap)"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            fontSize: 'var(--fs-xl)',
            cursor: 'pointer'
          }}
        >
          <XIcon size={14} />
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: '20px' }}>
        {/* Titre du document */}
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor={docTitleId}
            style={{
              display: 'block',
              fontSize: 'var(--fs-sm)',
              color: 'var(--text-secondary)',
              marginBottom: '6px'
            }}
          >
            Titre du document exporté :
          </label>
          <input
            id={docTitleId}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{
              width: '100%',
              backgroundColor: 'var(--surface-panel)',
              border: '1px solid var(--border-strong)',
              borderRadius: '6px',
              padding: '8px 12px',
              color: 'var(--text-strong)',
              fontSize: 'var(--fs-md)',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Choix du format */}
        <label
          style={{
            display: 'block',
            fontSize: 'var(--fs-sm)',
            color: 'var(--text-secondary)',
            marginBottom: '8px'
          }}
        >
          Format d'exportation :
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
          {formats.map((f) => {
            const isSelected = selectedFormat === f.id
            return (
              <div
                key={f.id}
                onClick={() => setSelectedFormat(f.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  border: `1px solid ${isSelected ? 'var(--accent-color)' : 'var(--border-color)'}`,
                  backgroundColor: isSelected
                    ? 'color-mix(in srgb, var(--accent-color) 8%, transparent)'
                    : 'var(--surface-panel)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <span aria-hidden="true" style={{ fontSize: 'var(--fs-2xl)' }}>
                  {f.icon}
                </span>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '2px'
                    }}
                  >
                    <span
                      style={{
                        fontSize: 'var(--fs-md)',
                        fontWeight: 600,
                        color: isSelected ? 'var(--accent-color)' : 'var(--text-primary)'
                      }}
                    >
                      {f.name}
                    </span>
                    <span
                      style={{
                        fontSize: 'var(--fs-xs)',
                        padding: '1px 6px',
                        borderRadius: '10px',
                        backgroundColor: isSelected
                          ? 'var(--accent-strong)'
                          : 'var(--surface-input)',
                        color: 'var(--text-strong)'
                      }}
                    >
                      {f.badge}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--fs-sm)',
                      color: 'var(--text-muted)',
                      lineHeight: 1.4
                    }}
                  >
                    {f.desc}
                  </div>
                </div>
                <input
                  type="radio"
                  name="export-format"
                  aria-label={f.name}
                  checked={isSelected}
                  onChange={() => setSelectedFormat(f.id)}
                  style={{ accentColor: 'var(--accent-color)' }}
                />
              </div>
            )
          })}
        </div>

        {/* Messages de statut */}
        {exportMessage && (
          <div
            role={exportMessage.error ? 'alert' : 'status'}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              fontSize: 'var(--fs-sm)',
              marginBottom: '16px',
              backgroundColor: exportMessage.error
                ? 'color-mix(in srgb, var(--danger-strong) 15%, transparent)'
                : 'color-mix(in srgb, var(--success-strong) 15%, transparent)',
              color: exportMessage.error ? 'var(--danger-color)' : 'var(--success-color)',
              border: `1px solid ${exportMessage.error ? 'var(--danger-strong)' : 'var(--success-strong)'}`
            }}
          >
            {exportMessage.text}
          </div>
        )}

        {/* Action button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            onClick={onClose}
            disabled={isExporting}
            style={{
              backgroundColor: 'var(--surface-input)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '8px 16px',
              fontSize: 'var(--fs-md)',
              cursor: 'pointer'
            }}
          >
            Annuler
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting}
            style={{
              backgroundColor: 'var(--accent-strong)',
              color: 'var(--text-strong)',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 20px',
              fontSize: 'var(--fs-md)',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            {isExporting ? 'Génération en cours...' : `Exporter en ${selectedFormat.toUpperCase()}`}
          </button>
        </div>
      </div>
    </Modal>
  )
}
