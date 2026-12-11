// Reads token counters from the JSON lines of a Claude Code or Codex app-server
// output, without consuming the stream. Reports running totals { in, cached, out }.
import { StringDecoder } from 'node:string_decoder'

const claude = u => ({
  in: (u.input_tokens ?? u.inputTokens ?? 0) + (u.cache_read_input_tokens ?? u.cacheReadInputTokens ?? 0) + (u.cache_creation_input_tokens ?? u.cacheCreationInputTokens ?? 0),
  cached: u.cache_read_input_tokens ?? u.cacheReadInputTokens ?? 0,
  out: u.output_tokens ?? u.outputTokens ?? 0,
})
const sum = list => list.reduce((t, u) => ({ in: t.in + u.in, cached: t.cached + u.cached, out: t.out + u.out }), { in: 0, cached: 0, out: 0 })

export function reader(report) {
  const messages = new Map() // Claude repeats a message once per content block
  return line => {
    let e
    try { e = JSON.parse(line) } catch { return }
    if (e?.type === 'assistant' && e.message?.usage) {
      messages.set(e.message.id, claude(e.message.usage))
      report(sum([...messages.values()]))
    } else if (e?.type === 'result') {
      // modelUsage also counts the CLI's own subagents; usage does not.
      const models = Object.values(e.modelUsage ?? {})
      if (models.length) report(sum(models.map(claude)))
      else if (e.usage) report(claude(e.usage))
    } else if (e?.method === 'thread/tokenUsage/updated') {
      const t = e.params?.tokenUsage?.total
      // Codex input already includes the cached tokens.
      if (t) report({ in: t.inputTokens ?? 0, cached: t.cachedInputTokens ?? 0, out: t.outputTokens ?? 0 })
    }
  }
}

export function meter(stream, report, ...others) {
  const readers = [reader(report), ...others]
  const decoder = new StringDecoder('utf8')
  const push = stream.push
  let buffer = ''
  stream.push = function (chunk, encoding) {
    try {
      if (chunk !== null) {
        const lines = (buffer + (typeof chunk === 'string' ? chunk : decoder.write(chunk))).split('\n')
        buffer = lines.pop()
        for (const line of lines) for (const read of readers) read(line)
      }
    } catch {} // counting must never break the agent
    return push.call(this, chunk, encoding)
  }
}

// The task sent to the CLI starts with "You are <name> (<agent>)": that tells
// which copy of the agent this process is.
export function identify(stream, agent, found) {
  if (!stream) return
  const pattern = new RegExp(`You are ([^()\\n"\\\\]{1,40}) \\(${agent}\\)`)
  const write = stream.write
  stream.write = function (chunk, ...rest) {
    const name = pattern.exec(String(chunk))?.[1]
    if (name) found(name.trim())
    return write.call(this, chunk, ...rest)
  }
}
