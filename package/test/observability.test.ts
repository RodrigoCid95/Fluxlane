import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build, createFixture, start } from './helpers'

const controller = `
  export class C {
    @Get('/a') a(req: any, res: any) { res.json({ id: req.id }) }
    @Get('/boom') boom() { throw new Error('detalle') }
    @Get('/slow') async slow(req: any, res: any) { await new Promise(r => setTimeout(r, 1000)); res.json(true) }
  }
`

const fixture = (config: string, libraries = '', mods = ['http'], extra: Record<string, string> = {}) => createFixture({
  'package.json': JSON.stringify({
    name: 'fixture', version: '1.0.0', dependencies: { express: '*' }, fxl: { mods, boot: 'auto', omitAuto: false }
  }),
  'config/index.ts': config,
  'libraries/index.ts': libraries,
  'controllers/http/index.ts': controller,
  ...extra
}, mods)

async function run(config: string, libraries?: string) {
  const dir = fixture(config, libraries)
  build(dir)
  return start(dir)
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const accessLines = (output: string) => output.split(/\r?\n/).filter(l => l.includes('"type":"access"')).map(l => JSON.parse(l))

describe('id de petición y registro de accesos', () => {
  it('pone un id a cada petición y respeta el que llega si es válido', async () => {
    const app = await run('export const HTTP = {}')
    try {
      const first = await fetch(`${app.url}/a`)
      const id = first.headers.get('x-request-id')
      expect(id).toMatch(/^[0-9a-f-]{36}$/)
      expect(await first.json()).toEqual({ id })
      const given = await fetch(`${app.url}/a`, { headers: { 'x-request-id': 'abc-123' } })
      expect(given.headers.get('x-request-id')).toBe('abc-123')
      const bad = await fetch(`${app.url}/a`, { headers: { 'x-request-id': 'con espacios {}' } })
      expect(bad.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/)
      expect(accessLines(app.output())).toEqual([])
    } finally { app.stop() }
  }, 60000)

  it('con accessLog escribe una línea JSON por petición, sin la consulta', async () => {
    const app = await run('export const HTTP = { accessLog: true }')
    try {
      await (await fetch(`${app.url}/a?token=secreto`, { headers: { 'x-request-id': 'uno' } })).text()
      await (await fetch(`${app.url}/boom`, { headers: { 'x-request-id': 'dos' } })).text()
      await fetch(`${app.url}/slow`, { headers: { 'x-request-id': 'tres' }, signal: AbortSignal.timeout(100) }).catch(() => {})
      await wait(300)
      await expect.poll(() => accessLines(app.output()).length).toBe(3)
      await expect.poll(() => app.output()).toContain('[dos]')
      const [ok, boom, aborted] = accessLines(app.output())
      expect(ok).toMatchObject({ id: 'uno', method: 'GET', path: '/a', status: 200 })
      expect(typeof ok.ms).toBe('number')
      expect(boom).toMatchObject({ id: 'dos', path: '/boom', status: 500 })
      expect(aborted).toMatchObject({ id: 'tres', path: '/slow', status: null, aborted: true })
      expect(app.output()).not.toContain('secreto')
    } finally { app.stop() }
  }, 60000)
})

describe('ruta de salud', () => {
  it('no existe si no se configura', async () => {
    const app = await run('export const HTTP = {}')
    try {
      expect((await fetch(`${app.url}/health`)).status).toBe(404)
    } finally { app.stop() }
  }, 60000)

  it('corre las comprobaciones de la app, antes que sus middlewares y sin exponer errores', async () => {
    const app = await run(
      `export const HTTP = {
        health: { timeout: 200 },
        middlewares: [(req: any, res: any) => res.status(401).end()]
      }`,
      `export function checks() {
        const state = globalThis as any
        healthCheck('db', () => { if (state.down) throw new Error('clave=secreta') })
        healthCheck('lenta', () => state.down ? new Promise(() => {}) : true)
        setTimeout(() => { state.down = true }, 700)
        return true
      }`
    )
    try {
      const up = await fetch(`${app.url}/health`)
      expect([up.status, await up.json()]).toEqual([200, { status: 'ok', checks: { db: 'ok', lenta: 'ok' } }])
      await wait(900)
      const down = await fetch(`${app.url}/health`)
      expect([down.status, await down.json()]).toEqual([503, { status: 'error', checks: { db: 'error', lenta: 'error' } }])
      await expect.poll(() => app.output()).toContain('clave=secreta')
    } finally { app.stop() }
  }, 60000)

  it('admite otra ruta', async () => {
    const app = await run(`export const HTTP = { health: { path: '/estado' } }`)
    try {
      expect(await (await fetch(`${app.url}/estado`)).json()).toEqual({ status: 'ok', checks: {} })
    } finally { app.stop() }
  }, 60000)
})

describe('variables de entorno obligatorias', () => {
  const config = `export const REQUIRED_ENV = ['FXL_TEST_KEY', 'FXL_TEST_URL']`
  const libraries = `export function db() { console.log('BIBLIOTECA'); return true }`
  const cli = { 'controllers/cli/index.ts': `export class G { @Command('hola') hola() { console.log('HOLA') } }` }

  const dir = () => {
    const out = fixture(config, libraries, ['http', 'cli'], cli)
    build(out)
    return out
  }
  const node = (cwd: string, extra: Record<string, string>, ...args: string[]) => {
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_PATH: path.resolve(__dirname, '..', '..', 'node_modules'), PORT: '0', ...extra }
    delete env.PWD
    const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf-8', timeout: 5000 })
    return { status: result.status, output: result.stdout + result.stderr }
  }

  it.each([
    ['el servidor', ['dist/main.js']],
    ['createApp', ['-e', `require('./dist/app.js').createApp()`]],
    ['la CLI', ['dist/cli.js', 'G', 'hola']]
  ])('sin ellas no arranca %s, y dice cuáles faltan', (_name, args) => {
    const result = node(dir(), { FXL_TEST_URL: '' }, ...args)
    expect(result.status, result.output).toBe(1)
    expect(result.output).toContain('FXL_TEST_KEY, FXL_TEST_URL')
    expect(result.output).not.toContain('BIBLIOTECA')
  }, 60000)

  it('con ellas (entorno y .env) arranca', () => {
    const cwd = dir()
    fs.writeFileSync(path.join(cwd, '.env'), 'FXL_TEST_URL=algo\n')
    const result = node(cwd, { FXL_TEST_KEY: 'x' }, 'dist/cli.js', 'G', 'hola')
    expect(result.status, result.output).toBe(0)
    expect(result.output).toContain('HOLA')
  }, 60000)
})
