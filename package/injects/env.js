import fs from 'node:fs'
import path from 'node:path'

function parseEnv(content) {
  const out = {}
  for (let line of content.split(/\r?\n/)) {
    line = line.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

function loadEnv() {
  const g = globalThis
  if (g.__fxlEnvLoaded) return
  g.__fxlEnvLoaded = true
  const file = path.resolve(process.env.PWD || process.cwd(), process.env.FXL_ENV_FILE || '.env')
  if (!fs.existsSync(file)) return
  const parsed = parseEnv(fs.readFileSync(file, 'utf-8'))
  for (const [key, value] of Object.entries(parsed)) {
    if (!(key in process.env)) process.env[key] = value
  }
}
loadEnv()

function env(name, fallback) {
  const v = process.env[name]
  return v === undefined ? fallback : v
}

export { env, parseEnv }
