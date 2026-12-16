declare global {
  const BOOT: string
  const IS_HTTP: boolean
  const IS_SOCKETS: boolean
  const IS_WORKERS: boolean
  const IS_HTTP_SOCKETS: boolean
  const IS_HTTP_SOCKETS_WORKERS: boolean
  const IS_RELEASE: boolean
  const OMIT_AUTO: boolean
  const SINGLE_PROCESS: boolean
  function Namespace(...namespace: string[]): <T extends new (...args: any[]) => {}>(constructor: T) => void
  type ConfigModule = typeof import("config")
  function getConfig<K extends keyof ConfigModule>(name: K): ConfigModule[K]
  function Config(nameConfig: keyof ConfigModule): (target: Object, propertyKey: string) => void
  type CallbackEmitter<T = undefined> = (args: T) => void | Promise<void>
  type LibrariesModule = typeof import("libraries")
  function Library(nameLibrary: keyof LibrariesModule): (target: Object, propertyKey: string) => void
  /**
   * Lo que entrega `@Library`: la instancia si se exporta una clase, lo que devuelve si se exporta una función (ya
   * resuelto, si es una promesa) y el valor tal cual en los demás casos.
   */
  type Libraries<T extends keyof LibrariesModule> = Awaited<
    LibrariesModule[T] extends new (...args: any[]) => infer Instance ? Instance
      : LibrariesModule[T] extends (...args: any[]) => infer Result ? Result
        : LibrariesModule[T]
  >
  function Service(nameService: keyof ServicesModule): (target: Object, propertyKey: string) => void
  function Model(nameService: keyof ServicesModule): (target: Object, propertyKey: string) => void
  type ServicesModule = typeof import('services')
  type Services<T extends keyof ServicesModule> = InstanceType<ServicesModule[T]>
  type ModelsModule = ServicesModule
  type Models<T extends keyof ServicesModule> = Services<T>
  function getFlag(name: string): string | boolean
  const logger: {
    debug: (...args: any[]) => void
    info: (...args: any[]) => void
    warn: (...args: any[]) => void
    error: (...args: any[]) => void
    setLevel: (level: 'debug' | 'info' | 'warn' | 'error' | 'silent') => void
  }
  class FluxError extends Error {
    constructor(message: string, options?: { code?: string; status?: number; details?: any })
    readonly isFluxError: true
    code?: string
    status: number
    details?: any
  }
  function onShutdown(hook: (signal?: string) => void | Promise<void>): void
  /** Comprobación de la ruta de salud: falla si lanza, devuelve `false` o no termina a tiempo. */
  function healthCheck(name: string, check: () => unknown): void
  function env(name: string): string | undefined
  function env(name: string, fallback: string): string

  type FluxValidator =
    | ((data: any) => boolean | any | Promise<boolean | any>)
    | { safeParse: (data: any) => { success: boolean; data?: any; error?: any } }
    | { validate: (data: any, options?: any) => any }
  function Validate(validator: FluxValidator): (target: Object, propertyKey: string, descriptor?: any) => any

  function onBoot(hook: (arg?: any) => void | Promise<void>): void
  function onReady(hook: (arg?: any) => void | Promise<void>): void
  function emitBoot(arg?: any): Promise<void>
  function emitReady(arg?: any): Promise<void>
}

export { }
