import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build, createFixture, start } from './helpers'

const controller = `
  export class S {
    @On('connect') connect({ socket }: any) {
      const { token } = socket.handshake.query
      if (token === 'throw') throw new Error('rechazado')
      if (token !== 'ok') return false
    }
    @On('ping') ping() { return 'pong' }
  }
`

/** Cliente mínimo del protocolo de Socket.IO sobre el WebSocket de Node. */
function connect(url: string, token: string) {
  const ws = new WebSocket(`${url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket&token=${token}`)
  const messages: string[] = []
  let failed = false
  ws.addEventListener('message', ({ data }) => {
    messages.push(String(data))
    if (String(data).startsWith('0')) ws.send('40')
  })
  ws.addEventListener('error', () => { failed = true })
  const waitFor = async (prefix: string, ms = 1500) => {
    for (let waited = 0; waited < ms; waited += 20) {
      const found = messages.find(m => m.startsWith(prefix))
      if (found) return found
      if (failed) break
      await new Promise(r => setTimeout(r, 20))
    }
    return undefined
  }
  return { ws, waitFor }
}

const fixture = (boot: 'auto' | 'manual', mods: string[], extra: Record<string, string> = {}) => createFixture({
  'package.json': JSON.stringify({
    name: 'fixture', version: '1.0.0', dependencies: { express: '*', 'socket.io': '*' },
    fxl: { mods, boot, omitAuto: false }
  }),
  'controllers/sockets/index.ts': controller,
  ...extra
}, mods)

describe('Sockets', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = fixture('auto', ['http', 'sockets'], { 'controllers/http/index.ts': 'export class C {}' })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('un cliente aceptado recibe respuesta', async () => {
    const client = connect(app.url, 'ok')
    expect(await client.waitFor('40')).toBeDefined()
    client.ws.send('420["ping"]')
    expect(await client.waitFor('430')).toBe('430[{"data":"pong"}]')
    client.ws.close()
  })

  it.each(['no', 'throw'])('connect que rechaza (%s) desconecta', async token => {
    const client = connect(app.url, token)
    expect(await client.waitFor('41')).toBe('41')
    client.ws.close()
  })
})

describe('Sockets sin HTTP, con arranque manual', () => {
  let app: Awaited<ReturnType<typeof start>>

  beforeAll(async () => {
    const dir = fixture('manual', ['sockets'], {
      'main.ts': `initSocketsServer(); console.log('Servidor corriendo')`,
      'libraries/index.ts': `export async function db() { await new Promise(r => setTimeout(r, 500)); return {} }`
    })
    build(dir)
    app = await start(dir)
  }, 60000)

  afterAll(() => app?.stop())

  it('escucha cuando las bibliotecas están listas', async () => {
    let reply: string | undefined
    for (let i = 0; i < 20 && !reply; i++) {
      const client = connect(app.url, 'ok')
      reply = await client.waitFor('40', 300)
      if (!reply) await new Promise(r => setTimeout(r, 150))
      client.ws.close()
    }
    expect(reply, app.output()).toBeDefined()
  }, 30000)
})
