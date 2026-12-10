#!/usr/bin/env node
'use strict'
// Usage: node scripts/import-zoo.js <export.json> [--apply]
// Reads a Zoo Code / Roo Code settings export and shows (or merges) its providers and models.
// API keys in the export are ignored: set the printed environment variables yourself.
const fs = require('fs')
const config = require('../lib/config')
const { fromZoo } = require('../lib/zoo-import')
const [file, flag] = process.argv.slice(2)
if (!file) { console.error('usage: node scripts/import-zoo.js <export.json> [--apply]'); process.exit(2) }
const cfg = config.load()
const r = fromZoo(JSON.parse(fs.readFileSync(file, 'utf8')), cfg)
for (const p of r.providers) console.log(`provider ${p.id}  ${p.baseURL}  key: variable ${p.apiKeyEnv || '(none)'}`)
for (const m of r.models) console.log(`model    ${m.id}  → ${m.provider}/${m.model}`)
for (const s of r.skipped) console.log(`skipped  ${s}`)
if (flag === '--apply') {
  config.save({ ...cfg, providers: [...cfg.providers, ...r.providers], models: [...cfg.models, ...r.models] })
  console.log('merged into config/providers.json')
} else console.log('(preview only: add --apply to merge)')
