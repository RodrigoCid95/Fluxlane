import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

describe('ruta que no existe', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'package.json': JSON.stringify({
        name: 'fixture', version: '1.0.0', dependencies: { express: '*' },
        fxl: { mods: ['http'], boot: 'manual', omitAuto: false }
      }),
      // Rutas que la app añade después de armar el servidor: el 404 no debe taparlas.
      'main.ts': `
        const { app } = initHttpServer()
        app.get('/tarde', (req: any, res: any) => res.json('tarde'))
        app.get('/tarde/error', () => { throw new Error('tarde') })
      `,
      'controllers/http/index.ts': `export class C { @Get('/a') a(req: any, res: any) { res.json(1) } }`
    }, ['http'])
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it.each([['GET', '/nada'], ['POST', '/a']])('%s %s responde 404 en JSON', async (method, path) => {
    const res = await fetch(app.url + path, { method })
    expect([res.status, await res.json()]).toEqual([404, { error: { code: 'FXL_NOT_FOUND', message: 'Ruta no encontrada' } }])
  })

  it('las rutas añadidas después responden y sus errores salen en JSON', async () => {
    expect(await (await fetch(`${app.url}/tarde`)).json()).toBe('tarde')
    const res = await fetch(`${app.url}/tarde/error`)
    expect(res.status).toBe(500)
    expect((await res.json()).error.code).toBe('FXL_INTERNAL')
  })
})
