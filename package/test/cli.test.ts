import { describe, it, expect } from 'vitest'
import { parseArgv, validateArgs } from '../injects/cli.js'

describe('parseArgv sin schema', () => {
  it('--flag es boolean y los posicionales van a arguments', () => {
    expect(parseArgv(['--all', 'arg1', 'arg2'])).toEqual({ all: true, arguments: ['arg1', 'arg2'] })
  })
  it('--key=value asigna valor', () => {
    expect(parseArgv(['--type=admins'])).toEqual({ type: 'admins', arguments: [] })
  })
  it('valor con = interno se respeta', () => {
    expect(parseArgv(['--token=a=b'])).toEqual({ token: 'a=b', arguments: [] })
  })
})

describe('parseArgv con schema', () => {
  const schema = {
    all: { type: 'boolean' },
    type: { type: 'string', enum: ['admins', 'users'] }
  }
  it('el ejemplo canónico', () => {
    expect(parseArgv(['--all', 'arg1', 'arg2', '--type', 'admins'], schema))
      .toEqual({ all: true, arguments: ['arg1', 'arg2'], type: 'admins' })
  })
  it('boolean con default false cuando no se pasa', () => {
    const r = parseArgv(['--type', 'users'], schema)
    expect(r.all).toBe(false)
    expect(r.type).toBe('users')
  })
  it('alias corto', () => {
    expect(parseArgv(['-a'], { all: { type: 'boolean', alias: 'a' } }).all).toBe(true)
  })
  it('array acumula valores', () => {
    expect(parseArgv(['--tag', 'x', '--tag', 'y'], { tag: { type: 'string', array: true } }).tag)
      .toEqual(['x', 'y'])
  })
})

describe('validateArgs', () => {
  it('enum válido pasa', () => {
    const out = validateArgs({ type: 'admins', arguments: [] }, { type: { type: 'string', enum: ['admins', 'users'] } })
    expect(out.type).toBe('admins')
  })
  it('enum inválido lanza FluxError FXL_VALIDATION', () => {
    const schema = { type: { type: 'string', enum: ['admins'] } }
    try {
      validateArgs({ type: 'root', arguments: [] }, schema)
      throw new Error('no lanzó')
    } catch (e: any) {
      expect(e.isFluxError).toBe(true)
      expect(e.code).toBe('FXL_VALIDATION')
      expect(e.status).toBe(400)
    }
  })
  it('required faltante lanza', () => {
    expect(() => validateArgs({ arguments: [] }, { name: { type: 'string', required: true } })).toThrow()
  })
  it('coerción a number', () => {
    expect(validateArgs({ n: '42', arguments: [] }, { n: { type: 'number' } }).n).toBe(42)
  })
  it('number inválido lanza', () => {
    expect(() => validateArgs({ n: 'abc', arguments: [] }, { n: { type: 'number' } })).toThrow()
  })
  it('pattern', () => {
    const schema = { code: { type: 'string', pattern: '^[A-Z]+$' } }
    expect(validateArgs({ code: 'ABC', arguments: [] }, schema).code).toBe('ABC')
    expect(() => validateArgs({ code: 'abc', arguments: [] }, schema)).toThrow()
  })
  it('sin schema devuelve el objeto tal cual', () => {
    const obj = { arguments: ['a'] }
    expect(validateArgs(obj, undefined as any)).toBe(obj)
  })
})
