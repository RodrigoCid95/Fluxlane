import { describe, it, expect } from 'vitest'
import { build, createFixture, start, type Files } from './helpers'

const slow = `export async function db() { await new Promise(r => setTimeout(r, 700)); return { ok: true } }`
const http = `
  export class C {
    @Library('db') private db: any
    @Get('/db') a(req: any, res: any) { res.json({ db: this.db ?? null }) }
    @Get('/worker') async b(req: any, res: any) { res.json(await emitToWorker('W:db')) }
  }
`

async function run(files: Files, mods = ['http']) {
  const dir = createFixture(files, mods)
  build(dir)
  return start(dir)
}

describe('bibliotecas asíncronas', () => {
  it('el servidor no escucha hasta que estén listas', async () => {
    const app = await run({ 'libraries/index.ts': slow, 'controllers/http/index.ts': http })
    try {
      expect(app.listening, app.output()).toBe(true)
      expect(await (await fetch(`${app.url}/db`)).json()).toEqual({ db: { ok: true } })
    } finally { app.stop() }
  }, 60000)

  it.each([false, true])('los workers también las esperan (singleProcess: %s)', async singleProcess => {
    const app = await run({
      'package.json': JSON.stringify({
        name: 'fixture', version: '1.0.0', dependencies: { express: '*' },
        fxl: { mods: ['http', 'workers'], boot: 'auto', omitAuto: false, singleProcess }
      }),
      'libraries/index.ts': slow,
      'controllers/http/index.ts': http,
      'controllers/workers/index.ts': `
        export class W {
          @Library('db') private db: any
          @On('db') a() { return { db: this.db ?? null } }
        }
      `
    }, ['http', 'workers'])
    try {
      expect(await (await fetch(`${app.url}/worker`)).json()).toEqual({ db: { ok: true } })
    } finally { app.stop() }
  }, 60000)

  it('con arranque manual tampoco escucha antes', async () => {
    const app = await run({
      'package.json': JSON.stringify({
        name: 'fixture', version: '1.0.0', dependencies: { express: '*' },
        fxl: { mods: ['http'], boot: 'manual', omitAuto: false }
      }),
      'main.ts': 'initHttpServer()',
      'libraries/index.ts': slow,
      'controllers/http/index.ts': http
    })
    try {
      expect(await (await fetch(`${app.url}/db`)).json()).toEqual({ db: { ok: true } })
    } finally { app.stop() }
  }, 60000)

  it('si una falla, la app no arranca', async () => {
    const app = await run({
      'libraries/index.ts': `export async function db() { throw new Error('sin base') }`,
      'controllers/http/index.ts': http
    })
    app.stop()
    expect(app.listening, app.output()).toBe(false)
    expect(app.output()).toContain('sin base')
  }, 60000)
})
