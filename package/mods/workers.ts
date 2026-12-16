import { assertRoutes } from '../injects/meta.js'
import EventEmitter from 'node:events'
import * as workersControllers from 'workers'
import getConfig from './configs'
import getLib, { ready } from './libs'
import getService from './services'

declare const SINGLE_PROCESS: boolean
declare const runShutdown: (signal?: string) => Promise<void>
declare const serializeError: (error: any) => WorkerError
declare const getConfigs: any
declare const clearConfigs: any
declare const getLibraries: any
declare const clearLibraries: any
declare const getServices: any
declare const clearServices: any

const workersEmitter = new EventEmitter()
const responseEmitter = new EventEmitter()

!SINGLE_PROCESS && responseEmitter.on('emit', (id: string, result: WorkerResult) => {
  if (process.send) {
    process.send({ id, result })
  }
})

function resolveOk(data: any): WorkerResult {
  return { ok: true, data }
}

function resolveError(error: any): WorkerResult {
  return { ok: false, error: serializeError(error) }
}

function reply(id: string, result: WorkerResult) {
  !SINGLE_PROCESS && responseEmitter.emit('emit', id, result)
  SINGLE_PROCESS && responseEmitter.emit(id, result)
}

class Pipeline {
  #stack: any[] = []

  use = (...middlewares: any[]) => this.#stack = this.#stack.concat(middlewares)

  async run(...args: any[]) {
    const stack = [...this.#stack]
    let result = undefined
    while (stack.length !== 0) {
      const layer = stack.shift()
      result = await layer(...args)
      if (result !== undefined) {
        break
      }
    }
    return result
  }
}

function resolveMiddlewares(middlewares: any[], controller: any, Controller: any) {
  const resolved: any[] = []
  for (const middleware of middlewares) {
    if (typeof middleware === 'string') {
      if (!controller[middleware]) {
        throw new Error(`El middleware ${middleware} no está declarado dentro de ${Controller.name}`)
      }
      resolved.push(controller[middleware].bind(controller))
    } else {
      resolved.push(middleware.bind(controller))
    }
  }
  return resolved
}

function injectGetter(target: any, propertyKey: string, getValue: () => any) {
  Object.defineProperty(target, propertyKey, {
    get: getValue,
    configurable: true
  })
}

const values = Object.values<any>(workersControllers)
for (const Controller of values) {
  if (Controller.prototype) assertRoutes(Controller)
  if (Controller.prototype && Controller.prototype.$routes) {
    let $namespace: string = Controller.name || 'global'
    if (Controller.$namespace) {
      $namespace = Controller.$namespace.join('.')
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
    for (const { nameEvent, propertyKey, middlewares = { before: [], after: [] } } of routes) {
      const routeName = `${$namespace}:${nameEvent}`
      const callback = controller[propertyKey].bind(controller)
      const before = resolveMiddlewares([...beforeMiddlewares, ...middlewares.before], controller, Controller)
      const after = resolveMiddlewares([...middlewares.after, ...afterMiddlewares], controller, Controller)
      const pipeline = new Pipeline()
      pipeline.use(...before)
      pipeline.use(callback)
      pipeline.use(...after)
      workersEmitter.on(routeName, async (id: Message['id'], data: Message['data']) => {
        await ready
        try {
          const response = await pipeline.run({
            namespace: $namespace,
            eventName: nameEvent,
            routeName,
            data
          })
          reply(id, resolveOk(response))
        } catch (error) {
          reply(id, resolveError(error))
        }
      })
    }
  }
}

!SINGLE_PROCESS && process.on('message', async ({ id, nameEvent, data, fxl }: Message) => {
  if (fxl === 'shutdown') return runShutdown()
  const eventNames = workersEmitter.eventNames()
  if (eventNames.includes(nameEvent)) {
    workersEmitter.emit(nameEvent, id, data)
  } else {
    reply(id, resolveError({
      message: `No existe un worker registrado para "${nameEvent}"`,
      code: 'FXL_WORKER_NOT_FOUND'
    }))
  }
})

!SINGLE_PROCESS && process.stdin.resume()
// Sin proceso principal no queda a quién atender.
!SINGLE_PROCESS && process.on('disconnect', () => runShutdown())

SINGLE_PROCESS && (module.exports.workersEmitter = workersEmitter)
SINGLE_PROCESS && (module.exports.responseEmitter = responseEmitter)

interface Message {
  id: string
  nameEvent: string
  data: any
  fxl?: 'shutdown'
}

interface WorkerError {
  message: string
  stack?: string
  code?: string
}

type WorkerResult =
  | { ok: true; data: any }
  | { ok: false; error: WorkerError }
