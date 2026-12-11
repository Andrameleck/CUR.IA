// What an agent does, for the chat: one "tool" event when it starts a command or reads a file, one "tool_end" with
// what came out. Forum and hive calls are left out: the chat already shows what they say.
const clip = (text, max) => text.length > max ? `${text.slice(0, max)}\n…` : text
const asText = value => typeof value === 'string' ? value
  : Array.isArray(value) ? value.map(b => b?.text ?? '').join('\n')
  : value === undefined || value === null ? '' : JSON.stringify(value)
const hidden = name => /^(mcp__forum__|forum[_.]|agent_|StructuredOutput$)/.test(name)

export function started(id, name, input) {
  if (!id || !name || hidden(name)) return
  let args = input
  if (typeof args === 'string') try { args = JSON.parse(args) } catch {}
  const main = args?.command ?? args?.file_path ?? args?.pattern ?? args?.path ?? args?.url ?? args?.query
  const shown = main === undefined ? asText(args) : asText(main)
  return { event: 'tool', id, name, title: clip(asText(args?.description), 120), input: clip(shown, 600) }
}

export const ended = (id, output, error) => ({ event: 'tool_end', id, output: clip(asText(output).trim(), 1200), error: Boolean(error) })

// The JSON lines of a Claude Code (stream-json) or Codex (app-server) output.
export function reader(report) {
  const open = new Set()
  const start = (id, name, input) => { const step = started(id, name, input); if (step) { open.add(id); report(step) } }
  const end = (id, output, error) => { if (open.delete(id)) report(ended(id, output, error)) }
  return line => {
    let e
    try { e = JSON.parse(line) } catch { return }
    const blocks = Array.isArray(e?.message?.content) ? e.message.content : []
    if (e?.type === 'assistant') for (const b of blocks) if (b.type === 'tool_use') start(b.id, b.name, b.input)
    if (e?.type === 'user') for (const b of blocks) if (b.type === 'tool_result') end(b.tool_use_id, b.content, b.is_error)
    const item = e?.params?.item
    if (!item?.id) return
    const command = item.type === 'commandExecution'
    const edit = item.type === 'fileChange'
    if (!command && !edit) return
    if (e.method === 'item/started') start(item.id, command ? 'Bash' : 'Edit', command ? { command: item.command } : { path: (item.changes ?? []).map(c => c.path).join(', ') })
    if (e.method === 'item/completed') end(item.id, item.aggregatedOutput ?? item.status, item.exitCode > 0 || item.status === 'failed')
  }
}
