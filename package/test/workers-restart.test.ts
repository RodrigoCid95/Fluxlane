import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

describe('proceso de workers', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'controllers/http/index.ts': `
        export class C {
          @Get('/:name') async a(req: any, res: any) {
            try { res.json(await emitToWorker('W:' + req.params.name)) }
            catch (e: any) { res.status(503).json({ code: e.code }) }
          }
        }
      `,
      'controllers/workers/index.ts': `
        export class W {
          @On('pid') pid() { return process.pid }
          @On('die') die() { process.exit(3) }
        }
      `
    }, ['http', 'workers'])
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  const pid = async () => {
    for (let i = 0; i < 100; i++) {
      const res = await fetch(`${app.url}/pid`)
      if (res.ok) return await res.json() as number
      await new Promise(r => setTimeout(r, 50))
    }
    throw new Error('los workers no volvieron: ' + app.output())
  }

  it('se relanza cada vez que muere', async () => {
    let previous = await pid()
    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${app.url}/die`)
      expect(res.status).toBe(503)
      const next = await pid()
      expect(next).not.toBe(previous)
      previous = next
    }
  }, 30000)
})
