import { describe, it, expect } from 'vitest'
import { build, createFixture, start, type Files } from './helpers'

async function run(files: Files, mods = ['http']) {
  const dir = createFixture(files, mods)
  build(dir)
  return start(dir)
}

const helpers = `
  export const double = (n: number) => n * 2
  export const settings = { hits: 0 }
  export class Counter {
    private count = 0
    next() { return ++this.count }
  }
`

describe('helpers', () => {
  it('se comparten por referencia entre controlador, servicio y adaptador', async () => {
    const app = await run({
      'helpers/index.ts': helpers,
      'adapters/index.ts': `export function probe() { return { settings: getHelper('settings'), double: getHelper('double') } }`,
      'services/index.ts': `
        export class S {
          @Helper('settings') settings: any
          @Helper('Counter') counter: any
          @Adapter('probe') probe: any
          same() { return this.settings === this.probe.settings && this.probe.double(2) === 4 }
          next() { return this.counter.next() }
        }
      `,
      'controllers/http/index.ts': `
        export class C {
          @Helper('settings') settings: any
          @Helper('double') double: any
          @Helper('Counter') counter: any
          @Service('S') s: any
          @Get('/info') info(req: any, res: any) {
            res.json({
              double: this.double(21),
              isFunctionShared: typeof this.double === 'function',
              sameWithService: this.settings === this.s.settings,
              sameAdapter: this.s.same(),
              counter: [this.counter.next(), this.s.next(), this.counter.next()]
            })
          }
        }
      `
    })
    try {
      expect(app.listening, app.output()).toBe(true)
      expect(await (await fetch(`${app.url}/info`)).json()).toEqual({
        double: 42, isFunctionShared: true, sameWithService: true, sameAdapter: true,
        // Una sola instancia de la clase: el contador sigue entre el controlador y el servicio.
        counter: [1, 2, 3]
      })
    } finally { app.stop() }
  }, 60000)

  it('un helper clase puede leer la configuración con getConfig', async () => {
    const app = await run({
      'config/index.ts': `export const app = { name: 'demo' }`,
      'helpers/index.ts': `export class Greeter { hello() { return 'hola ' + getConfig('app').name } }`,
      'controllers/http/index.ts': `
        export class C {
          @Helper('Greeter') g: any
          @Get('/hi') hi(req: any, res: any) { res.json({ text: this.g.hello() }) }
        }
      `
    })
    try {
      expect(await (await fetch(`${app.url}/hi`)).json()).toEqual({ text: 'hola demo' })
    } finally { app.stop() }
  }, 60000)

  it.each([
    ['Adapter', `@Adapter('x') private x: any`],
    ['Service', `@Service('x') private x: any`],
    ['Helper', `@Helper('x') private x: any`],
    ['Config', `@Config('x') private x: any`]
  ])('un helper no puede usar @%s', async (name, decorator) => {
    const app = await run({
      'helpers/index.ts': `export class H { ${decorator} }`,
      'controllers/http/index.ts': 'export class C {}'
    })
    app.stop()
    expect(app.listening, app.output()).toBe(false)
    expect(app.output()).toContain(`Los helpers no pueden usar @${name}`)
  }, 60000)
})
