#!/usr/bin/env node
// Give every worker account the Matt Pocock skills and the forum MCP server.
// Existing skills with the same name are kept (never overwritten).
const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const config = require('../lib/config')
const clients = require('../lib/clients')

const ROOT = path.resolve(__dirname, '..')
const SRC = path.join(ROOT, 'vendor', 'mattpocock-skills')
const FORUM = path.join(ROOT, 'forum', 'server.mjs')
if (!fs.existsSync(SRC)) execFileSync('git', ['clone', '-q', 'https://github.com/mattpocock/skills.git', SRC], { stdio: 'inherit' })
const SKILLS = require(path.join(SRC, '.claude-plugin', 'plugin.json')).skills.map(s => path.join(SRC, s))

function linkSkills(dir) {
  fs.mkdirSync(dir, { recursive: true })
  let added = 0
  let kept = 0
  for (const source of SKILLS) {
    const target = path.join(dir, path.basename(source))
    let existing = null
    try { existing = fs.lstatSync(target) } catch {}
    if (existing) {
      if (!existing.isSymbolicLink() || path.resolve(fs.readlinkSync(target)) !== path.resolve(source)) kept++
      continue
    }
    // A junction needs no special right on Windows.
    fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir')
    added++
  }
  console.log(`  skills in ${dir}: ${added} added, ${kept} own versions kept`)
}

const accounts = {
  claude(id, dir, run) {
    linkSkills(path.join(dir, 'skills'))
    run(['mcp', 'remove', '--scope', 'user', 'forum'], true)
    run(['mcp', 'add', '--scope', 'user', 'forum', '-e', `FORUM_AGENT=${id}`, '--', process.execPath, FORUM])
    // Unattended workers cannot answer permission prompts: allow the forum tools.
    const file = path.join(dir, 'settings.json')
    const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
    settings.permissions ??= {}
    settings.permissions.allow ??= []
    if (!settings.permissions.allow.includes('mcp__forum')) settings.permissions.allow.push('mcp__forum')
    fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`)
  },
  codex(id, dir, run) {
    linkSkills(path.join(dir, 'skills'))
    run(['mcp', 'remove', 'forum'], true)
    run(['mcp', 'add', 'forum', '--env', `FORUM_AGENT=${id}`, '--', process.execPath, FORUM])
    // Unattended workers: pre-approve this server only. Idempotent: drop our two lines, then put them back.
    const file = path.join(dir, 'config.toml')
    let ours = false
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).flatMap(line => {
      if (line.startsWith('[')) ours = line.trim() === '[mcp_servers.forum]'
      if (ours && /^(default_tools_approval_mode|tool_timeout_sec) = /.test(line)) return []
      return line.trim() === '[mcp_servers.forum]' ? [line, 'default_tools_approval_mode = "approve"', 'tool_timeout_sec = 600'] : [line]
    })
    fs.writeFileSync(file, lines.join('\n'))
  },
}

for (const provider of config.load().providers.filter(p => p.type !== 'openai')) {
  const client = clients.command(provider.type)
  if (!client) {
    console.log(`  ${provider.id} ignoré : ${clients.missing(provider.type)}`)
    continue
  }
  const dir = config.expand(provider.configDir)
  fs.mkdirSync(dir, { recursive: true })
  const env = { ...process.env, ...(provider.type === 'claude' ? { CLAUDE_CONFIG_DIR: dir } : { CODEX_HOME: dir }) }
  accounts[provider.type](provider.id, dir, (args, mayFail) => {
    try {
      execFileSync(client.file, [...client.args, ...args], { env, stdio: ['ignore', 'ignore', mayFail ? 'ignore' : 'inherit'] })
    } catch (error) {
      if (!mayFail) throw error
    }
  })
}

// Same skills for the orchestrator (dsh reads <project>/.agents/skills and ~/.agents/skills).
linkSkills(path.join(os.homedir(), '.agents', 'skills'))
