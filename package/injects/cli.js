import { FluxError } from './errors.js'

// ---------- Decoradores ----------
function CommandGroup(name, description) {
  return function (constructor) {
    constructor.$commandGroup = { name, description }
    return constructor
  }
}

function Command(name, schema, description) {
  return function (target, propertyKey, descriptor) {
    if (!Object.prototype.hasOwnProperty.call(target, '$commands')) {
      target.$commands = []
    }
    target.$commands.push({ name, propertyKey, schema, description })
    return descriptor
  }
}

// ---------- Parte 1: parse ----------
function isFlag(tok) { return /^--?[A-Za-z]/.test(tok) }

function resolveField(schema, name) {
  if (!schema) return undefined
  if (schema[name]) return { key: name, spec: schema[name] }
  for (const key of Object.keys(schema)) {
    if (schema[key].alias === name) return { key, spec: schema[key] }
  }
  return undefined
}

function parseArgv(tokens, schema) {
  const result = { arguments: [] }
  if (schema) {
    for (const key of Object.keys(schema)) {
      const spec = schema[key]
      if (spec.type === 'boolean') result[key] = spec.default ?? false
      else if (spec.default !== undefined) result[key] = spec.default
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (isFlag(tok)) {
      let raw = tok.replace(/^--?/, '')
      let inline
      const eq = raw.indexOf('=')
      if (eq !== -1) { inline = raw.slice(eq + 1); raw = raw.slice(0, eq) }
      const field = resolveField(schema, raw)
      const key = field ? field.key : raw
      const spec = field?.spec
      const isBool = spec ? spec.type === 'boolean' : inline === undefined
      if (isBool) {
        result[key] = inline === undefined ? true : inline !== 'false'
      } else {
        let value = inline
        if (value === undefined) { value = tokens[i + 1]; i++ }
        if (spec?.array) {
          if (!Array.isArray(result[key])) result[key] = []
          result[key].push(value)
        } else {
          result[key] = value
        }
      }
    } else {
      result.arguments.push(tok)
    }
  }
  return result
}

// ---------- Parte 2: validate (opcional) ----------
function coerce(spec, value) {
  if (spec.type === 'number') { const n = Number(value); return Number.isNaN(n) ? value : n }
  if (spec.type === 'boolean') return value === true || value === 'true'
  return value
}

function validateArgs(object, schema) {
  if (!schema) return object
  const details = []
  const out = { arguments: object.arguments ?? [] }
  for (const key of Object.keys(schema)) {
    const spec = schema[key]
    let value = object[key]
    if (value === undefined) {
      if (spec.required) details.push({ field: key, message: 'es requerido' })
      else if (spec.default !== undefined) value = spec.default
      out[key] = value
      continue
    }
    const values = spec.array ? (Array.isArray(value) ? value : [value]) : [value]
    const acc = []
    for (const v of values) {
      const c = coerce(spec, v)
      if (spec.type === 'number' && typeof c !== 'number') { details.push({ field: key, message: 'debe ser un número' }); continue }
      if (spec.enum && !spec.enum.includes(c)) { details.push({ field: key, message: `debe ser uno de: ${spec.enum.join(', ')}` }); continue }
      if (spec.pattern) {
        const re = spec.pattern instanceof RegExp ? spec.pattern : new RegExp(spec.pattern)
        if (typeof c === 'string' && !re.test(c)) { details.push({ field: key, message: 'no cumple el patrón' }); continue }
      }
      acc.push(c)
    }
    out[key] = spec.array ? acc : acc[0]
  }
  if (details.length > 0) {
    throw new FluxError('Argumentos inválidos', { status: 400, code: 'FXL_VALIDATION', details })
  }
  return out
}

export { CommandGroup, Command, parseArgv, validateArgs }
