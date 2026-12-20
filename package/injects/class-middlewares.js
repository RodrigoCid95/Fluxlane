import { getConfigs, getAdapters, getHelpers, getServices } from './controllers.js'

// Una clase middleware es la que tiene `use`. Una función normal no tiene ese método en su prototipo.
function isMiddlewareClass(value) {
  return typeof value === 'function' && typeof value.prototype?.use === 'function'
}

function isClass(value) {
  return /^class\b/.test(Function.prototype.toString.call(value))
}

/**
 * Convierte la lista de `before` o `after` de una ruta en funciones: nombres de métodos del controlador, funciones o
 * clases middleware. De cada clase se crea una sola instancia, con sus `@Config`, `@Adapter`, `@Helper` y `@Service`.
 */
function createMiddlewareResolver({ getConfig, getAdapter, getHelper, getService }) {
  const instances = new Map()

  function instantiate(Middleware) {
    let instance = instances.get(Middleware)
    if (!instance) {
      instance = new Middleware()
      const sources = [[getConfigs, getConfig], [getAdapters, getAdapter], [getHelpers, getHelper], [getServices, getService]]
      for (const [getDeclared, get] of sources) {
        for (const [propertyKey, name] of Object.entries(getDeclared(Middleware))) {
          Object.defineProperty(instance, propertyKey, { get: () => get(name), configurable: true })
        }
      }
      instances.set(Middleware, instance)
    }
    return instance
  }

  return (middlewares, controller, Controller) => middlewares.map(middleware => {
    if (typeof middleware === 'string') {
      if (!controller[middleware]) {
        throw new Error(`El middleware ${middleware} no está declarado dentro de ${Controller.name}`)
      }
      return controller[middleware].bind(controller)
    }
    if (isMiddlewareClass(middleware)) {
      const instance = instantiate(middleware)
      // `bind` conserva el número de parámetros: Express reconoce así los middlewares de error.
      return instance.use.bind(instance)
    }
    if (isClass(middleware)) {
      throw new Error(`La clase middleware ${middleware.name} no tiene un método "use" (${Controller.name}).`)
    }
    return middleware.bind(controller)
  })
}

export { createMiddlewareResolver, isMiddlewareClass }
