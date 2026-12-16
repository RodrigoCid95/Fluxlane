import { assertRoutes } from '../injects/meta.js'
import type { Server } from 'socket.io'
import * as socketsControllers from 'sockets'
import getConfig from './configs'
import getLib from './libs'
import getService from './services'

declare const getConfigs: any
declare const clearConfigs: any
declare const getLibraries: any
declare const clearLibraries: any
declare const getServices: any
declare const clearServices: any

class Pipeline {
  #stack: any[] = []

  use = (...middlewares: any[]) => this.#stack = this.#stack.concat(middlewares)

  async run(args: any) {
    const stack = [...this.#stack]
    let result = undefined
    while (stack.length !== 0) {
      const layer = stack.shift()
      result = await layer(args)
      if (result !== undefined) {
        break
      }
    }
    return result
  }
}

function injectGetter(target: any, propertyKey: string, getValue: () => any) {
  Object.defineProperty(target, propertyKey, {
    get: getValue,
    configurable: true
  })
}

const loadNamespaces = (io: Server) => {
  const indices: string[] = Object.keys(socketsControllers)
  const namespaces: any = []
  for (const controllerName of indices) {
    const Controller = socketsControllers[controllerName]
    if (Controller.prototype) {
      assertRoutes(Controller)
      const namespace: any = {
        value: io,
        onConnectCallbacks: undefined,
        routes: [],
        onDisconnectCallbacks: undefined
      }
      if (Controller.$namespace) {
        namespace.value = io.of(`/${Controller.$namespace.join('/')}`)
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
      let routes = []
      if (Controller.prototype.$routes) {
        routes = Controller.prototype.$routes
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
      const controller = new Controller(namespace.value, io)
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
      for (const { nameEvent, propertyKey, middlewares = { before: [], after: [] } } of routes) {
        const callback = controller[propertyKey].bind(controller)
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
        const pipeline = new Pipeline()
        pipeline.use(...before)
        pipeline.use(callback)
        pipeline.use(...after)
        if (nameEvent === 'connect') {
          namespace.onConnectCallbacks = pipeline
        } else if (nameEvent === 'disconnect') {
          namespace.onDisconnectCallbacks = pipeline
        } else {
          namespace.routes.push({ nameEvent, pipeline })
        }
      }
      namespaces.push(namespace)
    }
  }
  return namespaces
}
export default loadNamespaces
