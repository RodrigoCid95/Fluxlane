import { describe, it, expect } from 'vitest'
import { FluxError, serializeError } from '../injects/errors.js'

describe('FluxError', () => {
  it('lleva code/status/details y la marca isFluxError', () => {
    const e = new FluxError('boom', { code: 'X', status: 400, details: { a: 1 } })
    expect(e).toBeInstanceOf(Error)
    expect(e.isFluxError).toBe(true)
    expect(e.message).toBe('boom')
    expect(e.code).toBe('X')
    expect(e.status).toBe(400)
    expect(e.details).toEqual({ a: 1 })
  })
  it('status por defecto 500', () => {
    expect(new FluxError('x').status).toBe(500)
  })
})

describe('serializeError', () => {
  it('serializa un FluxError con todos sus campos', () => {
    const e = new FluxError('boom', { code: 'X', status: 400, details: [1] })
    expect(serializeError(e)).toMatchObject({ message: 'boom', code: 'X', status: 400, details: [1] })
  })
  it('serializa un Error normal', () => {
    const r = serializeError(new Error('nope'))
    expect(r.message).toBe('nope')
    expect(r.stack).toBeDefined()
  })
  it('serializa un string', () => {
    expect(serializeError('texto')).toEqual({ message: 'texto' })
  })
  it('serializa algo desconocido', () => {
    expect(serializeError(undefined)).toEqual({ message: 'Error desconocido' })
  })
})
