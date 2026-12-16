import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

const controller = `
  const auth = (req: any, res: any, next: any) => req.headers.authorization ? next() : res.status(401).json({ by: 'auth' })
  const schema = { safeParse: (d: any) => d.n === 'bad' ? { success: false, error: { issues: [] } } : { success: true, data: { n: Number(d.n) } } }
  const trace = (name: string) => (req: any, res: any, next: any) => { (req.trace ??= []).push(name); next() }

  export class C {
    @Post('/route-on-top') @Before([auth]) a(req: any, res: any) { res.json({ ok: true }) }
    @Post('/validate-under-route') @Validate(schema) b(req: any, res: any) { res.json(req.body) }
    @Validate(schema) @Post('/validate-over-route') c(req: any, res: any) { res.json(req.body) }
    @Post('/auth-before-validate') @Validate(schema) @Before([auth]) d(req: any, res: any) { res.json(req.body) }
    @Endpoint({ method: 'post', path: '/endpoint', validate: schema }) e(req: any, res: any) { res.json(req.body) }
    @Get('/order') @Before([trace('first')]) @Before([trace('second')]) f(req: any, res: any) { res.json(req.trace) }
  }
`

const post = (url: string, body: object, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

describe('decoradores HTTP en cualquier orden', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({ 'controllers/http/index.ts': controller })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('@Before debajo de la ruta protege', async () => {
    expect((await post(`${app.url}/route-on-top`, {})).status).toBe(401)
  })

  it.each(['validate-under-route', 'validate-over-route', 'endpoint'])('%s valida y entrega el dato validado', async path => {
    expect((await post(`${app.url}/${path}`, { n: 'bad' })).status).toBe(400)
    const res = await post(`${app.url}/${path}`, { n: '5', extra: 1 })
    expect(await res.json()).toEqual({ n: 5 })
  })

  it('la autenticación corre antes que la validación', async () => {
    expect((await post(`${app.url}/auth-before-validate`, { n: 'bad' })).status).toBe(401)
  })

  it('varios @Before corren de arriba hacia abajo', async () => {
    expect(await (await fetch(`${app.url}/order`)).json()).toEqual(['first', 'second'])
  })
})

describe('middlewares que no se pueden aplicar detienen el arranque', () => {
  const cases = {
    'decorador sin ruta': `export class C { @Before([(q: any, s: any, n: any) => n()]) a() {} }`,
    'nombre de middleware mal escrito': `export class C { @Before(['verifyx']) @Get('/a') a() {} }`
  }

  it.each(Object.entries(cases))('%s', async (_name, source) => {
    const dir = createFixture({ 'controllers/http/index.ts': source })
    build(dir)
    const app = await start(dir)
    app.stop()
    expect(app.listening, app.output()).toBe(false)
  }, 60000)
})

describe('workers', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'controllers/http/index.ts': `
        export class C {
          @Get('/:name/:n') async a(req: any, res: any) {
            try { res.json(await emitToWorker('W:' + req.params.name, { n: req.params.n, extra: 1 })) }
            catch (e: any) { res.status(400).json({ message: e.message }) }
          }
        }
      `,
      'controllers/workers/index.ts': `
        const schema = { safeParse: (d: any) => d.n === 'bad' ? { success: false, error: { issues: [] } } : { success: true, data: { n: Number(d.n) } } }
        export class W {
          @On('under') @Validate(schema) a({ data }: any) { return data }
          @Validate(schema) @On('over') b({ data }: any) { return data }
        }
      `
    }, ['http', 'workers'])
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it.each(['under', 'over'])('@Validate %s de @On valida y entrega el dato validado', async name => {
    expect((await fetch(`${app.url}/${name}/bad`)).status).toBe(400)
    expect(await (await fetch(`${app.url}/${name}/5`)).json()).toEqual({ n: 5 })
  })
})
