import type { InlineAiConfig, InlineCompletionRequest } from '../shared/vscodeExtensions'
import { copilotLsp } from './copilotLspService'

let activeController: AbortController | null = null

function cleanModelCompletion(raw: string): string {
  let out = raw.replace(/\r\n/g, '\n')
  // Retirer d'éventuels blocs ```lang ... ``` renvoyés par certains modèles
  const fenceMatch = out.match(/^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```$/)
  if (fenceMatch) out = fenceMatch[1]
  return out.replace(/^\n+/, '').slice(0, 1200)
}

export function computeLocalInlineCompletion(req: InlineCompletionRequest): string {
  const prefix = req.prefix || ''
  const suffix = req.suffix || ''
  const lastLine = prefix.split('\n').pop() ?? ''
  const trimmed = lastLine.trimEnd()

  // Fermeture automatique de balise HTML ouvrante
  const tagMatch = lastLine.match(/<([a-zA-Z][a-zA-Z0-9-]*)(?:\s+[^>]*)?>$/)
  if (tagMatch) {
    const tag = tagMatch[1].toLowerCase()
    const voids = ['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr']
    if (!voids.includes(tag) && !suffix.trimStart().startsWith(`</${tag}>`)) {
      return `</${tag}>`
    }
  }

  // Complétion LaTeX / Maths rapide
  if (/\\frac\{$/.test(lastLine)) return 'a}{b}'
  if (/\\sum_\{$/.test(lastLine)) return 'i=1}^{n} x_i'
  if (/\\int_\{$/.test(lastLine)) return 'a}^{b} f(x)\\,dx'
  if (/\\lim_\{$/.test(lastLine)) return 'x \\to \\infty} '

  // Structures HTML/Markdown courantes
  if (/^(\s*)-\s+\[$/.test(lastLine)) return ' ] '
  if (/^(\s*)<div class="callout/.test(trimmed) && trimmed.endsWith('>')) {
    return '\n  <p></p>\n</div>'
  }
  if (/^(\s*)<table[^>]*>$/.test(trimmed)) {
    return '\n  <tr><th>Colonne 1</th><th>Colonne 2</th></tr>\n  <tr><td></td><td></td></tr>\n</table>'
  }

  // Structures de code courantes
  if (/\bfunction\s+[a-zA-Z_$][\w$]*\($/.test(lastLine)) return ') {\n  \n}'
  if (/\bconsole\.l$/.test(lastLine)) return 'og()'
  if (/\breturn\s+$/.test(lastLine) && req.language === 'typescript') return 'null'

  return ''
}

export async function generateInlineCompletion(
  req: InlineCompletionRequest,
  config: InlineAiConfig
): Promise<{ text: string; error?: string }> {
  if (!config.enabled) return { text: '' }

  if (config.provider === 'local') {
    return { text: computeLocalInlineCompletion(req) }
  }
  if (config.provider === 'copilot-lsp') {
    return copilotLsp.inlineComplete(req)
  }

  if (activeController) {
    activeController.abort()
  }
  const controller = new AbortController()
  activeController = controller
  const timeout = setTimeout(() => controller.abort(), 8000)

  const prefixTail = (req.prefix || '').slice(-1800)
  const suffixHead = (req.suffix || '').slice(0, 600)
  const systemPrompt =
    'You are an inline code/note autocomplete engine (like GitHub Copilot). ' +
    'Return ONLY the exact text to insert at the cursor between <PREFIX> and <SUFFIX>. ' +
    'Do NOT repeat the prefix or suffix, do NOT explain, do NOT wrap in markdown code fences.'
  const userPrompt = `Language: ${req.language}\n<PREFIX>\n${prefixTail}\n</PREFIX>\n<SUFFIX>\n${suffixHead}\n</SUFFIX>`

  try {
    if (config.provider === 'ollama') {
      const endpoint = (config.endpoint || 'http://127.0.0.1:11434/api/generate').trim()
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model || 'qwen2.5-coder:7b',
          prompt: `${systemPrompt}\n\n${userPrompt}`,
          stream: false,
          options: {
            num_predict: config.maxTokens || 120,
            temperature: 0.15
          }
        })
      })
      if (!res.ok) return { text: '', error: `Ollama HTTP ${res.status}` }
      const data = (await res.json()) as { response?: string }
      return { text: cleanModelCompletion(data.response || '') }
    }

    if (config.provider === 'anthropic') {
      if (!config.apiKey) return { text: '', error: 'Clé API Anthropic manquante.' }
      const endpoint = (config.endpoint || 'https://api.anthropic.com/v1/messages').trim()
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01'
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model || 'claude-3-5-haiku-latest',
          max_tokens: config.maxTokens || 120,
          temperature: 0.15,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }]
        })
      })
      if (!res.ok) return { text: '', error: `Anthropic HTTP ${res.status}` }
      const data = (await res.json()) as { content?: Array<{ text?: string }> }
      return { text: cleanModelCompletion(data.content?.[0]?.text || '') }
    }

    if (config.provider === 'gemini') {
      if (!config.apiKey) return { text: '', error: 'Clé API Gemini manquante.' }
      const model = (config.model || 'gemini-2.0-flash').trim()
      const endpoint =
        config.endpoint && config.endpoint.includes('generativelanguage')
          ? config.endpoint.trim()
          : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
          generationConfig: {
            maxOutputTokens: config.maxTokens || 120,
            temperature: 0.15
          }
        })
      })
      if (!res.ok) return { text: '', error: `Gemini HTTP ${res.status}` }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      return {
        text: cleanModelCompletion(data.candidates?.[0]?.content?.parts?.[0]?.text || '')
      }
    }

    // GitHub Models / OpenAI / OpenRouter / Groq / DeepSeek / Custom OpenAI-compatible
    if (config.provider === 'github' && !config.apiKey) {
      return { text: '', error: 'Token GitHub (models:read) manquant.' }
    }
    const defaultEndpoint =
      config.provider === 'github'
        ? 'https://models.github.ai/inference/chat/completions'
        : 'https://api.openai.com/v1/chat/completions'
    const defaultModel = config.provider === 'github' ? 'openai/gpt-4o-mini' : 'gpt-4o-mini'
    const endpoint = (config.endpoint || defaultEndpoint).trim()
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model || defaultModel,
        max_tokens: config.maxTokens || 120,
        temperature: 0.15,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    })
    if (!res.ok) return { text: '', error: `API HTTP ${res.status}` }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    return { text: cleanModelCompletion(data.choices?.[0]?.message?.content || '') }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return { text: '' }
    return { text: '', error: err instanceof Error ? err.message : String(err) }
  } finally {
    clearTimeout(timeout)
    if (activeController === controller) activeController = null
  }
}
