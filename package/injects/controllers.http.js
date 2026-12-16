import { runValidation } from './validation.js'
import { getMeta, methodMiddlewares } from './meta.js'

function After(mws = []) {
  return (target, propertyKey, descriptor) => {
    getMeta(target, propertyKey).after.unshift(...mws)
    return descriptor
  }
}

function Before(mws = []) {
  return (target, propertyKey, descriptor) => {
    getMeta(target, propertyKey).before.unshift(...mws)
    return descriptor
  }
}

function validationMiddleware(validator) {
  return async (req, res, next) => {
    try {
      const result = await runValidation(validator, req.body)
      if (!result.ok) {
        return res.status(400).json({
          error: { code: 'FXL_VALIDATION', message: 'Validación fallida', details: result.details }
        })
      }
      req.body = result.data
      next()
    } catch (err) {
      next(err)
    }
  }
}

const registerRoute = ({
  path,
  method,
  target,
  propertyKey,
  descriptor
}) => {
  if (!target.hasOwnProperty('$routes')) {
    target.$routes = {}
  }
  path = path || `/${propertyKey}`
  if (!target.$routes.hasOwnProperty(path)) {
    target.$routes[path] = {}
  }
  target.$routes[path][method] = {
    propertyKey,
    callback: descriptor?.value,
    middlewares: methodMiddlewares(target, propertyKey)
  }
}

function Get(path) {
  return (target, propertyKey, descriptor) => {
    registerRoute({
      path,
      method: 'get',
      target,
      propertyKey,
      descriptor
    })
    return descriptor
  }
}

function Post(path) {
  return (target, propertyKey, descriptor) => {
    registerRoute({
      path,
      method: 'post',
      target,
      propertyKey,
      descriptor
    })
    return descriptor
  }
}

function Put(path) {
  return (target, propertyKey, descriptor) => {
    registerRoute({
      path,
      method: 'put',
      target,
      propertyKey,
      descriptor
    })
    return descriptor
  }
}

function Delete(path) {
  return (target, propertyKey, descriptor) => {
    registerRoute({
      path,
      method: 'delete',
      target,
      propertyKey,
      descriptor
    })
    return descriptor
  }
}

function All(path) {
  return (target, propertyKey, descriptor) => {
    registerRoute({
      path,
      method: 'all',
      target,
      propertyKey,
      descriptor
    })
    return descriptor
  }
}

function Validate(validator) {
  return (target, propertyKey, descriptor) => {
    getMeta(target, propertyKey).validate.push(validationMiddleware(validator))
    return descriptor
  }
}

function Endpoint(options = {}) {
  return (target, propertyKey, descriptor) => {
    const {
      method = 'get',
      path,
      before = [],
      after = [],
      validate
    } = options
    const verb = String(method).toLowerCase()
    if (!['get', 'post', 'put', 'delete', 'all'].includes(verb)) {
      throw new Error(`@Endpoint: método "${method}" inválido en "${target.constructor.name}.${propertyKey}". Usa get, post, put, delete o all.`)
    }
    const meta = getMeta(target, propertyKey)
    meta.before.unshift(...before)
    meta.after.unshift(...after)
    if (validate) meta.validate.push(validationMiddleware(validate))
    registerRoute({ path, method: verb, target, propertyKey, descriptor })
    return descriptor
  }
}

function View(path, args = {}) {
  return (target, propertyKey) => {
    Get(path)(target, propertyKey, {
      value: function ({ body, params, query, session }, res) {
        const view = this[propertyKey]
        res.render(view, { body, params, query, session, ...args })
      }
    })
  }
}

export {
  After,
  Before,
  Get,
  Post,
  Put,
  Delete,
  All,
  View,
  Validate,
  Endpoint
}
