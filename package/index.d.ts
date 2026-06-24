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
  function Service(nameService: keyof ServicesModule): (target: Object, propertyKey: string) => void
  function Model(nameService: keyof ServicesModule): (target: Object, propertyKey: string) => void
  type ServicesModule = typeof import('services')
  type Services<T extends keyof ServicesModule> = InstanceType<ServicesModule[T]>
  type ModelsModule = ServicesModule
  type Models<T extends keyof ServicesModule> = Services<T>
  function getFlag(name: string): string | boolean
}

export { }
