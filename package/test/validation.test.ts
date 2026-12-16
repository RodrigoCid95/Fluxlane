import { describe, it, expect } from 'vitest'
import { runValidation } from '../injects/validation.js'

describe('runValidation', () => {
  it('Zod ok', async () => {
    const zod = { safeParse: (d: any) => ({ success: true, data: d }) }
    expect(await runValidation(zod, { a: 1 })).toEqual({ ok: true, data: { a: 1 } })
  })
  it('Zod fail devuelve issues', async () => {
    const zod = { safeParse: () => ({ success: false, error: { issues: ['bad'] } }) }
    const r = await runValidation(zod, {})
    expect(r.ok).toBe(false)
    expect(r.details).toEqual(['bad'])
  })
  it('Joi (validate → {error})', async () => {
    const joi = { validate: () => ({ error: { details: ['x'] } }) }
    expect((await runValidation(joi, {})).details).toEqual(['x'])
  })
  it('Joi ok (validate → {value})', async () => {
    const joi = { validate: (d: any) => ({ value: d }) }
    expect(await runValidation(joi, { a: 2 })).toEqual({ ok: true, data: { a: 2 } })
  })
  it('Yup (validate lanza)', async () => {
    const yup = { validate: async () => { const e: any = new Error('bad'); e.errors = ['e1']; throw e } }
    expect((await runValidation(yup, {})).details).toEqual(['e1'])
  })
  it('función true → ok', async () => {
    expect(await runValidation(() => true, 5)).toEqual({ ok: true, data: 5 })
  })
  it('función false → fail', async () => {
    expect((await runValidation(() => false, 5)).ok).toBe(false)
  })
  it('función que devuelve errores → fail con esos detalles', async () => {
    expect(await runValidation(() => 'mal', 5)).toEqual({ ok: false, details: 'mal' })
  })
  it('validador desconocido → pasa', async () => {
    expect(await runValidation(null, 5)).toEqual({ ok: true, data: 5 })
  })
})
