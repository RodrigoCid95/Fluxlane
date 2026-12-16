import { describe, it, expect } from 'vitest'
import { build, createFixture, start } from './helpers'

// Las rutas emiten SIGTERM dentro del proceso: en Windows no se puede enviar la señal desde fuera.
const controller = `
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
  export class C {
    @Get('/stop') stop(req: any, res: any) { res.json(true); setTimeout(() => process.emit('SIGTERM'), 50) }
    @Get('/slow/:ms') async slow(req: any, res: any) {
      req.signal.addEventListener('abort', () => console.log('CANCELADA'))
      await wait(Number(req.params.ms))
      console.log('TERMINA')
      res.json({ aborted: req.signal.aborted })
    }
  }
`
const libraries = `
  export function hooks() {
    onShutdown(() => console.log('HOOK'))
    return true
  }
`

async function run(http: string, mods = ['http'], extra: Record<string, string> = {}) {
  const dir = createFixture({
    'package.json': JSON.stringify({
      name: 'fixture', version: '1.0.0', dependencies: { express: '*', 'socket.io': '*' },
      fxl: { mods, boot: 'auto', omitAuto: false }
    }),
    'config/index.ts': `export const HTTP: any = ${http}`,
    'libraries/index.ts': libraries,
    'controllers/http/index.ts': controller,
    ...extra
  }, mods)
  build(dir)
  return start(dir)
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

describe('apagado', () => {
  it.each([[['http']], [['http', 'sockets']]])('deja terminar las peticiones en curso (%j)', async mods => {
    const app = await run('{}', mods, mods.includes('sockets') ? { 'controllers/sockets/index.ts': 'export class S {}' } : {})
    try {
      const slow = fetch(`${app.url}/slow/600`)
      await wait(100)
      await fetch(`${app.url}/stop`)
      expect(await (await slow).json()).toEqual({ aborted: false })
      expect(await app.exited).toBe(0)
      const out = app.output()
      expect(out.indexOf('TERMINA')).toBeGreaterThan(-1)
      expect(out.indexOf('HOOK'), out).toBeGreaterThan(out.indexOf('TERMINA'))
    } finally { app.stop() }
  }, 60000)

  it('pasado el plazo corta las peticiones y termina', async () => {
    const app = await run('{ shutdownTimeout: 300 }')
    try {
      const slow = fetch(`${app.url}/slow/20000`).then(() => 'respondió', () => 'cortada')
      await wait(100)
      const startedAt = Date.now()
      await fetch(`${app.url}/stop`)
      expect(await app.exited).toBe(0)
      expect(Date.now() - startedAt).toBeLessThan(3000)
      expect(await slow).toBe('cortada')
      expect(app.output()).toContain('CANCELADA')
      expect(app.output()).toContain('HOOK')
    } finally { app.stop() }
  }, 60000)
})

describe('petición', () => {
  it('req.signal se activa si el cliente se va, y no si recibe la respuesta', async () => {
    const app = await run('{}')
    try {
      expect(await (await fetch(`${app.url}/slow/50`)).json()).toEqual({ aborted: false })
      expect(app.output()).not.toContain('CANCELADA')
      await fetch(`${app.url}/slow/2000`, { signal: AbortSignal.timeout(200) }).catch(() => {})
      await wait(200)
      expect(app.output()).toContain('CANCELADA')
    } finally { app.stop() }
  }, 60000)

  it('aplica los plazos configurados al servidor', async () => {
    const app = await run('{ timeouts: { request: 70000, headers: 20000, keepAlive: 9000 } }', ['http'], {
      'controllers/http/index.ts': `
        export class C {
          @Get('/t') t(req: any, res: any) {
            const { requestTimeout, headersTimeout, keepAliveTimeout } = req.socket.server
            res.json({ requestTimeout, headersTimeout, keepAliveTimeout })
          }
        }
      `
    })
    try {
      expect(await (await fetch(`${app.url}/t`)).json()).toEqual({ requestTimeout: 70000, headersTimeout: 20000, keepAliveTimeout: 9000 })
    } finally { app.stop() }
  }, 60000)
})
