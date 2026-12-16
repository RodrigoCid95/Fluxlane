import { describe, it, expect, beforeAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { build, createFixture } from './helpers'

describe('comandos CLI compilados', () => {
  let dir: string

  beforeAll(() => {
    dir = createFixture({
      'package.json': JSON.stringify({
        name: 'fixture', version: '1.0.0', dependencies: {},
        fxl: { mods: ['cli'], boot: 'auto', omitAuto: false }
      }),
      'libraries/index.ts': `export async function db() { await new Promise(r => setTimeout(r, 300)); return 'lista' }`,
      'controllers/cli/index.ts': `
        @CommandGroup('db') export class C {
          @Library('db') private db: any
          @Command('status') status() { console.log('base ' + this.db) }
        }
      `
    }, ['cli'])
    build(dir)
  }, 60000)

  const run = (...args: string[]) => spawnSync(process.execPath, [path.join(dir, 'dist', 'cli.js'), ...args], { cwd: dir, encoding: 'utf-8' })

  it('el comando espera a las bibliotecas', () => {
    const result = run('db', 'status')
    expect(result.stdout, result.stderr).toContain('base lista')
    expect(result.status).toBe(0)
  })

  it('un comando inexistente se nombra bien', () => {
    const result = run('db', 'nada')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('El comando "db nada" no existe.')
  })
})
