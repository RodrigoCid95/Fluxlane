import { runValidation } from './validation.js'
import { FluxError } from './errors.js'

function getRouteIndex(target, pk) {
  const index = target.$routes.findIndex(({ propertyKey }) => propertyKey === pk)
  if (index > -1) {
    if (!Object.prototype.hasOwnProperty.call(target.$routes[index], 'middlewares')) {
      target.$routes[index].middlewares = { before: [], after: [] }
    }
  }
  return index
}

function Before(mws = []) {
  return (target, propertyKey, descriptor) => {
    const index = getRouteIndex(target, propertyKey)
    if (index > -1) {
      for (const mw of mws) {
        target.$routes[index].middlewares.before.push(mw)
      }
    }
    return descriptor
  }
}

function After(mws = []) {
  return (target, propertyKey, descriptor) => {
    const index = getRouteIndex(target, propertyKey)
    if (index > -1) {
      for (const mw of mws) {
        target.$routes[index].middlewares.after.push(mw)
      }
    }
    return descriptor
  }
}

function Validate(validator) {
  return (target, propertyKey, descriptor) => {
    const index = getRouteIndex(target, propertyKey)
    if (index > -1) {
      target.$routes[index].middlewares.before.push(async (args) => {
        const result = await runValidation(validator, args.data)
        if (!result.ok) {
          throw new FluxError('Validación fallida', { status: 400, code: 'FXL_VALIDATION', details: result.details })
        }
      })
    }
    return descriptor
  }
}

function Event(options = {}) {
  return (target, propertyKey, descriptor) => {
    const { name, before = [], after = [], validate } = options
    if (!name) {
      console.error(`@Event: falta "name" en "${propertyKey}" de "${target.constructor.name}".`)
      return descriptor
    }
    if (!Object.prototype.hasOwnProperty.call(target, '$routes')) {
      target.$routes = []
    }
    const index = target.$routes.push({ nameEvent: name, propertyKey }) - 1
    target.$routes[index].middlewares = { before: [], after: [] }
    for (const mw of before) target.$routes[index].middlewares.before.push(mw)
    if (validate) {
      target.$routes[index].middlewares.before.push(async (args) => {
        const result = await runValidation(validate, args.data)
        if (!result.ok) {
          throw new FluxError('Validación fallida', { status: 400, code: 'FXL_VALIDATION', details: result.details })
        }
      })
    }
    for (const mw of after) target.$routes[index].middlewares.after.push(mw)
    return descriptor
  }
}

export { Before, After, Validate, Event }