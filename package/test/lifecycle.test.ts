import { describe, it, expect, beforeEach } from 'vitest'
import { onBoot, onReady, onShutdown, emitBoot, emitReady } from '../injects/lifecycle.js'

beforeEach(() => {
  delete (globalThis as any).__fxlLifecycle
  process.setMaxListeners(0) // evita el warning por los process.once que registra cada test
})

describe('lifecycle', () => {
  it('onReady corre en orden al emitir ready', async () => {
    const order: string[] = []
    onReady(() => order.push('a'))
    onReady(async () => { order.push('b') })
    await emitReady()
    expect(order).toEqual(['a', 'b'])
  })
  it('onBoot recibe el argumento', async () => {
    let got: any
    onBoot((x) => { got = x })
    await emitBoot(42)
    expect(got).toBe(42)
  })
  it('un hook que falla no rompe a los demás', async () => {
    const order: string[] = []
    onReady(() => { throw new Error('x') })
    onReady(() => order.push('sigue'))
    await emitReady()
    expect(order).toEqual(['sigue'])
  })
  it('onShutdown corre en orden inverso (LIFO)', async () => {
    const order: number[] = []
    onShutdown(() => order.push(1))
    onShutdown(() => order.push(2))
    // run() interno NO llama process.exit (eso solo lo hace runShutdown)
    await (globalThis as any).__fxlLifecycle.run('shutdown')
    expect(order).toEqual([2, 1])
  })
})
