import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

describe('errores HTTP', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'config/index.ts': `
        export const HTTP: any = {
          bodyParser: { json: { limit: '1kb' } },
          events: { onError(err: any, req: any, res: any, next: any) { req.path === '/own' ? res.status(418).json({ own: true }) : next(err) } }
        }
      `,
      'controllers/http/index.ts': `
        export class C {
          @Get('/flux') async a() { throw new FluxError('Sin permiso', { status: 403, code: 'NO', details: [1] }) }
          @Get('/bug') b() { throw new Error('clave secreta en el mensaje') }
          @Get('/own') c() { throw new Error('x') }
          @Post('/echo') d(req: any, res: any) { res.json(req.body) }
        }
      `
    })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  const post = (body: string) => fetch(`${app.url}/echo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })

  it('un FluxError conserva código, mensaje y detalles', async () => {
    const res = await fetch(`${app.url}/flux`)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: { code: 'NO', message: 'Sin permiso', details: [1] } })
  })

  it('un error interno no expone mensaje ni traza', async () => {
    const res = await fetch(`${app.url}/bug`)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: { code: 'FXL_INTERNAL', message: 'Error interno' } })
    await expect.poll(() => app.output()).toContain('clave secreta en el mensaje')
  })

  it.each([
    ['JSON mal formado', '{', 400, 'FXL_INVALID_BODY'],
    ['cuerpo demasiado grande', JSON.stringify({ a: 'x'.repeat(2000) }), 413, 'FXL_BODY_TOO_LARGE']
  ])('%s', async (_name, body, status, code) => {
    const res = await post(body as string)
    expect(res.status).toBe(status)
    expect((await res.json()).error.code).toBe(code)
  })

  it('onError de la app sigue teniendo la primera palabra', async () => {
    const res = await fetch(`${app.url}/own`)
    expect(res.status).toBe(418)
  })
})
