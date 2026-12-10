#!/usr/bin/env node
// (Re)create the dsh profiles used by this project:
//   agents      — from the shipped "web" template (interactive use)
//   agents-cli  — from the shipped "headless" template (extension, scripted runs, tests),
//                 plus the local test-only plugin plugins/dsh-llm-script
// Each profile gets the Claude Code and Codex subagent bundles, with the
// runtimes they pin overridden because they are too old for current models:
//   @openai/codex 0.153.4  -> gpt-6.1-sol / gpt-6-luna refused on ChatGPT accounts
//   claude-agent-sdk 0.3.263 (Claude Code 2.1.263) -> claude-opus-5-5 refused
const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const DSH = path.join(ROOT, 'node_modules', '@deepseek-ai', 'dsh')
const VERSION = require(path.join(DSH, 'package.json')).version
const CODEX_VERSION = process.env.CODEX_VERSION || '0.172.0'
const CLAUDE_SDK_VERSION = process.env.CLAUDE_SDK_VERSION || '0.3.337'
const PROFILES = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'profiles')

// dsh runs pnpm, which is installed with the engine. (Windows names the variable "Path".)
const env = { ...process.env }
const key = Object.keys(env).find(k => k.toUpperCase() === 'PATH') ?? 'PATH'
env[key] = `${path.join(ROOT, 'node_modules', '.bin')}${path.delimiter}${env[key]}`
const dsh = (args, quiet) => execFileSync(process.execPath, [path.join(DSH, 'lib', 'bin.js'), ...args], { cwd: ROOT, env, stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'] })
const link = plugin => `link:${path.join(ROOT, 'plugins', plugin).replaceAll('\\', '/')}`

function setup(profile, template, plugins) {
  const dir = path.join(PROFILES, profile)
  if (!fs.existsSync(dir)) dsh(['--profile', profile, '--from-default-profile', template, '--dump-config'], true)
  const workspace = path.join(dir, 'pnpm-workspace.yaml')
  if (!/^overrides:/m.test(fs.readFileSync(workspace, 'utf8'))) {
    fs.appendFileSync(workspace, `\noverrides:\n  "@openai/codex": "${CODEX_VERSION}"\n  "@anthropic-ai/claude-agent-sdk": "${CLAUDE_SDK_VERSION}"\n`)
  }
  dsh(['plugin', '--profile', profile, 'add', `@deepseek-ai/dsh-subagent-claude-code@${VERSION}`, `@deepseek-ai/dsh-subagent-codex@${VERSION}`, ...plugins.map(link)])
  console.log(`Profile ready: ${dir}`)
}

setup('agents', 'web', ['dsh-llm-claude-cli', 'dsh-agent-status', 'dsh-steer'])
setup('agents-cli', 'headless', ['dsh-llm-script', 'dsh-llm-claude-cli', 'dsh-agent-status', 'dsh-steer'])
