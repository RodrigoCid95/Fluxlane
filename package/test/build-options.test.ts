import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createFixture } from './helpers'

const fxl = path.resolve(__dirname, '..', 'lib', 'index.js')

/** `fxl` sin terminal: la entrada es una tubería vacía. */
function run(dir: string, ...args: string[]) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (/^(pwd|npm_package_json)$/i.test(key)) delete env[key]
  }
  const result = spawnSync(process.execPath, [fxl, ...args], { cwd: dir, env, encoding: 'utf-8', input: '', timeout: 30000 })
  return { status: result.status, output: result.stdout + result.stderr }
}

const manifest = (fxlConfig?: object) => JSON.stringify({
  name: 'fixture', version: '1.0.0', dependencies: { express: '*' }, fxl: fxlConfig
})

const controller = (body: string) => ({ 'controllers/http/index.ts': `export class C { @Get('/a') a() { ${body} } }` })

const typed = {
  'tsconfig.json': '{"compilerOptions":{"experimentalDecorators":true,"strict":true,"skipLibCheck":true,"target":"ES2022","module":"ESNext","moduleResolution":"Bundler","declaration":true,"emitDeclarationOnly":true},"include":["controllers/**/*.ts","declarations.d.ts"]}',
  'declarations.d.ts': `declare function Get(path?: string): any`
}

describe('fxl sin terminal', () => {
  it.each([undefined, { mods: ['http'] }])('sin configuración completa falla diciendo qué falta (%j)', config => {
    const result = run(createFixture({ 'package.json': manifest(config), ...controller('') }), 'build')
    expect(result.status, result.output).toBe(1)
    expect(result.output).toContain('package.json')
    expect(result.output).toContain('boot')
  }, 60000)

  it('omitAuto es opcional', () => {
    const dir = createFixture({ 'package.json': manifest({ mods: ['http'], boot: 'auto' }), ...controller('') })
    const result = run(dir, 'build')
    expect(result.status, result.output).toBe(0)
    expect(fs.existsSync(path.join(dir, 'dist', 'main.js'))).toBe(true)
  }, 60000)
})

describe('revisión de tipos', () => {
  const config = { mods: ['http'], boot: 'auto' }
  const project = (body: string, fxlConfig: object = config) =>
    createFixture({ 'package.json': manifest(fxlConfig), ...typed, ...controller(body) })
  const wrong = `const n: number = 'texto'; return n`

  it('sin pedirla, un error de tipos no detiene la compilación', () => {
    expect(run(project(wrong), 'build').status).toBe(0)
  }, 60000)

  it.each([
    ['con --typecheck', config, ['--typecheck']],
    ['con fxl.typecheck', { ...config, typecheck: true }, []]
  ])('%s, un error de tipos detiene la compilación', (_name, fxlConfig, args) => {
    const dir = project(wrong, fxlConfig)
    const result = run(dir, 'build', ...args)
    expect(result.status, result.output).toBe(1)
    expect(result.output).toContain('TS2322')
    expect(fs.existsSync(path.join(dir, 'dist'))).toBe(false)
  }, 60000)

  it('código correcto compila', () => {
    const result = run(project('return 1', { ...config, typecheck: true }), 'build')
    expect(result.status, result.output).toBe(0)
  }, 60000)
})
