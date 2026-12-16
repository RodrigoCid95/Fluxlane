import { assertRoutes } from '../injects/meta.js'
import { createMiddlewareResolver, isMiddlewareClass } from '../injects/class-middlewares.js'
import express from 'express'
import * as httpControllers from 'http'
import getConfig from './configs'
import getLib from './libs'
import getService from './services'

declare const getConfigs: any
declare const getLibraries: any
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

const resolveMiddlewares = createMiddlewareResolver({ getConfig, getLib, getService })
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
    const libraries = getLibraries(Controller)
    const eLibraries = Object.entries<string>(libraries)
    const services = getServices(Controller)
    const eServices = Object.entries<string>(services)
    const controller = new Controller()
    if (eConfigs.length > 0) {
      for (const [propertyKey, name] of eConfigs) {
        injectGetter(controller, propertyKey, () => getConfig(name))
      }
    }
    if (eLibraries.length > 0) {
      for (const [propertyKey, name] of eLibraries) {
        injectGetter(controller, propertyKey, () => getLib(name))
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
