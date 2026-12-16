import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build, createFixture } from './helpers'

/** Como lo usaría una prueba de una app: importa `dist/app.js`, escucha en un puerto libre y cierra. */
const script = `
const { createApp } = require('./dist/app.js')
;(async () => {
  const first = await createApp()
  const { app, close } = await createApp()
  const server = app.listen(0)
  await new Promise(resolve => server.once('listening', resolve))
  const res = await fetch('http://localhost:' + server.address().port + '/db')
  console.log(JSON.stringify({ same: first.app === app, body: await res.json() }))
  server.close()
  await close()
})()
`

const run = (singleProcess: boolean) => {
  const dir = createFixture({
    'package.json': JSON.stringify({
      name: 'fixture', version: '1.0.0', dependencies: { express: '*' },
      fxl: { mods: ['http', 'workers'], boot: 'auto', omitAuto: false, singleProcess }
    }),
    'libraries/index.ts': `export async function db() { await new Promise(r => setTimeout(r, 300)); return 'lista' }`,
    'controllers/http/index.ts': `
      export class C {
        @Library('db') private db: any
        @Get('/db') async a(req: any, res: any) { res.json({ http: this.db, worker: await emitToWorker('W:db') }) }
      }
    `,
    'controllers/workers/index.ts': `export class W { @Library('db') private db: any; @On('db') a() { return this.db } }`
  }, ['http', 'workers'])
  build(dir)
  fs.writeFileSync(path.join(dir, 'probe.js'), script)
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_PATH: path.resolve(__dirname, '..', '..', 'node_modules') }
  // Si algo queda abierto (servidor, workers), el proceso no termina y vence el plazo.
  return spawnSync(process.execPath, ['probe.js'], { cwd: dir, env, encoding: 'utf-8', timeout: 15000 })
}

describe('createApp', () => {
  it.each([false, true])('arma la app sin escuchar y se puede cerrar (singleProcess: %s)', singleProcess => {
    const result = run(singleProcess)
    expect(result.status, result.stderr + result.stdout).toBe(0)
    expect(result.stdout).toContain(JSON.stringify({ same: true, body: { http: 'lista', worker: 'lista' } }))
    expect(result.stdout).not.toContain('Servidor corriendo')
  }, 60000)
})
