import * as configModule from 'config'

const profiles = {}
let indices: any[] = Object.entries(configModule)
for (const [name, config] of indices) {
  Object.defineProperty(profiles, name as string, { value: config, writable: false })
}

// Variables de entorno sin las que la app no arranca (`export const REQUIRED_ENV = [...]`). `.env` ya está cargado.
const missing = ((profiles as any).REQUIRED_ENV ?? []).filter((name: string) => !process.env[name])
if (missing.length > 0) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}`)
  process.exit(1)
}

export default (name: string) => profiles[name]