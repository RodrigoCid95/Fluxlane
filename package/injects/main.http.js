import { onShutdown } from './lifecycle.js'
import { logger } from './logger.js'

function securityHeaders(options) {
  const {
    contentTypeNosniff = true,
    frameguard = 'SAMEORIGIN',
    referrerPolicy = 'no-referrer',
    hsts = false,
    contentSecurityPolicy = false
  } = options
  return (req, res, next) => {
    if (contentTypeNosniff) res.setHeader('X-Content-Type-Options', 'nosniff')
    if (frameguard) res.setHeader('X-Frame-Options', frameguard === true ? 'SAMEORIGIN' : frameguard)
    if (referrerPolicy) res.setHeader('Referrer-Policy', referrerPolicy)
    if (hsts) {
      const h = hsts === true ? {} : hsts
      let v = `max-age=${h.maxAge ?? 15552000}`
      if (h.includeSubDomains !== false) v += '; includeSubDomains'
      if (h.preload) v += '; preload'
      res.setHeader('Strict-Transport-Security', v)
    }
    if (contentSecurityPolicy) res.setHeader('Content-Security-Policy', contentSecurityPolicy)
    next()
  }
}

/** Manejador final: siempre JSON y, para errores internos, sin mensaje ni traza en una compilación. */
function errorHandler(err, req, res, next) {
  // La petición se canceló porque el cliente se fue: no hay a quién responder ni nada que registrar.
  if (err?.name === 'AbortError' && req.signal?.aborted) return
  if (res.headersSent) return next(err)
  const status = [err?.status, err?.statusCode].find(s => Number.isInteger(s) && s >= 400 && s < 600) ?? 500
  const bodyCodes = { 'entity.parse.failed': 'FXL_INVALID_BODY', 'entity.too.large': 'FXL_BODY_TOO_LARGE' }
  let error
  if (status >= 500) {
    logger.error(`[${req.id}]`, err)
    error = { code: 'FXL_INTERNAL', message: 'Error interno' }
    if (!IS_RELEASE) error = { ...error, message: err?.message ?? String(err), stack: err?.stack }
  } else {
    error = { code: bodyCodes[err.type] ?? err.code ?? 'FXL_REQUEST', message: err.message }
    if (err.details !== undefined) error.details = err.details
  }
  res.status(status).json({ error })
}

/**
 * `req.signal` se activa si la conexión se cierra antes de responder. Sirve para cancelar lo que ya no se espera
 * (`fetch(url, { signal: req.signal })`). Node trae uno propio solo en versiones recientes: aquí siempre es este.
 */
function requestSignal(req, res, next) {
  const controller = new AbortController()
  res.once('close', () => {
    if (!res.writableFinished) controller.abort()
  })
  Object.defineProperty(req, 'signal', { value: controller.signal, configurable: true })
  next()
}

/**
 * Id de la petición (`req.id` y cabecera `X-Request-Id`; se respeta el que llega de un proxy) y, con `accessLog`,
 * una línea JSON al terminar. La ruta va sin la consulta, que puede llevar secretos.
 */
function requestContext(accessLog, healthPath) {
  const { randomUUID } = require('node:crypto')
  return (req, res, next) => {
    const given = req.headers['x-request-id']
    req.id = typeof given === 'string' && /^[\w.-]{1,128}$/.test(given) ? given : randomUUID()
    res.setHeader('X-Request-Id', req.id)
    if (accessLog) {
      const startedAt = process.hrtime.bigint()
      const path = req.originalUrl.split('?')[0]
      res.once('close', () => {
        // Las consultas de salud que van bien se repiten sin parar y no dicen nada.
        if (path === healthPath && res.statusCode === 200) return
        const line = {
          time: new Date().toISOString(),
          type: 'access',
          id: req.id,
          method: req.method,
          path,
          status: res.headersSent ? res.statusCode : null,
          ms: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6)
        }
        if (!res.writableFinished) line.aborted = true
        process.stdout.write(JSON.stringify(line) + '\n')
      })
    }
    next()
  }
}

