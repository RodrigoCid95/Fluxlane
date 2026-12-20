import { onShutdown } from './lifecycle.js'
import { serializeError } from './errors.js'

/**
 * Lo que se le dice al cliente, como en HTTP: un error con estado 4xx llega con código, mensaje y detalles; cualquier
 * otro es interno y en una compilación no lleva mensaje ni traza.
 */
function clientError(err) {
  const { message, code, details, stack } = serializeError(err)
  const status = [err?.status, err?.statusCode].find(s => Number.isInteger(s) && s >= 400 && s < 600) ?? 500
  if (status < 500) {
    const error = { code: code ?? 'FXL_REQUEST', message }
    if (details !== undefined) error.details = details
    return error
  }
  return IS_RELEASE ? { code: 'FXL_INTERNAL', message: 'Error interno' } : { code: 'FXL_INTERNAL', message, stack }
}

function initSocketsServer({ http, onError = console.error } = {}) {
  const SocketIO = require('socket.io')
  const getConfig = require('./modules/configs').default
  let io = null
  const fxlSocketsConfig = getConfig('WS') || {}
  const {
    port = process.env.PORT ? parseInt(process.env.PORT) : 3002,
    events = {}
  } = fxlSocketsConfig
  if (http) {
    io = new SocketIO.Server(http, fxlSocketsConfig)
  } else {
    io = new SocketIO.Server(fxlSocketsConfig)
    require('./modules/adapters').ready.then(() => io.listen(port))
  }
  if (events.onBeforeConfig) {
    events.onBeforeConfig(io)
  }
  const loadRouters = require('./modules/sockets').default
  const namespaces = loadRouters(io)

  for (const { value: namespace, onConnectCallbacks, routes, onDisconnectCallbacks } of namespaces) {
    namespace.on("connection", (socket) => {
      // Los oyentes se registran ya, sin esperar a `connect`: un evento que llegue mientras tanto no se pierde, se
      // atiende cuando la conexión se acepta.
      const accept = async () => {
        try {
          if (events.onConnect) {
            await events.onConnect({ socket, namespace, io })
          }
          const result = await onConnectCallbacks?.run({ data: null, socket, nameEvent: 'connect' })
          if (result !== false) return true
        } catch (error) {
          onError(error)
        }
        socket.disconnect(true)
        return false
      }
      let accepted
      for (const { nameEvent, pipeline } of routes) {
        socket.on(nameEvent, async (...args) => {
          if (!await accepted) return
          let reply = null
          if (typeof args[args.length - 1] === 'function') {
            reply = args.pop()
          }
          let data = args.length > 1 ? args : args[0]
          try {
            if (events.onANewRequest) {
              data = await events.onANewRequest({ data, socket, nameEvent })
            }
            data = await pipeline.run({ data, socket, nameEvent })
            if (events.onBeforeToResponse && reply) {
              data = await events.onBeforeToResponse({ data, socket, nameEvent })
            }
            if (reply) {
              reply({ data })
            }
          } catch (err) {
            const { message, stack } = serializeError(err)
            let error = { error: clientError(err) }
            if (events.onBeforeToResponse && reply) {
              error = await events.onBeforeToResponse({ error, socket, nameEvent })
            }
            onError(message)
            onError(stack)
            if (reply) {
              reply(error)
            }
          }
        })
      }
      socket.on("disconnect", async reason => {
        if (!await accepted) return
        if (onDisconnectCallbacks) {
          await onDisconnectCallbacks.run({ data: reason, socket, nameEvent: 'disconnect' })
        }
        if (events.onDisconnect) {
          events.onDisconnect({ reason, socket, io })
        }
      })
      accepted = accept()
    })
  }
  // Con HTTP, el servidor lo cierra su propio hook (que espera las peticiones); aquí solo se sueltan los clientes.
  onShutdown(() => {
    if (!http) return new Promise(resolve => io.close(() => resolve()))
    io.disconnectSockets(true)
    io.engine.close()
  })
  return io
}

export { initSocketsServer }
