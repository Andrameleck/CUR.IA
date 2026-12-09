// Plan limits per account, asked to the official CLIs (no model call, no token read).
const { spawn, execFile } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { expand } = require('./config')

const profile = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'profiles', 'agents', 'node_modules')
const bundled = (file, fallback) => { const p = path.join(profile, file); return fs.existsSync(p) ? p : fallback }

function claude(dir) {
  const bin = bundled(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/claude`, 'claude')
  return new Promise(resolve => {
    const child = execFile(bin, ['-p', '/usage', '--output-format', 'json', '--safe-mode', '--no-session-persistence'],
      { env: { ...process.env, CLAUDE_CONFIG_DIR: dir }, timeout: 60000, cwd: os.tmpdir() }, (error, out) => {
        try {
          const parsed = JSON.parse(out)
          const text = (Array.isArray(parsed) ? parsed.findLast(e => e.type === 'result') : parsed).result
          const windows = [...text.matchAll(/^Current (.+?): (\d+)% used(?: · resets (.+))?$/gm)]
            .map(m => ({ label: m[1] === 'session' ? '5 h' : m[1].replace('week', 'semaine'), used: Number(m[2]), resets: m[3] || '' }))
          resolve(windows.length ? { windows } : { error: text.split('\n')[0].slice(0, 160) })
        } catch {
          resolve({ error: error ? 'CLI en échec (compte connecté ?)' : 'réponse illisible' })
        }
      })
    child.stdin.end()
  })
}

function codex(dir) {
  const bin = bundled('.bin/codex', 'codex')
  return new Promise(resolve => {
    const child = spawn(bin, ['app-server', '--stdio'], { env: { ...process.env, CODEX_HOME: dir }, cwd: os.tmpdir() })
    const done = value => { clearTimeout(timer); child.kill(); resolve(value) }
    const timer = setTimeout(() => done({ error: 'pas de réponse' }), 30000)
    const send = m => child.stdin.write(`${JSON.stringify(m)}\n`)
    let buffer = ''
    child.on('error', e => done({ error: e.message }))
    child.on('exit', () => done({ error: 'CLI arrêtée' }))
    child.stdin.on('error', () => {})
    child.stdout.setEncoding('utf8').on('data', data => {
      const lines = (buffer + data).split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        let m
        try { m = JSON.parse(line) } catch { continue }
        if (m.id === 1) { send({ method: 'initialized' }); send({ id: 2, method: 'account/rateLimits/read' }) }
        if (m.id !== 2) continue
        if (m.error) return done({ error: String(m.error.message).slice(0, 160) })
        const limits = m.result.rateLimits
        const windows = [limits.primary, limits.secondary].filter(Boolean).map(w => ({
          label: w.windowDurationMins >= 1440 ? 'semaine' : `${Math.round(w.windowDurationMins / 60)} h`,
          used: w.usedPercent,
          resets: w.resetsAt ? new Date(w.resetsAt * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '',
        }))
        done({ windows, plan: limits.planType })
      }
    })
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'harness-ui', title: 'harness-ui', version: '0.1.0' } } })
  })
}

async function quotas(providers) {
  return Promise.all(providers.map(async a => {
    if (a.type === 'openai') return { id: a.id, api: true, local: a.baseURL }
    const dir = expand(a.configDir)
    return { id: a.id, ...(await (a.type === 'claude' ? claude(dir) : codex(dir))) }
  }))
}

module.exports = { quotas }
