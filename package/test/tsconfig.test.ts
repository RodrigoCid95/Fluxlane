import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { build, createFixture } from './helpers'

const controller = { 'controllers/http/index.ts': `export class C { @Get('/a') a() {} }` }

function buildError(dir: string) {
  try { build(dir) } catch (error: any) { return `${error.stdout}${error.stderr}` }
  return ''
}

describe('experimentalDecorators', () => {
  it.each([
    ['sin la opción', '{"compilerOptions":{}}'],
    ['sin tsconfig.json', null]
  ])('%s, la compilación falla diciendo qué falta', (_name, content) => {
    const dir = createFixture(controller)
    const file = path.join(dir, 'tsconfig.json')
    content === null ? fs.rmSync(file) : fs.writeFileSync(file, content)
    expect(buildError(dir)).toContain('"experimentalDecorators": true')
  }, 60000)

  it('acepta un tsconfig con comentarios que la hereda de otro', () => {
    const dir = createFixture({
      ...controller,
      'tsconfig.base.json': '{"compilerOptions":{"experimentalDecorators":true}}',
      'tsconfig.json': '{\n  // base\n  "extends": "./tsconfig.base.json",\n}'
    })
    expect(buildError(dir)).toBe('')
  }, 60000)
})
