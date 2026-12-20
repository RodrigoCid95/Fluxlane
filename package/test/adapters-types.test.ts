import { describe, it, expect } from 'vitest'
import { build, createFixture } from './helpers'

const adapters = `
  export class Mailer { send(to: string) { return to } }
  export const counter = () => ({ count: 1 })
  export async function db() { return { query: (sql: string) => sql } }
  export class Later { then(resolve: (value: number) => void) { resolve(1) } }
  export const settings = { port: 1 }
`

// Cada `Equal` solo compila si los dos tipos son idénticos (un `any` no pasa).
const checks = (extra = '') => `
  /// <reference path="../../../index.d.ts" />
  type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
  const check = <T extends true>() => {}
  check<Equal<Adapters<'Mailer'>, import('adapters').Mailer>>()
  check<Equal<Adapters<'counter'>, { count: number }>>()
  check<Equal<Adapters<'db'>, { query: (sql: string) => string }>>()
  check<Equal<Adapters<'Later'>, number>>()
  check<Equal<Adapters<'settings'>, { port: number }>>()
  ${extra}
`

const fixture = (types: string) => createFixture({
  'package.json': JSON.stringify({
    name: 'fixture', version: '1.0.0', dependencies: { express: '*' },
    fxl: { mods: ['http'], boot: 'auto', omitAuto: false, typecheck: true }
  }),
  'tsconfig.json': JSON.stringify({
    compilerOptions: {
      experimentalDecorators: true, strict: true, noEmit: true, skipLibCheck: true,
      target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler',
      paths: { config: ['./config'], helpers: ['./helpers'], adapters: ['./adapters'], services: ['./services'] }
    },
    include: ['types.ts']
  }),
  'config/index.ts': 'export {}',
  'helpers/index.ts': 'export {}',
  'adapters/index.ts': adapters,
  'services/index.ts': 'export {}',
  'controllers/http/index.ts': 'export class C {}',
  'types.ts': types
})

function buildError(dir: string) {
  try { build(dir) } catch (error: any) { return `${error.stdout}${error.stderr}` }
  return ''
}

describe('Adapters<>', () => {
  it('da el tipo de lo que inyecta @Adapter', () => {
    expect(buildError(fixture(checks()))).toBe('')
  }, 60000)

  it('no acepta nombres que no existen', () => {
    expect(buildError(fixture(checks(`const x: Adapters<'nada'> = 1`)))).toContain('nada')
  }, 60000)
})
