import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

const files = {
  'config/index.ts': `export const APP = { token: 'secreto' }`,
  'libraries/index.ts': `export const db = () => ({ user: 'ana' })`,
  'services/index.ts': `export class Sessions { valid(token: string, expected: string) { return token === expected } }`,
  'controllers/http/middlewares.ts': `
    class Base {
      @Library('db') protected db: any
    }
    let created = 0
    export class Auth extends Base {
      @Config('APP') private config: any
      @Service('Sessions') private sessions: any
      private id = ++created
      async use(req: any, res: any, next: any) {
        if (!this.sessions.valid(req.headers.authorization, this.config.token)) return res.status(401).json({})
        req.seen = { user: this.db.user, id: this.id }
        next()
      }
    }
    export class Fail {
      use(req: any, res: any, next: any) { next(new Error('boom')) }
    }
    export class Recover {
      @Library('db') private db: any
      use(error: any, req: any, res: any, next: any) { res.status(418).json({ message: error.message, user: this.db.user }) }
    }
    export class Shared extends Base {}
  `,
  'controllers/http/index.ts': `
    import { Auth, Fail, Recover, Shared } from './middlewares'
    // Exportada junto a los controladores: no se toma por uno.
    export { Auth }

    export class C {
      @Get('/a') @Before([Auth]) a(req: any, res: any) { res.json(req.seen) }
      @Endpoint({ path: '/b', before: [Auth] }) b(req: any, res: any) { res.json(req.seen) }
      @Get('/error') @Before([Fail]) @After([Recover]) c(req: any, res: any) { res.json({}) }
      @Get('/shared') @Before([Shared as any]) d(req: any, res: any) { res.json({}) }
    }
  `
}

describe('clases middleware en HTTP', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      ...files,
      // \`Shared\` no tiene \`use\`: se prueba aparte.
      'controllers/http/index.ts': files['controllers/http/index.ts']
        .replace(/.*\/shared.*\n/, '').replace(', Shared }', ' }')
    })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('inyecta @Config, @Library (también heredada) y @Service, con una sola instancia', async () => {
    expect((await fetch(`${app.url}/a`)).status).toBe(401)
    for (const path of ['a', 'b']) {
      const res = await fetch(`${app.url}/${path}`, { headers: { authorization: 'secreto' } })
      expect(await res.json()).toEqual({ user: 'ana', id: 1 })
    }
  })

  it('un use de cuatro parámetros atiende errores', async () => {
    const res = await fetch(`${app.url}/error`)
    expect(res.status).toBe(418)
    expect(await res.json()).toEqual({ message: 'boom', user: 'ana' })
  })

  it('una clase sin use detiene el arranque', async () => {
    const dir = createFixture(files)
    build(dir)
    const failed = await start(dir)
    failed.stop()
    expect(failed.listening, failed.output()).toBe(false)
    expect(failed.output()).toContain('no tiene un método "use"')
  }, 60000)
})

describe('clases middleware en workers y sockets', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'libraries/index.ts': `export const db = () => ({ user: 'ana' })`,
      'controllers/http/index.ts': `
        export class C {
          @Get('/w') async a(req: any, res: any) { res.json(await emitToWorker('W:run', {})) }
        }
      `,
      'controllers/workers/index.ts': `
        class Add {
          @Library('db') private db: any
          use({ data }: any) { data.user = this.db.user }
        }
        @Middlewares({ before: [Add] })
        export class W {
          @On('run') a({ data }: any) { return data }
        }
      `,
      'controllers/sockets/index.ts': `
        class Deny {
          @Library('db') private db: any
          use() { return this.db.user }
        }
        export class S {
          @Listener({ name: 'run', before: [Deny] }) a() { return 'no' }
        }
      `,
      'main.ts': `
        const { http } = initHttpServer()
        initSocketsServer({ http })
        initWorkerServer(true)
      `,
      'package.json': JSON.stringify({
        name: 'fixture', version: '1.0.0', dependencies: { express: '*' },
        fxl: { mods: ['http', 'sockets', 'workers'], boot: 'manual', omitAuto: false }
      })
    })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('corre en un worker', async () => {
    expect(await (await fetch(`${app.url}/w`)).json(), app.output()).toEqual({ user: 'ana' })
  })

  it('corre en un evento de sockets', async () => {
    // Cliente mínimo del protocolo de Socket.IO: `40` conecta, `421` emite con respuesta y `431` la trae.
    const ws = new WebSocket(`${app.url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`)
    try {
      const reply = await new Promise<string>((resolve, reject) => {
        ws.addEventListener('message', ({ data }) => {
          const message = String(data)
          if (message.startsWith('0')) ws.send('40')
          if (message.startsWith('40')) ws.send('421["run"]')
          if (message.startsWith('431')) resolve(message.slice(3))
        })
        ws.addEventListener('error', () => reject(new Error(app.output())))
      })
      expect(JSON.parse(reply)).toEqual([{ data: 'ana' }])
    } finally { ws.close() }
  })
})
