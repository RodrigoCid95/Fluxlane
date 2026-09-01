import { runValidation } from './validation.js'

const findRoute = (target, propertyKey) => {
  for (const [path, route] of Object.entries(target.$routes)) {
    for (const [method, value] of Object.entries(route)) {
      if (propertyKey === value.propertyKey) {
        return { path, method }
      }
    }
  }
}

function After(mws = []) {
  return (target, propertyKey, descriptor) => {
    const route = findRoute(target, propertyKey)
    if (route) {
      for (let mw of mws) {
        const { path, method } = route
        target.$routes[path][method].middlewares.after.push(mw)
      }
      if (descriptor) {
        return descriptor
      }
    } else {
      console.error(`No existe un path definido para el método "${propertyKey}" de la clase "${target.constructor.name}".\nIntenta definir primero sus middlewares y después el path con los decoradores @All, @Get, @Post, @Put o @Delete.`)
    }
  }
}

function Before(mws = []) {
  return (target, propertyKey, descriptor) => {
    const route = findRoute(target, propertyKey)
    if (route) {
      for (let mw of mws) {
        const { path, method } = route
        target.$routes[path][method].middlewares.before.push(mw)
      }
      if (descriptor) {
        return descriptor
      }
    } else {
      console.error(`No existe un path definido para el método "${propertyKey}" de la clase "${target.constructor.name}".\nIntenta definir primero sus middlewares y después el path con los decoradores @All, @Get, @Post, @Put o @Delete.`)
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
    middlewares: {
      after: [],
      before: []
    }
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
    const route = findRoute(target, propertyKey)
    if (route) {
      const { path, method } = route
      target.$routes[path][method].middlewares.before.push(async (req, res, next) => {
        try {
          const result = await runValidation(validator, req.body)
          if (!result.ok) {
            return res.status(400).json({
              error: { code: 'FXL_VALIDATION', message: 'Validación fallida', details: result.details }
            })
          }
          next()
        } catch (err) {
          next(err)
        }
      })
      if (descriptor) return descriptor
    } else {
      console.error(`No existe un path definido para el método "${propertyKey}" de la clase "${target.constructor.name}".\nDefine el path (@Get/@Post/...) antes de @Validate.`)
    }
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
      console.error(`@Endpoint: método "${method}" inválido en "${propertyKey}" de "${target.constructor.name}". Usa get, post, put, delete o all.`)
      return descriptor
    }
    registerRoute({ path, method: verb, target, propertyKey, descriptor })
    const route = findRoute(target, propertyKey)
    const entry = target.$routes[route.path][route.method]
    // before[] primero (compuerta)
    for (const mw of before) entry.middlewares.before.push(mw)
    // validate al final del before-chain (justo antes del handler)
    if (validate) {
      entry.middlewares.before.push(async (req, res, next) => {
        try {
          const result = await runValidation(validate, req.body)
          if (!result.ok) {
            return res.status(400).json({
              error: { code: 'FXL_VALIDATION', message: 'Validación fallida', details: result.details }
            })
          }
          next()
        } catch (err) {
          next(err)
        }
      })
    }
    for (const mw of after) entry.middlewares.after.push(mw)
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
