// `dist/app.js`: arma la aplicación HTTP sin escuchar, para probar rutas.
declare const IS_WORKERS: boolean
declare const buildApp: () => any
declare const initWorkerServer: (isGlobal?: boolean) => any
declare const emitBoot: () => Promise<void>
declare const emitReady: () => Promise<void>
declare const emitShutdown: () => Promise<void>

async function create() {
  require('./modules/configs')
  await emitBoot()
  await require('./modules/adapters').ready
  IS_WORKERS && initWorkerServer(true)
  const app = buildApp()
  await emitReady()
  // Corre los hooks de apagado (incluido el de los workers) sin terminar el proceso.
  return { app, close: () => emitShutdown() }
}

let instance: ReturnType<typeof create> | undefined

export function createApp() {
  return instance ??= create()
}
