import '.'

declare global {
  namespace FXLWorkers {
    interface EventArgs<T = any> {
      eventName: string
      namespace?: string
      routeName?: string
      data: T
    } 
    type Middleware = <T = any>(args: FXLWorkers.EventArgs<T>) => void
    /** Clase middleware: admite `@Config`, `@Adapter`, `@Helper` y `@Service`. */
    interface MiddlewareClass<D = any> {
      use(args: FXLWorkers.EventArgs<D>): unknown
    }
    type MiddlewareConstructor = new () => MiddlewareClass
    interface Middlewares<C = any> {
      before?: Array<keyof C | FXLWorkers.Middleware | FXLWorkers.MiddlewareConstructor>
      after?: Array<keyof C | FXLWorkers.Middleware | FXLWorkers.MiddlewareConstructor>
    }
    interface EventOptions<C = any> {
      name: string
      before?: Array<keyof C | FXLWorkers.Middleware | FXLWorkers.MiddlewareConstructor>
      after?: Array<keyof C | FXLWorkers.Middleware | FXLWorkers.MiddlewareConstructor>
      validate?: FluxValidator
    }
  }
  function Middlewares<C = any>(mws?: FXLWorkers.Middlewares<C>): <T extends new (...args: any[]) => {}>(constructor: T) => void
  function After<C = any>(middleware: Array<keyof C | FXLWorkers.Middleware | FXLWorkers.MiddlewareConstructor>): (target: Object, propertyKey: string) => void
  function Before<C = any>(middleware: Array<keyof C | FXLWorkers.Middleware | FXLWorkers.MiddlewareConstructor>): (target: Object, propertyKey: string) => void
  function Listener<C = any>(options: FXLWorkers.EventOptions<C>): (target: Object, propertyKey: string, descriptor?: any) => any
}

export { }
