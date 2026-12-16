import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { createFixture } from './helpers'

const repoModules = path.resolve(__dirname, '..', '..', 'node_modules')

/** `PWD` la hereda del proceso padre: con `npm run --workspace` desde la raíz apunta a otra carpeta. */
describe('con PWD apuntando a otra carpeta', () => {
  it('compila y corre la app de la carpeta actual', () => {
    const dir = createFixture({
      'package.json': JSON.stringify({
        name: 'fixture', version: '1.0.0', dependencies: { express: '*' }, fxl: { mods: ['cli'], boot: 'auto', omitAuto: false }
      }),
      '.env': 'FXL_TEST_WHERE=aqui\n',
      'controllers/cli/index.ts': `export class G { @Command('donde') donde() { console.log('estoy', env('FXL_TEST_WHERE', 'fuera')) } }`,
      'config/index.ts': `export const x = env('HOME', '')`
    }, ['cli'])
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_PATH: repoModules, PWD: path.dirname(dir) }
    // En Windows la variable puede venir con otras mayúsculas.
    for (const key of Object.keys(env)) {
      if (/^npm_package_json$/i.test(key)) delete env[key]
    }
    const node = (...args: string[]) => spawnSync(process.execPath, args, { cwd: dir, env, encoding: 'utf-8', timeout: 30000 })
    const built = node(path.resolve(__dirname, '..', 'lib', 'index.js'), 'build')
    expect(built.status, built.stdout + built.stderr).toBe(0)
    const run = node('dist/cli.js', 'G', 'donde')
    expect(run.stdout, run.stderr).toContain('estoy aqui')
  }, 60000)
})
