import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { build, createFixture, start } from './helpers'

const manifest = (mods: string[], extra: object = {}) => JSON.stringify({
  name: 'fixture', version: '1.0.0', dependencies: { express: '*', 'socket.io': '*' },
  fxl: { mods, boot: 'auto', omitAuto: false, ...extra }
})

/** Emite un evento por el protocolo de Socket.IO y devuelve la respuesta. */
async function emit(url: string, event: string) {
  const ws = new WebSocket(`${url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`)
  const reply = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('sin respuesta')), 3000)
    ws.addEventListener('message', ({ data }) => {
      const text = String(data)
      if (text.startsWith('0')) ws.send('40')
      else if (text.startsWith('40')) ws.send(`420["${event}"]`)
      else if (text.startsWith('430')) { clearTimeout(timer); resolve(text.slice(3)) }
    })
  })
  ws.close()
  return JSON.parse(reply)[0]
}

describe('errores de Sockets en una compilación', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = createFixture({
      'package.json': manifest(['http', 'sockets']),
      'controllers/http/index.ts': 'export class C {}',
      'controllers/sockets/index.ts': `
        export class S {
          @On('interno') a() { throw new Error('clave secreta') }
          @On('propio') b() { throw new FluxError('Sin saldo', { code: 'NO_BALANCE', status: 402, details: { balance: 0 } }) }
        }
      `
    }, ['http', 'sockets'])
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('un error interno no envía mensaje ni traza, pero sí se registra', async () => {
    expect(await emit(app.url, 'interno')).toEqual({ error: { code: 'FXL_INTERNAL', message: 'Error interno' } })
    await expect.poll(() => app.output()).toContain('clave secreta')
  })

  it('un FluxError llega con código, mensaje y detalles, sin traza', async () => {
    expect(await emit(app.url, 'propio')).toEqual({ error: { code: 'NO_BALANCE', message: 'Sin saldo', details: { balance: 0 } } })
  })
})

describe('@Listener', () => {
  it('pasa la revisión de tipos y no oculta el Event de JavaScript', () => {
    const dir = createFixture({
      'package.json': manifest(['sockets', 'workers', 'cli'], { typecheck: true }),
      'tsconfig.json': '{"compilerOptions":{"experimentalDecorators":true,"target":"ES2022","module":"ESNext","moduleResolution":"Bundler","noEmit":true,"skipLibCheck":true},"include":["controllers/**/*.ts","declarations.d.ts"]}',
      'declarations.d.ts': "import 'fluxlane'\nimport 'fluxlane/sockets'\nimport 'fluxlane/workers'\nimport 'fluxlane/cli'\n",
      'controllers/sockets/index.ts': `export class S { @Listener({ name: 'm' }) m() { return new Event('x').type } }`,
      'controllers/workers/index.ts': `export class W { @Listener({ name: 'tipo', validate: () => true }) tipo() { return new Event('hola').type } }`,
      'controllers/cli/index.ts': `export class G { @Command('x') x() {} }`
    }, ['sockets', 'workers', 'cli'])
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_PATH: path.resolve(__dirname, '..', '..', 'node_modules') }
    for (const key of Object.keys(env)) {
      if (/^(pwd|npm_package_json)$/i.test(key)) delete env[key]
    }
    const node = (...args: string[]) => spawnSync(process.execPath, args, { cwd: dir, env, encoding: 'utf-8', timeout: 30000 })
    const built = node(path.resolve(__dirname, '..', 'lib', 'index.js'), 'build')
    expect(built.status, built.stdout + built.stderr).toBe(0)
    // El worker crea un Event de verdad: antes `Event` era el decorador dentro de estos módulos.
    const run = node('-e', `
      process.env.FXL_WORKER = '1'
      const { fork } = require('node:child_process')
      const child = fork('dist/modules/workers.js')
      child.on('message', ({ result }) => { console.log(JSON.stringify(result)); child.disconnect() })
      child.send({ id: '1', nameEvent: 'W:tipo' })
    `)
    expect(run.stdout, run.stderr).toContain('{"ok":true,"data":"hola"}')
  }, 60000)
})
