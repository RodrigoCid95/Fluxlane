import { describe, it, expect } from 'vitest'
import { Namespace, Config, getConfigs } from '../injects/controllers.js'
import { Get, Endpoint } from '../injects/controllers.http.js'
import { On } from '../injects/controllers.sockets.js'
import { CommandGroup, Command } from '../injects/cli.js'

describe('decoradores HTTP', () => {
  it('@Get registra la ruta en $routes', () => {
    class C { index() {} }
    Get('/')(C.prototype, 'index', { value: (C.prototype as any).index })
    expect((C.prototype as any).$routes['/'].get.propertyKey).toBe('index')
  })
  it('@Endpoint registra ruta con before + validate en el before-chain', () => {
    class C { list() {} }
    Endpoint({ method: 'post', path: '/x', before: [() => {}], validate: {} })(
      C.prototype, 'list', { value: (C.prototype as any).list }
    )
    const entry = (C.prototype as any).$routes['/x'].post
    expect(entry.propertyKey).toBe('list')
    expect(entry.middlewares.before).toHaveLength(2) // before + validate
  })
})

describe('decoradores de metadata', () => {
  it('@Namespace guarda $namespace en el constructor', () => {
    class C {}
    Namespace('api', 'users')(C as any)
    expect((C as any).$namespace).toEqual(['api', 'users'])
  })
  it('@Config guarda metadata leíble con getConfigs', () => {
    class C {}
    Config('DB')(C.prototype, 'db')
    expect(getConfigs(C)).toEqual({ db: 'DB' })
  })
})

describe('decoradores Sockets/CLI', () => {
  it('@On registra el evento', () => {
    class C { msg() {} }
    On('message')(C.prototype, 'msg', { value: (C.prototype as any).msg })
    expect((C.prototype as any).$routes[0]).toMatchObject({ nameEvent: 'message', propertyKey: 'msg' })
  })
  it('@CommandGroup y @Command guardan grupo y comandos', () => {
    class Sessions { clear() {} }
    CommandGroup('sessions')(Sessions as any)
    Command('clear', undefined, 'limpia')(Sessions.prototype, 'clear', { value: (Sessions.prototype as any).clear })
    expect((Sessions as any).$commandGroup).toEqual({ name: 'sessions', description: undefined })
    expect((Sessions.prototype as any).$commands[0]).toMatchObject({ name: 'clear', propertyKey: 'clear', description: 'limpia' })
  })
})
