import { runValidation } from './validation.js'
import { FluxError } from './errors.js'
import { getMeta, methodMiddlewares } from './meta.js'

function Before(mws = []) {
  return (target, propertyKey, descriptor) => {
    getMeta(target, propertyKey).before.unshift(...mws)
    return descriptor
  }
}

function After(mws = []) {
  return (target, propertyKey, descriptor) => {
    getMeta(target, propertyKey).after.unshift(...mws)
    return descriptor
  }
}

function validationMiddleware(validator) {
  return async (args) => {
    const result = await runValidation(validator, args.data)
    if (!result.ok) {
      throw new FluxError('Validación fallida', { status: 400, code: 'FXL_VALIDATION', details: result.details })
    }
    args.data = result.data
  }
}

function Validate(validator) {
  return (target, propertyKey, descriptor) => {
    getMeta(target, propertyKey).validate.push(validationMiddleware(validator))
    return descriptor
  }
}

// No se llama `Event`: taparía el `Event` de JavaScript en los controladores y sus tipos chocarían.
function Listener(options = {}) {
  return (target, propertyKey, descriptor) => {
    const { name, before = [], after = [], validate } = options
    if (!name) {
      throw new Error(`@Listener: falta "name" en "${target.constructor.name}.${propertyKey}".`)
    }
    const meta = getMeta(target, propertyKey)
    meta.before.unshift(...before)
    meta.after.unshift(...after)
    if (validate) meta.validate.push(validationMiddleware(validate))
    if (!Object.prototype.hasOwnProperty.call(target, '$routes')) {
      target.$routes = []
    }
    target.$routes.push({ nameEvent: name, propertyKey, middlewares: methodMiddlewares(target, propertyKey) })
    return descriptor
  }
}

export { Before, After, Validate, Listener }