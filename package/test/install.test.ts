import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createFixture } from './helpers'

const fxl = path.resolve(__dirname, '..', 'lib', 'index.js')
const npm = path.resolve(__dirname, '..', 'lib', 'npm.js')

/** Proyecto ya configurado y con dependencias, para que `fxl` no pregunte ni instale nada. */
function project(mods: string[], files: Record<string, string>) {
  return createFixture({
    'package.json': JSON.stringify({
      name: 'fixture',
      version: '1.0.0',
      dependencies: { express: '*', 'socket.io': '*' },
      devDependencies: { '@types/express': '*', '@types/node': '*', fluxlane: '*' },
      fxl: { mods, boot: 'auto', omitAuto: false }
    }),
    '.vscode/settings.json': '{}',
    ...files
  }, mods)
}

function runInit(dir: string, extra: Record<string, string> = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of Object.keys(env)) {
    if (/^(pwd|npm_package_json|npm_execpath)$/i.test(key)) delete env[key]
  }
  execFileSync(process.execPath, [fxl], { cwd: dir, env: { ...env, ...extra }, stdio: 'pipe', timeout: 20000 })
}

const read = (dir: string, file: string) => fs.readFileSync(path.join(dir, file), 'utf-8')

describe('fxl sin argumentos', () => {
  it('instala las dependencias que faltan sin perder el rango de versión', () => {
    const dir = createFixture({
      'package.json': JSON.stringify({ name: 'fixture', version: '1.0.0', fxl: { mods: ['http'], boot: 'auto', omitAuto: false } }),
      '.vscode/settings.json': '{}',
      // Un npm de mentira: anota lo que le piden en lugar de instalar.
      'npm-cli.js': "require('node:fs').appendFileSync('npm.log', process.argv.slice(2).join(' ') + '\\n')"
    }, ['http'])
    runInit(dir, { npm_execpath: path.join(dir, 'npm-cli.js') })
    expect(read(dir, 'npm.log').trim().split('\n')).toEqual([
      'i express@^5.2.1',
      'i @types/express@^5.0.6 -D',
      'i @types/node -D',
      'i fluxlane -D'
    ])
  })

  it('encuentra npm aunque no venga npm_execpath', () => {
    const script = `delete process.env.npm_execpath; process.stdout.write(require(${JSON.stringify(npm)})(['--version']))`
    const version = execFileSync(process.execPath, ['-e', script], { encoding: 'utf-8', timeout: 20000 })
    expect(version.trim()).toMatch(/^\d+\.\d+\.\d+/)
  })

  it('no sobrescribe los controladores existentes', () => {
    const files = {
      'controllers/http/index.ts': '// http',
      'controllers/sockets/index.ts': '// sockets',
      'controllers/workers/index.ts': '// workers',
      'controllers/cli/index.ts': '// cli'
    }
    const dir = project(['http', 'sockets', 'workers', 'cli'], files)
    runInit(dir)
    for (const [file, content] of Object.entries(files)) {
      expect(read(dir, file), file).toBe(content)
    }
  })

  it('no crea controllers/http.ts si ya existe controllers/http/index.ts', () => {
    const dir = project(['http'], { 'controllers/http/index.ts': '// http' })
    runInit(dir)
    expect(fs.existsSync(path.join(dir, 'controllers', 'http.ts'))).toBe(false)
    expect(read(dir, 'controllers/http/index.ts')).toBe('// http')
  })

  it('crea los controladores que faltan', () => {
    const dir = project(['http', 'workers'], {})
    runInit(dir)
    expect(read(dir, 'controllers/http/index.ts')).toBe('')
    expect(read(dir, 'controllers/workers/index.ts')).toBe('')
  })
})
