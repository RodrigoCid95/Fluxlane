import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

describe('app compilada', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'controllers/http/index.ts': `
        export class C {
          @Get('/ping') ping(req: any, res: any) { res.json({ ok: true }) }
        }
      `
    })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('responde una petición', async () => {
    expect(app.listening, app.output()).toBe(true)
    const res = await fetch(`${app.url}/ping`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })
})
