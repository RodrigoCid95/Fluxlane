function loadEnv() {
  const g = globalThis
  if (g.__fxlEnvLoaded) return
  g.__fxlEnvLoaded = true
  const fs = require('node:fs')
  const path = require('node:path')
  const file = path.resolve(process.env.PWD || process.cwd(), process.env.FXL_ENV_FILE || '.env')
  if (!fs.existsSync(file)) return
  for (let line of fs.readFileSync(file, 'utf-8').split(/\r?\n/)) {
    line = line.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = value // no pisa variables reales del entorno
  }
}
loadEnv()

function env(name, fallback) {
  const v = process.env[name]
  return v === undefined ? fallback : v
}

export { env }
