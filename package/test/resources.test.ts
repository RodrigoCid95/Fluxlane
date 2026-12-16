import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { build, createFixture, start } from './helpers'

const manifest = (mods: string[]) => JSON.stringify({
  name: 'fixture', version: '1.0.0', dependencies: { express: '*' }, fxl: { mods, boot: 'auto', omitAuto: false }
})

/** Cada proceso que abre el recurso anota cuándo lo cierra: la salida del hijo puede perderse al apagar. */
const libraries = `
  import fs from 'node:fs'
  export function pool() {
    onShutdown(async () => {
      await new Promise(r => setTimeout(r, 100))
      fs.appendFileSync('closed.log', process.pid + '\\n')
    })
    return true
  }
`

const closed = (dir: string) => {
  const file = path.join(dir, 'closed.log')
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf-8').trim().split('\n').map(Number) : []
}

describe('cierre de recursos en la CLI', () => {
  const run = (command: string) => {
    const dir = createFixture({
      'package.json': manifest(['cli']),
      'libraries/index.ts': libraries,
      'controllers/cli/index.ts': `
        export class G {
          @Command('ok') ok() {}
          @Command('falla') falla() { throw new Error('mal') }
        }
      `
    }, ['cli'])
    build(dir)
    const env = { ...process.env }
    delete env.PWD
    const result = spawnSync(process.execPath, ['dist/cli.js', 'G', command], { cwd: dir, env, encoding: 'utf-8', timeout: 10000 })
    return { dir, status: result.status, output: result.stdout + result.stderr }
  }

  it.each([['ok', 0], ['falla', 1]])('tras el comando %s corre onShutdown y sale con %i', (command, status) => {
    const result = run(command)
    expect(result.status, result.output).toBe(status)
    expect(closed(result.dir), result.output).toHaveLength(1)
  }, 60000)
})

describe('cierre de recursos en los workers', () => {
  const boot = async () => {
    const dir = createFixture({
      'package.json': manifest(['http', 'workers']),
      'libraries/index.ts': libraries,
      'controllers/http/index.ts': `
        export class C {
          @Get('/pids') async pids(req: any, res: any) { res.json([process.pid, await emitToWorker('W:pid')]) }
          @Get('/signal') async signal(req: any, res: any) { res.json(await emitToWorker('W:signal')) }
          @Get('/stop') stop(req: any, res: any) { res.json(true); setTimeout(() => process.emit('SIGTERM'), 50) }
        }
      `,
      'controllers/workers/index.ts': `
        export class W {
          @On('pid') pid() { return process.pid }
          @On('signal') signal() { setTimeout(() => process.emit('SIGINT'), 20); return true }
        }
      `
    }, ['http', 'workers'])
    build(dir)
    const app = await start(dir)
    const pids: number[] = await (await fetch(`${app.url}/pids`)).json()
    return { dir, app, pids }
  }

  it('al apagar la app, los dos procesos cierran', async () => {
    const { dir, app, pids } = await boot()
    try {
      await fetch(`${app.url}/stop`)
      expect(await app.exited).toBe(0)
      expect(closed(dir).sort(), app.output()).toEqual([...pids].sort())
    } finally { app.stop() }
  }, 60000)

  it('una señal que solo llega a los workers no los corta mientras la app sigue', async () => {
    const { dir, app, pids } = await boot()
    try {
      await fetch(`${app.url}/signal`)
      await new Promise(r => setTimeout(r, 400))
      expect(await (await fetch(`${app.url}/pids`)).json()).toEqual(pids)
      expect(closed(dir)).toEqual([])
    } finally { app.stop() }
  }, 60000)

  it('si la app muere de golpe, los workers cierran y no quedan huérfanos', async () => {
    const { dir, app, pids } = await boot()
    process.kill(pids[0], 'SIGKILL')
    await app.exited
    // En Windows el sistema corta a los hijos junto con el padre: no hay ocasión de cerrar.
    if (process.platform !== 'win32') await expect.poll(() => closed(dir), { timeout: 5000 }).toContain(pids[1])
    await expect.poll(() => {
      try { process.kill(pids[1], 0); return 'vivo' } catch { return 'terminado' }
    }, { timeout: 5000 }).toBe('terminado')
  }, 60000)
})
