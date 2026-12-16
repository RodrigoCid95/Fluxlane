import { assertRoutes } from '../injects/meta.js'
import express from 'express'
import * as httpControllers from 'http'
import getConfig from './configs'
import getLib from './libs'
import getService from './services'

declare const getConfigs: any
declare const clearConfigs: any
declare const getLibraries: any
declare const clearLibraries: any
declare const getServices: any
declare const clearServices: any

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
    clearConfigs(Controller)
    const libraries = getLibraries(Controller)
    const eLibraries = Object.entries<string>(libraries)
    clearLibraries(Controller)
    const services = getServices(Controller)
    const eServices = Object.entries<string>(services)
    clearServices(Controller)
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
        const before: any[] = []
        const after: any[] = []
        for (const bm of bMiddlewares) {
          if (typeof bm === 'string') {
            if (!controller[bm]) {
              throw new Error(`El middleware ${bm} no está declarado dentro de ${Controller.name}`)
            }
            before.push(controller[bm].bind(controller))
          } else {
            before.push(bm.bind(controller))
          }
        }
        for (const am of aMiddlewares) {
          if (typeof am === 'string') {
            if (!controller[am]) {
              throw new Error(`El middleware ${am} no está declarado dentro de ${Controller.name}`)
            }
            after.push(controller[am].bind(controller))
          } else {
            after.push(am.bind(controller))
          }
        }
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
