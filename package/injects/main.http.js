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
  if (res.headersSent) return next(err)
  const status = [err?.status, err?.statusCode].find(s => Number.isInteger(s) && s >= 400 && s < 600) ?? 500
  const bodyCodes = { 'entity.parse.failed': 'FXL_INVALID_BODY', 'entity.too.large': 'FXL_BODY_TOO_LARGE' }
  let error
  if (status >= 500) {
    logger.error(err)
    error = { code: 'FXL_INTERNAL', message: 'Error interno' }
    if (!IS_RELEASE) error = { ...error, message: err?.message ?? String(err), stack: err?.stack }
  } else {
    error = { code: bodyCodes[err.type] ?? err.code ?? 'FXL_REQUEST', message: err.message }
    if (err.details !== undefined) error.details = err.details
  }
  res.status(status).json({ error })
}

function initHttpServer({ onMessage = console.log } = {}) {
  const routers = require('./modules/http').default
  const getConfig = require('./modules/configs').default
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
    security
  } = getConfig('HTTP') || {}
  app.set('port', port)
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
  let server
  if (createServer) {
    server = createServer(app)
  }
  if (!server) {
    const http = require('http')
    server = http.createServer(app)
  }
  // No se escucha hasta que las bibliotecas asíncronas estén listas.
  require('./modules/libs').ready.then(() => {
    server.listen(port, () => {
      onMessage(`Servidor corriendo en: http://localhost:${port}${externalIp ? ` y http://${externalIp}:${port}` : ''}`)
    })
    if (events.beforeStarting) {
      events.beforeStarting(app)
    }
  })
  onShutdown(() => new Promise(resolve => {
    onMessage('Cerrando servidor HTTP...')
    server.close(() => { onMessage('Servidor HTTP cerrado'); resolve() })
  }))
  return { http: server, app }
}

export { initHttpServer }
