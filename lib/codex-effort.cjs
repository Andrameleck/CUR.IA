// Preloaded (NODE_OPTIONS) into the Codex agents: dsh starts them with a fixed command, and Codex only
// takes the reasoning level as a command line setting. Does nothing in any other Node process.
const level = process.env.HARNESS_CODEX_EFFORT
if (level && /[\\/]codex\.js$/.test(process.argv[1] ?? '') && process.argv.includes('app-server')) {
  process.argv.push('-c', `model_reasoning_effort="${level}"`)
}
