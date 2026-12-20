import { assertRoutes } from '../injects/meta.js'
import { createMiddlewareResolver, isMiddlewareClass } from '../injects/class-middlewares.js'
import express from 'express'
import * as httpControllers from 'http'
import getConfig from './configs'
import getAdapter from './adapters'
import getHelper from './helpers'
import getService from './services'

declare const getConfigs: any
declare const getAdapters: any
declare const getHelpers: any
declare const getServices: any

interface Middlewares {
  before?: any[]
  after?: any[]
}

interface Route {
  methods: string[]
  path: string
  method: any
  middlewares?: Middlewares
}

interface Routes {
  [x: string]: Route
}

const resolveMiddlewares = createMiddlewareResolver({ getConfig, getAdapter, getHelper, getService })
const routers: any[] = []
const controllersName = Object.keys(httpControllers)
function injectGetter(target: any, propertyKey: string, getValue: () => any) {
  Object.defineProperty(target, propertyKey, {
    get: getValue,
    configurable: true
  })
}

for (const controllerName of controllersName) {
  const Controller = httpControllers[controllerName]
  // Una clase middleware exportada junto a los controladores no es un controlador.
  if (isMiddlewareClass(Controller) && !Controller.prototype.$routes) continue
  if (Controller.prototype) {
    assertRoutes(Controller)
    let namespace: string[] | undefined = undefined
    if (Controller.$namespace) {
      namespace = Controller.$namespace
      delete Controller.$namespace
    }
    let beforeMiddlewares: any[] = []
    if (Controller.$beforeMiddlewares) {
      beforeMiddlewares = Controller.$beforeMiddlewares
      delete Controller.$beforeMiddlewares
    }
    let afterMiddlewares: any[] = []
    if (Controller.$afterMiddlewares) {
      afterMiddlewares = Controller.$afterMiddlewares
      delete Controller.$afterMiddlewares
    }
    let $routes: Routes = {}
    if (Controller.prototype.$routes) {
      $routes = Controller.prototype.$routes
      delete Controller.prototype.$routes
    }
    const configs = getConfigs(Controller)
    const eConfigs = Object.entries<string>(configs)
    const adapters = getAdapters(Controller)
    const eAdapters = Object.entries<string>(adapters)
    const helpers = getHelpers(Controller)
    const eHelpers = Object.entries<string>(helpers)
    const services = getServices(Controller)
    const eServices = Object.entries<string>(services)
    const controller = new Controller()
    if (eConfigs.length > 0) {
      for (const [propertyKey, name] of eConfigs) {
        injectGetter(controller, propertyKey, () => getConfig(name))
      }
    }
    if (eAdapters.length > 0) {
      for (const [propertyKey, name] of eAdapters) {
        injectGetter(controller, propertyKey, () => getAdapter(name))
      }
    }
    if (eHelpers.length > 0) {
      for (const [propertyKey, name] of eHelpers) {
        injectGetter(controller, propertyKey, () => getHelper(name))
      }
    }
    if (eServices.length > 0) {
      for (const [propertyKey, name] of eServices) {
        injectGetter(controller, propertyKey, () => getService(name))
      }
    }
    const router = express.Router()
    for (const [path, route] of Object.entries($routes)) {
      for (let [method, { callback, middlewares }] of Object.entries(route)) {
        callback = callback.bind(controller)
        const bMiddlewares = [...beforeMiddlewares, ...middlewares.before]
        const aMiddlewares = [...afterMiddlewares, ...middlewares.after]
        const before = resolveMiddlewares(bMiddlewares, controller, Controller)
        const after = resolveMiddlewares(aMiddlewares, controller, Controller)
        const mids = [...before, callback, ...after]
        router[method](path, ...mids)
      }
    }
    const r: any[] = [router]
    if (namespace) {
      r.unshift(`/${namespace.join('/')}`)
    }
    routers.push(r)
  }
}

export default routers
