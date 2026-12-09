/**
 * Keyless scripted model route (provider `script`, model `script`) used to
 * exercise tools end to end without a real LLM.
 *
 * Behaviour, decided from the last non-system message of the request:
 * - a user message containing lines `/call <tool>: <prompt>` produces one
 *   tool call per line (in parallel), with arguments
 *   `{ description, name, prompt }` as expected by dsh-tool-subagent;
 * - anything else (tool results, subagent completion notices, plain text)
 *   is echoed back as text and the turn stops.
 */
import { randomUUID } from 'node:crypto'
import z from '@deepseek-ai/schemastery'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'

export const name = 'llm-script'
export const inject = ['llm']

export const Config = z.object({
  provider: z.string().min(1).default('script'),
})

const CALL_LINE = /^\/call\s+([A-Za-z0-9_\-]+)\s*:\s*(.+)$/

function textOf(message) {
  return (message.content ?? [])
    .map(block => {
      if (block.type === 'text' || block.type === 'reasoning') return block.text
      if (block.type === 'tool-call') return `[tool-call ${block.name} ${block.arguments}]`
      return `[${block.type}]`
    })
    .join('\n')
}

function* textReply(text) {
  yield { type: 'block-start', index: 0, blockType: 'text' }
  yield { type: 'text-delta', index: 0, text }
  yield { type: 'block-end', index: 0, block: { type: 'text', text } }
  yield { type: 'usage', usage: { inputTokens: 0, outputTokens: 0 } }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

class ScriptAdapter extends LlmAdapter {
  providerInfo(provider) {
    return { id: provider, name: 'Script (test)' }
  }

  listModels(provider) {
    return Promise.resolve([{ provider, id: 'script', name: 'Scripted test model', inputModalities: ['text'] }])
  }

  async * stream(options) {
    options.signal?.throwIfAborted()
    const messages = (options.messages ?? []).filter(m => m.role !== 'system' && m.role !== 'developer')
    // Everything since the model's last answer: the user's input (plus any
    // injected reminders), or tool results / subagent completion notices.
    const lastAssistant = messages.findLastIndex(m => m.role === 'assistant')
    const tail = messages.slice(lastAssistant + 1)
    if (tail.length === 0) {
      yield* textReply('[script] empty request')
      return
    }
    const strip = s => s.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
    const hasToolResults = tail.some(m => m.role === 'tool')
    const calls = hasToolResults
      ? []
      : tail.filter(m => m.role === 'user')
        .flatMap(m => strip(textOf(m)).split('\n'))
        .map(line => CALL_LINE.exec(line.trim()))
        .filter(Boolean)
    const known = new Set((options.tools ?? []).map(t => t.name))

    if (calls.length === 0) {
      const text = tail.map(m => `## ${m.role}\n${strip(textOf(m))}`).filter(s => !s.endsWith('\n')).join('\n\n')
      yield* textReply(`[script] received:\n${text}`)
      return
    }

    const unknown = calls.filter(([, tool]) => !known.has(tool)).map(([, tool]) => tool)
    if (unknown.length > 0) {
      yield* textReply(`[script] unknown tool(s): ${unknown.join(', ')}\navailable: ${[...known].sort().join(', ')}`)
      return
    }

    let index = 0
    for (const [, tool, prompt] of calls) {
      const id = `call_${randomUUID()}`
      const name = tool.replace(/_/g, '-').toLowerCase().slice(0, 32).replace(/^[^a-z]+/, 'a')
      const args = JSON.stringify({ description: `test ${tool}`, name, prompt })
      yield { type: 'block-start', index, blockType: 'tool-call' }
      yield { type: 'tool-call-delta', index, id, name: tool, argumentsDelta: args }
      yield { type: 'block-end', index, block: { type: 'tool-call', id, name: tool, arguments: args } }
      index++
    }
    yield { type: 'usage', usage: { inputTokens: 0, outputTokens: 0 } }
    yield { type: 'finish', reason: { kind: 'tool-calls' } }
  }
}

export function apply(ctx, config) {
  ctx.llm.registerAdapter([config.provider ?? 'script'], new ScriptAdapter())
}
