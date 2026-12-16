import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createFixture } from './helpers'

const pkg = path.resolve(__dirname, '..')

function run(dir: string, ...args: string[]) {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_PATH: path.resolve(pkg, '..', 'node_modules') }
  for (const key of Object.keys(env)) {
    if (/^(pwd|npm_package_json)$/i.test(key)) delete env[key]
  }
  return spawnSync(process.execPath, [path.join(pkg, 'lib', 'index.js'), ...args], { cwd: dir, env, encoding: 'utf-8', timeout: 30000 })
}

/** Lee el zip por su directorio central, como lo haría un descompresor. */
function unzip(file: string) {
  const zip = fs.readFileSync(file)
  const end = zip.length - 22
  const files = new Map<string, Buffer>()
  let position = zip.readUInt32LE(end + 16)
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const size = zip.readUInt32LE(position + 20)
    const nameLength = zip.readUInt16LE(position + 28)
    const local = zip.readUInt32LE(position + 42)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    files.set(zip.toString('utf-8', position + 46, position + 46 + nameLength), zlib.inflateRawSync(zip.subarray(start, start + size)))
    position += 46 + nameLength
  }
  return files
}

const manifest = (extra: object = {}) => JSON.stringify({
  name: '@equipo/mi-app',
  version: '2.3.4',
  dependencies: { express: '*' },
  devDependencies: { typescript: '*' },
  fxl: { mods: ['http'], boot: 'auto', omitAuto: false, resources: ['public'], ...extra }
})

describe('fxl package', () => {
  it('compila en limpio y deja en el zip solo la distribución', () => {
    const dir = createFixture({
      'package.json': manifest(),
      'controllers/http/index.ts': 'export class C {}',
      'public/año.txt': 'contenido',
      'dist/viejo.js': 'sobra',
      '.env': 'CLAVE=secreta'
    })
    const result = run(dir, 'package')
    expect(result.status, result.stdout + result.stderr).toBe(0)

    const files = unzip(path.join(dir, 'equipo-mi-app-2.3.4.zip'))
    const names = [...files.keys()]
    expect(names).toEqual(expect.arrayContaining(['main.js', 'package.json', 'modules/http.js', 'public/año.txt']))
    expect(names).not.toContain('viejo.js')
    expect(names.some(name => name.includes('.env'))).toBe(false)
    expect(files.get('public/año.txt')!.toString()).toBe('contenido')
    expect(files.get('main.js')!.length).toBeGreaterThan(1000)

    const dist = JSON.parse(files.get('package.json')!.toString())
    expect(dist.scripts).toEqual({ start: 'node .' })
    expect(dist.devDependencies).toBeUndefined()

    // No quedan carpetas de trabajo y `dist/` no se toca.
    expect(fs.readdirSync(dir).filter(name => name.startsWith('.fxl-package-'))).toEqual([])
    expect(fs.readdirSync(path.join(dir, 'dist'))).toEqual(['viejo.js'])
  }, 60000)

  it('si la compilación falla no deja zip ni carpetas de trabajo', () => {
    const dir = createFixture({ 'package.json': manifest({ resources: [] }), 'controllers/http/index.ts': 'export class {' })
    const result = run(dir, 'package')
    expect(result.status, result.stdout + result.stderr).not.toBe(0)
    expect(fs.readdirSync(dir).filter(name => name.endsWith('.zip') || name.startsWith('.fxl-package-'))).toEqual([])
  }, 60000)
})
