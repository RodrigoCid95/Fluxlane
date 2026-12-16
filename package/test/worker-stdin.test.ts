import { describe, it, expect } from 'vitest'
import { build, createFixture, start } from './helpers'

describe('workers en el hosting', () => {
  // Con FastCGI o LSAPI la entrada estándar es el socket del servidor web: leerla lanza `read EINVAL` y el proceso cae.
  it('el proceso de workers no lee la entrada estándar', async () => {
    const dir = createFixture({
      'controllers/http/index.ts': `export class C { @Get('/w') async w(_req: any, res: any) { res.json(await emitToWorker('W:stdin')) } }`,
      'controllers/workers/index.ts': `export class W { @On('stdin') stdin() { return { leyendo: process.stdin.readableFlowing === true } } }`
    }, ['http', 'workers'])
    build(dir)
    const app = await start(dir)
    try {
      expect(await (await fetch(`${app.url}/w`)).json()).toEqual({ leyendo: false })
    } finally { app.stop() }
  }, 60000)
})
