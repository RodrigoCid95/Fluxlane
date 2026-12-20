import { assertRoutes } from '../injects/meta.js'
import { createMiddlewareResolver, isMiddlewareClass } from '../injects/class-middlewares.js'
import type { Server } from 'socket.io'
import * as socketsControllers from 'sockets'
import getConfig from './configs'
import getAdapter from './adapters'
import getHelper from './helpers'
import getService from './services'

declare const getConfigs: any
declare const getAdapters: any
declare const getHelpers: any
declare const getServices: any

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

const resolveMiddlewares = createMiddlewareResolver({ getConfig, getAdapter, getHelper, getService })

const loadNamespaces = (io: Server) => {
  const indices: string[] = Object.keys(socketsControllers)
  const namespaces: any = []
  for (const controllerName of indices) {
    const Controller = socketsControllers[controllerName]
    // Una clase middleware exportada junto a los controladores no es un controlador.
    if (isMiddlewareClass(Controller) && !Controller.prototype.$routes) continue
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
      const adapters = getAdapters(Controller)
      const eAdapters = Object.entries<string>(adapters)
      const helpers = getHelpers(Controller)
      const eHelpers = Object.entries<string>(helpers)
      const services = getServices(Controller)
      const eServices = Object.entries<string>(services)
      const controller = new Controller(namespace.value, io)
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
      for (const { nameEvent, propertyKey, middlewares = { before: [], after: [] } } of routes) {
        const callback = controller[propertyKey].bind(controller)
        const bMiddlewares = [...beforeMiddlewares, ...middlewares.before]
        const aMiddlewares = [...afterMiddlewares, ...middlewares.after]
        const before = resolveMiddlewares(bMiddlewares, controller, Controller)
        const after = resolveMiddlewares(aMiddlewares, controller, Controller)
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
