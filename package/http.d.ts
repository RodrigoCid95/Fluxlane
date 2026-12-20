import type * as express from 'express'
import type * as core from 'express-serve-static-core'
import type { Server } from 'node:net'
import '.'

declare global {
  namespace FXLHTTP {
    /**
     * The object of an express.js response.
     */
    type Response<ResBody = any, Locals extends Record<string, any> = Record<string, any>> = express.Response<ResBody, Locals>
    /**
     * The object of an express.js request.
     */
    interface Request<
      S = {},
      P = core.ParamsDictionary,
      ResBody = any,
      ReqBody = any,
      ReqQuery = core.Query,
      Locals extends Record<string, any> = Record<string, any>
    > extends express.Request<P, ResBody, ReqBody, ReqQuery, Locals> {
      session: express.Request['session'] & Partial<S>
      /** El de la cabecera `X-Request-Id` o uno nuevo; la respuesta lo devuelve. */
      id: string
      /** Se activa si la conexión se cierra antes de responder. */
      signal: AbortSignal
    }
    type ResponseError = {
      code?: string
      message: string
      stack?: string
    }
    type ErrorMiddleware<S = {}> = (error: ResponseError, req: Request<S>, res: FXLHTTP.Response, next: Next) => unknown
    type Middleware<S = {}> = (req: FXLHTTP.Request<S>, res: FXLHTTP.Response, next: Next) => unknown
    /** Clase middleware: admite `@Config`, `@Adapter`, `@Helper` y `@Service`. */
    interface MiddlewareClass<S = {}> {
      use(req: Request<S>, res: FXLHTTP.Response, next: Next): unknown
    }
    /** Como `MiddlewareClass`, para errores: `use` debe declarar los cuatro parámetros. */
    interface ErrorMiddlewareClass<S = {}> {
      use(error: ResponseError, req: Request<S>, res: FXLHTTP.Response, next: Next): unknown
    }
    type MiddlewareConstructor = new () => MiddlewareClass<any> | ErrorMiddlewareClass<any>
    interface Middlewares<C = any> {
      before?: Array<keyof C | FXLHTTP.Middleware | FXLHTTP.MiddlewareConstructor>
      after?: Array<keyof C | FXLHTTP.Middleware | FXLHTTP.MiddlewareConstructor>
    }
    interface EndpointOptions<C = any> {
      method?: 'get' | 'post' | 'put' | 'delete' | 'all'
      path?: string
      before?: Array<keyof C | FXLHTTP.Middleware | FXLHTTP.ErrorMiddleware | FXLHTTP.MiddlewareConstructor>
      after?: Array<keyof C | FXLHTTP.Middleware | FXLHTTP.ErrorMiddleware | FXLHTTP.MiddlewareConstructor>
      validate?: FluxValidator
    }
    type EngineTemplates = {
      name: string
      dirViews: string
      ext: string
      callback: (path: string, options: object, callback: (e: any, rendered?: string) => void) => void
    }
    /**
     * List of public routes.
     */
    type PathPublic = {
      /**
       * Route.
       * @type {string}
       */
      route: string
      /**
       * Directory.
       * @type {string}
       */
      dir: string
      /**
       * Options passed to express.static(). Use `dotfiles: 'allow'` when a
       * public route intentionally exposes a dot-directory such as .well-known.
       */
      options?: Parameters<typeof express.static>[1]
    }
    /**
     * Options for development.
     */
    type Dev = {
      /**
       * Indicates whether the server will print the external IP (LAN) on the terminal.
       */
      showExternalIp: boolean
      /**
       * Name of the network interface.
       */
      interfaceNetwork: string
    }
    interface CorsConfig {
      origin?: boolean | string | RegExp | Array<string | RegExp>
        | ((origin: string, cb: (err: Error | null, allow?: boolean) => void) => void)
      methods?: string | string[]
      allowedHeaders?: string | string[]
      exposedHeaders?: string | string[]
      credentials?: boolean
      maxAge?: number
      preflightContinue?: boolean
      optionsSuccessStatus?: number
    }
    interface SecurityConfig {
      contentTypeNosniff?: boolean
      frameguard?: boolean | string
      referrerPolicy?: string | false
      hsts?: boolean | { maxAge?: number; includeSubDomains?: boolean; preload?: boolean }
      contentSecurityPolicy?: string | false
      hidePoweredBy?: boolean
    }
    type Config = {
      /**
       * Plazos del servidor HTTP en milisegundos (`server.requestTimeout`, `headersTimeout`, `keepAliveTimeout`).
       * `request` es el plazo para recibir la petición completa, no para responderla.
       */
      timeouts?: { request?: number; headers?: number; keepAlive?: number }
      /**
       * Al apagar, cuánto se esperan las peticiones en curso antes de cortarlas.
       * @default 10000
       */
      shutdownTimeout?: number
      /** Escribe una línea JSON por petición: id, método, ruta sin consulta, código y duración. */
      accessLog?: boolean
      /**
       * Ruta de salud (`/health`): responde 200 si pasan las comprobaciones de `healthCheck` y 503 si no.
       * `timeout` es el plazo de cada una (5000 ms).
       */
      health?: boolean | { path?: string; timeout?: number }
      createServer?: (app: express.Express) => Server
      middlewares?: express.RequestHandler[]
      /**
       * Configuration for body parser.
       */
      optionsUrlencoded?: Parameters<typeof express.urlencoded>[0]
      /**
       * Set up a templating engine.
       */
      engineTemplates?: EngineTemplates
      /**
       * Events of Gorila HTTP.
       */
      events?: {
        onError?: (error: Error, request: Request, response: Response, next: Next) => void
        /**
         * Called before the express.js instance is configured.
         */
        beforeConfig?: (app: express.Express) => void
        /**
         * Called after the express.js instance is configured.
         */
        afterConfig?: (app: express.Express) => void
        /**
         * Called after the server starts.
         */
        beforeStarting?: (app: express.Express) => void
      };
      pathsPublic?: PathPublic[]
      dev?: Dev
      bodyParser?: {
        json?: Parameters<typeof express.json>[0] | false
        text?: Parameters<typeof express.text>[0] | false
        raw?: Parameters<typeof express.raw>[0]
      }
      /**
       * Port the server is listening on.
       * @type {number}
       */
      port?: number
      cors?: CorsConfig | boolean
      security?: SecurityConfig
    }
  }
  function Middlewares<C = any>(mws?: FXLHTTP.Middlewares<C>): <T extends new (...args: any[]) => {}>(constructor: T) => void
  type Next = express.NextFunction
  interface VIEW {
    path: string
    view: string
  }
  type VIEWS = VIEW[]
  function View(path?: string, options?: object): (target: Object, propertyKey: string) => void
  function After<C = any>(middleware: Array<keyof C | FXLHTTP.Middleware | FXLHTTP.ErrorMiddleware | FXLHTTP.MiddlewareConstructor>): (target: Object, propertyKey: string) => void
  function Before<C = any>(middleware: Array<keyof C | FXLHTTP.Middleware | FXLHTTP.ErrorMiddleware | FXLHTTP.MiddlewareConstructor>): (target: Object, propertyKey: string) => void
  function Get(path?: string): (target: Object, propertyKey: string) => void
  function Post(path?: string): (target: Object, propertyKey: string) => void
  function Put(path?: string): (target: Object, propertyKey: string) => void
  function Delete(path?: string): (target: Object, propertyKey: string) => void
  function All(path?: string): (target: Object, propertyKey: string) => void
  function Endpoint<C = any>(options: FXLHTTP.EndpointOptions<C>): (target: Object, propertyKey: string, descriptor?: any) => any
}

export { }
