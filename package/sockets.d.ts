import type * as SocketIO from 'socket.io'
import type * as http from 'http'
import '.'

declare interface Req<S = any> extends http.IncomingMessage {
  session: S
}


declare global {
  namespace FXLSockets {
    interface Config extends Partial<SocketIO.ServerOptions> {
      /**
      * Port the server is listening on.
      * @type {number}
      */
      port?: number
      /**
       * Events.
       */
      events?: {
        onBeforeConfig?: (io: SocketIO.Server) => void
        /**
         * Called when a new connection is created.
         */
        onConnect?: (args: {
          socket: Socket
          io: SocketIO.Server
        }) => void | Promise<void>
        /**
         * Called before returning a response to the client.
         */
        onBeforeToResponse?: (args: {
          data?: any
          error?: any
          socket: Socket
          nameEvent: string
        }) => any | Promise<any>
        /**
         * Called when a call is made by the customer.
         */
        onANewRequest?: (args: {
          data: any
          socket: Socket
          nameEvent: string
        }) => any | Promise<any>
        /**
         * Called when a client disconnects.
         */
        onDisconnect?: (args: {
          reason: string
          socket: Socket
          io: SocketIO.Server
        }) => void | Promise<void>
      }
    }
    type Middleware = <D = any>({ socket }: FXLSockets.EventArgs<D>) => void
    /** Clase middleware: admite `@Config`, `@Adapter`, `@Helper` y `@Service`. */
    interface MiddlewareClass<D = any> {
      use(args: FXLSockets.EventArgs<D>): unknown
    }
    type MiddlewareConstructor = new () => MiddlewareClass
    interface Middlewares<C> {
      before?: Array<keyof C | FXLSockets.Middleware | FXLSockets.MiddlewareConstructor>
      after?: Array<keyof C | FXLSockets.Middleware | FXLSockets.MiddlewareConstructor>
    }
    interface EventOptions<C = any> {
      name: string
      before?: Array<keyof C | FXLSockets.Middleware | FXLSockets.MiddlewareConstructor>
      after?: Array<keyof C | FXLSockets.Middleware | FXLSockets.MiddlewareConstructor>
      validate?: FluxValidator
    }
    interface EventArgs<T = any> {
      eventName: string
      data: T
      socket: Socket
    }
  }
  function Middlewares<C = any>(mws?: FXLSockets.Middlewares<C>): <T extends new (...args: any[]) => {}>(constructor: T) => void
  function On(nameEvent: 'connect' | 'disconnect' | string): (target: Object, propertyKey: string) => void
  function After<C = any>(middleware: Array<keyof C | FXLSockets.Middleware | FXLSockets.MiddlewareConstructor>): (target: Object, propertyKey: string) => void
  function Before<C = any>(middleware: Array<keyof C | FXLSockets.Middleware | FXLSockets.MiddlewareConstructor>): (target: Object, propertyKey: string) => void
  function Listener<C = any>(options: FXLSockets.EventOptions<C>): (target: Object, propertyKey: string, descriptor?: any) => any
  /**
   * Web socket.
   */
  interface Socket<S = any> extends SocketIO.Socket {
    readonly request: Req<S>
  }
  type IO = SocketIO.Server
}

export { }
