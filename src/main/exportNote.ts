import { buildStandaloneHtml } from '../shared/standaloneHtml'
import { dialog } from 'electron'
import { printHtmlToPdf } from './printPdf'
import { PRINT_CSS } from '../shared/printCss'
import { buildDocx } from './docxWriter'
import { sanitizeDocxModel } from '../shared/docxModel'
import fs from 'fs'
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ShadingType,
  BorderStyle
} from 'docx'

export interface ExportNoteParams {
  format: 'html' | 'pdf' | 'docx'
  title: string
  content: string
  htmlRendered?: string
  defaultFileName?: string
  /** Note exportée (images et styles rangés à côté d'elle). */
  notePath?: string
  /** Réglages de l'app visibles dans l'aperçu : couleurs du thème, police des notes. */
  extraCss?: string
  /** Note HTML lue en blocs (Word) ; absent : note Markdown, lue ligne par ligne. */
  docx?: unknown
}

/**
 * Exporte la note au format HTML autonome (styles embarqués)
 */
export async function exportToHtml(
  title: string,
  htmlContent: string,
  themeCss: string,
  defaultFileName = 'note.html',
  extraCss = ''
): Promise<{ success: boolean; filePath?: string; error?: string }> {
  try {
    const saveRes = await dialog.showSaveDialog({
      title: 'Exporter la note en HTML autonome',
      defaultPath: defaultFileName.endsWith('.html') ? defaultFileName : `${defaultFileName}.html`,
      filters: [{ name: 'Page Web HTML', extensions: ['html', 'htm'] }]
    })

    if (saveRes.canceled || !saveRes.filePath) {
      return { success: false, error: 'Annulé par l\'utilisateur' }
    }

    const fullHtml = buildStandaloneHtml(title, htmlContent, themeCss, extraCss)

    fs.writeFileSync(saveRes.filePath, fullHtml, 'utf-8')
    return { success: true, filePath: saveRes.filePath }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

/**
 * Exporte la note en PDF imprimable de haute qualité via Chromium
 */
export async function exportToPdf(
  title: string,
  htmlContent: string,
  themeCss: string,
  defaultFileName = 'note.pdf'
): Promise<{ success: boolean; filePath?: string; error?: string }> {
  try {
    const saveRes = await dialog.showSaveDialog({
      title: 'Exporter la note en PDF Pro',
      defaultPath: defaultFileName.endsWith('.pdf') ? defaultFileName : `${defaultFileName}.pdf`,
      filters: [{ name: 'Document PDF', extensions: ['pdf'] }]
    })

    if (saveRes.canceled || !saveRes.filePath) {
      return { success: false, error: 'Annulé par l\'utilisateur' }
    }

    const printHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${escapeXml(title)}</title>
  <style>
    ${themeCss}
    ${PRINT_CSS}
  </style>
</head>
<body>
  <h1 class="print-title">${escapeXml(title)}</h1>
  ${htmlContent}
  <style>${PRINT_CSS}</style>
</body>
</html>`

    const pdfBuffer = await printHtmlToPdf(printHtml, {
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `<div style="font-size:8pt;color:#71717a;text-align:right;width:100%;padding-right:20mm;font-family:sans-serif;">
        Page <span class="pageNumber"></span> / <span class="totalPages"></span>
      </div>`
    })

    fs.writeFileSync(saveRes.filePath, pdfBuffer)
    return { success: true, filePath: saveRes.filePath }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

/**
 * Exporte la note en document Word (.docx) professionnel
 */
export async function exportToDocx(
  title: string,
  rawContent: string,
  defaultFileName = 'note.docx',
  rawModel?: unknown
): Promise<{ success: boolean; filePath?: string; error?: string }> {
  try {
    const saveRes = await dialog.showSaveDialog({
      title: 'Exporter la note en Word (.docx)',
      defaultPath: defaultFileName.endsWith('.docx') ? defaultFileName : `${defaultFileName}.docx`,
      filters: [{ name: 'Document Word', extensions: ['docx'] }]
    })

    if (saveRes.canceled || !saveRes.filePath) {
      return { success: false, error: 'Annulé par l\'utilisateur' }
    }

    if (rawModel !== undefined) {
      const model = sanitizeDocxModel(rawModel)
      if (!model) return { success: false, error: 'Note illisible pour l’export Word.' }
      fs.writeFileSync(saveRes.filePath, await buildDocx(title, model))
      return { success: true, filePath: saveRes.filePath }
    }

    const paragraphs: Paragraph[] = [
      new Paragraph({
        text: title,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 200 }
      })
    ]

    // Analyse simple du contenu ligne par ligne (Markdown & texte brut)
    const lines = rawContent.split('\n')
    let inCodeBlock = false
    let codeBuffer: string[] = []

    for (const rawLine of lines) {
      const line = rawLine.trim()

      if (line.startsWith('```')) {
        if (!inCodeBlock) {
          inCodeBlock = true
          codeBuffer = []
        } else {
          inCodeBlock = false
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: codeBuffer.join('\n'),
                  font: 'Consolas',
                  size: 20
                })
              ],
              shading: {
                type: ShadingType.CLEAR,
                fill: 'F4F4F5'
              },
              border: {
                left: { style: BorderStyle.SINGLE, size: 4, color: '38BDF8' }
              },
              spacing: { before: 120, after: 120 }
            })
          )
        }
        continue
      }

      if (inCodeBlock) {
        codeBuffer.push(rawLine)
        continue
      }

      if (line.startsWith('# ')) {
        paragraphs.push(
          new Paragraph({
            text: line.replace('# ', ''),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 300, after: 100 }
          })
        )
      } else if (line.startsWith('## ')) {
        paragraphs.push(
          new Paragraph({
            text: line.replace('## ', ''),
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 240, after: 80 }
          })
        )
      } else if (line.startsWith('### ')) {
        paragraphs.push(
          new Paragraph({
            text: line.replace('### ', ''),
            heading: HeadingLevel.HEADING_3,
            spacing: { before: 180, after: 60 }
          })
        )
      } else if (line.startsWith('> ')) {
        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: line.replace('> ', ''),
                italics: true,
                color: '3F3F46'
              })
            ],
            border: {
              left: { style: BorderStyle.SINGLE, size: 6, color: 'A1A1AA' }
            },
            spacing: { before: 100, after: 100 }
          })
        )
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        paragraphs.push(
          new Paragraph({
            text: line.substring(2),
            bullet: { level: 0 },
            spacing: { before: 40, after: 40 }
          })
        )
      } else if (line.length > 0) {
        // Supprimer d'éventuelles balises HTML simples si la note est en HTML
        const stripped = line.replace(/<[^>]*>?/gm, '')
        if (stripped.trim().length > 0) {
          paragraphs.push(
            new Paragraph({
              text: stripped,
              spacing: { before: 60, after: 60 }
            })
          )
        }
      }
    }

    const doc = new Document({
      sections: [
        {
          properties: {},
          children: paragraphs
        }
      ]
    })

    const buffer = await Packer.toBuffer(doc)
    fs.writeFileSync(saveRes.filePath, buffer)

    return { success: true, filePath: saveRes.filePath }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