/** Corre las comprobaciones de `healthCheck`. El motivo de un fallo va al registro, no a la respuesta. */
function healthHandler(timeout) {
  return async (req, res) => {
    const results = await Promise.all([...(globalThis.__fxlHealthChecks ?? [])].map(async ([name, check]) => {
      let timer
      try {
        const late = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Sin respuesta en ${timeout} ms`)), timeout)
        })
        if (await Promise.race([Promise.resolve().then(check), late]) === false) throw new Error('Devolvió false')
        return [name, 'ok']
      } catch (error) {
        logger.error(`Comprobación de salud "${name}":`, error)
        return [name, 'error']
      } finally {
        clearTimeout(timer)
      }
    }))
    const ok = results.every(([, result]) => result === 'ok')
    res.setHeader('Cache-Control', 'no-store')
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'error', checks: Object.fromEntries(results) })
  }
}

/**
 * Deja de aceptar conexiones y espera las peticiones en curso; pasado el plazo, las corta.
 */
function drain(server, timeout) {
  return new Promise(resolve => {
    // Una conexión que termina su petición queda abierta por keep-alive: se cierra en cuanto queda libre.
    const idle = setInterval(() => server.closeIdleConnections?.(), 100)
    let forced = false
    const force = setTimeout(() => {
      forced = true
      logger.warn(`Quedan peticiones tras ${timeout} ms: se cortan.`)
      server.closeAllConnections?.()
    }, timeout)
    server.close(() => {
      clearInterval(idle)
      clearTimeout(force)
      // Las respuestas cortadas avisan (y activan req.signal) un momento después: se les deja hacerlo.
      forced ? setTimeout(resolve, 50) : resolve()
    })
  })
}

/**
 * Lo que ninguna ruta atendió responde en JSON. Va como final de la app y no como middleware, para no tapar las rutas
 * que se añadan después de armarla.
 */
function jsonFallback(app) {
  const handle = app.handle.bind(app)
  app.handle = (req, res, next) => handle(req, res, next ?? (err => {
    if (err) return errorHandler(err, req, res, () => req.socket.destroy())
    res.status(404).json({ error: { code: 'FXL_NOT_FOUND', message: 'Ruta no encontrada' } })
  }))
}

/** Arma la aplicación de Express con la configuración y las rutas, sin escuchar. */
function buildApp() {
  const getConfig = require('./modules/configs').default
  const routers = require('./modules/http').default
  const express = require('express')
  let app = express()
  const {
    port = (process.env.PORT ? parseInt(process.env.PORT) : 3001),
    dev,
    events = {},
    middlewares = [],
    pathsPublic,
    engineTemplates,
    optionsUrlencoded,
    createServer,
    bodyParser = {},
    cors,
    security,
    accessLog,
    health
  } = getConfig('HTTP') || {}
  app.set('port', port)
  jsonFallback(app)
  app.use(requestSignal)
  const healthPath = health ? health.path ?? '/health' : undefined
  app.use(requestContext(accessLog, healthPath))
  // Antes que los middlewares de la app: quien vigila el servicio no trae sesión.
  if (healthPath) app.get(healthPath, healthHandler(health.timeout ?? 5000))
  if (events.beforeConfig) {
    events.beforeConfig(app)
  }
  if (cors) {
    let corsMw
    try { corsMw = require('cors') }
    catch { logger.error('Configuraste "cors" pero el paquete "cors" no está instalado. Ejecuta: npm i cors') }
    if (corsMw) app.use(corsMw(cors === true ? undefined : cors))
  }
  if (security) {
    if (security.hidePoweredBy !== false) app.disable('x-powered-by')
    app.use(securityHeaders(security))
  }
  if (optionsUrlencoded) {
    app.use(express.urlencoded(optionsUrlencoded))
  }
  for (const middleware of middlewares) {
    app.use(middleware)
  }
  if (pathsPublic) {
    pathsPublic.forEach(({ route, dir, options }) => app.use(route, express.static(dir, options)))
  }
  if (engineTemplates) {
    app.engine(engineTemplates.ext, engineTemplates.callback)
    app.set('views', engineTemplates.dirViews)
    app.set('view engine', engineTemplates.name)
  }
  if (events.afterConfig) {
    events.afterConfig(app)
  }
  if (bodyParser.json !== false) app.use(express.json(bodyParser.json || undefined))
  if (bodyParser.text !== false) app.use(express.text(bodyParser.text || undefined))
  if (bodyParser.raw) app.use(express.raw(bodyParser.raw))
  for (const router of routers) {
    app.use(...router)
  }
  if (events.onError) {
    app.use(events.onError)
  }
  app.use(errorHandler)
  return app
}

function initHttpServer({ onMessage = console.log } = {}) {
  const app = buildApp()
  const getConfig = require('./modules/configs').default
  const { dev, events = {}, createServer, timeouts = {}, shutdownTimeout = 10000 } = getConfig('HTTP') || {}
  const port = app.get('port')
  let externalIp = null
  if (dev && dev.showExternalIp) {
    const interfaces = require("os").networkInterfaces()
    if (dev.interfaceNetwork) {
      const inter = interfaces[dev.interfaceNetwork]
      if (inter) {
        const ipv4 = inter.find(item => item.family === 'IPv4' || item.family === 4)
        if (ipv4) {
          externalIp = ipv4.address
        } else {
          console.error(`\nLa interfaz de red "${dev.interfaceNetwork}" no tiene una dirección IPv4.`)
        }
      } else {
        console.error(`\nLa interfaz de red "${dev.interfaceNetwork}" no existe!.\nSe pueden usar las siguientes interfaces:\n${Object.keys(interfaces).join(', ')}`)
      }
    } else {
      console.error('\nNo se definió una interfaz de red.\nSe pueden usar las siguientes interfaces:\n' + Object.keys(interfaces).join(', '))
    }
  }
  let server
  if (createServer) {
    server = createServer(app)
  }
  if (!server) {
    const http = require('http')
    server = http.createServer(app)
  }
  if (timeouts.request !== undefined) server.requestTimeout = timeouts.request
  if (timeouts.headers !== undefined) server.headersTimeout = timeouts.headers
  if (timeouts.keepAlive !== undefined) server.keepAliveTimeout = timeouts.keepAlive
  // No se escucha hasta que las bibliotecas asíncronas estén listas.
  require('./modules/adapters').ready.then(() => {
    server.listen(port, () => {
      onMessage(`Servidor corriendo en: http://localhost:${port}${externalIp ? ` y http://${externalIp}:${port}` : ''}`)
    })
    if (events.beforeStarting) {
      events.beforeStarting(app)
    }
  })
  // El apagado entero (peticiones y hooks de la app) tampoco puede quedarse colgado.
  globalThis.__fxlShutdownDeadline = shutdownTimeout + 5000
  onShutdown(async () => {
    onMessage('Cerrando servidor HTTP...')
    await drain(server, shutdownTimeout)
    onMessage('Servidor HTTP cerrado')
  })
  return { http: server, app }
}

export { buildApp, initHttpServer }
