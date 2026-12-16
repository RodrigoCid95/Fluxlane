import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createFixture } from './helpers'

const fxl = path.resolve(__dirname, '..', 'lib', 'index.js')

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

function runInit(dir: string) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (/^(pwd|npm_package_json)$/i.test(key)) delete env[key]
  }
  execFileSync(process.execPath, [fxl], { cwd: dir, env, stdio: 'pipe', timeout: 20000 })
}

const read = (dir: string, file: string) => fs.readFileSync(path.join(dir, file), 'utf-8')

describe('fxl sin argumentos', () => {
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
