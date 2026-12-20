import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const pkgDir = path.resolve(__dirname, '..')
const repoModules = path.resolve(pkgDir, '..', 'node_modules')
const fxl = path.join(pkgDir, 'lib', 'index.js')

export type Files = Record<string, string>

const packageJson = (mods: string[]) => JSON.stringify({
  name: 'fixture',
  version: '1.0.0',
  dependencies: { express: '*' },
  fxl: { mods, boot: 'auto', omitAuto: false }
})

/** Escribe una app en un directorio temporal. */
export function createFixture(files: Files, mods = ['http']) {
  const base = path.join(pkgDir, 'test', '.tmp')
  fs.mkdirSync(base, { recursive: true })
  const dir = fs.mkdtempSync(path.join(base, 'app-'))
  const all: Files = {
    'package.json': packageJson(mods),
    'tsconfig.json': '{"compilerOptions":{"experimentalDecorators":true}}',
    'config/index.ts': '',
    'helpers/index.ts': '',
    'adapters/index.ts': '',
    'services/index.ts': '',
    ...files
  }
  for (const [name, content] of Object.entries(all)) {
    const file = path.join(dir, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return dir
}

const childEnv = (extra: Record<string, string> = {}) => {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_PATH: repoModules, ...extra }
  // En Windows los nombres no distinguen mayúsculas: se quitan todas las variantes.
  for (const key of Object.keys(env)) {
    if (/^(pwd|npm_package_json)$/i.test(key)) delete env[key]
  }
  return env
}

export function build(dir: string) {
  execFileSync(process.execPath, [fxl, 'build'], { cwd: dir, env: childEnv(), stdio: 'pipe' })
}

const freePort = () => new Promise<number>(resolve => {
  const server = net.createServer()
  server.listen(0, () => {
    const { port } = server.address() as net.AddressInfo
    server.close(() => resolve(port))
  })
})

/**
 * Arranca la app compilada y espera a que escuche o termine. La salida llega por tuberías aparte de las respuestas
 * HTTP: con la app viva, lo que se espera leer en ella se
 * comprueba con `expect.poll`.
 */
export async function start(dir: string) {
  const port = await freePort()
  const child = spawn(process.execPath, ['dist/main.js'], { cwd: dir, env: childEnv({ PORT: String(port) }) })
  let output = ''
  const exited = new Promise<number | null>(resolve => child.on('close', code => resolve(code)))
  const listening = await new Promise<boolean>(resolve => {
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
      if (output.includes('Servidor corriendo')) resolve(true)
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    // `close` y no `exit`: llega cuando ya se leyó toda la salida.
    child.on('close', () => resolve(false))
  })
  return {
    listening,
    exited,
    url: `http://localhost:${port}`,
    output: () => output,
    stop: () => { child.kill() }
  }
}
