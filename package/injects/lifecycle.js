function getRegistry() {
  const g = globalThis
  if (g.__fxlLifecycle) return g.__fxlLifecycle
  const hooks = { boot: [], ready: [], shutdown: [] }
  const state = { shuttingDown: false }
  const run = async (phase, arg) => {
    const list = phase === 'shutdown' ? [...hooks[phase]].reverse() : [...hooks[phase]]
    for (const hook of list) {
      try { await hook(arg) } catch (e) { console.error(e) }
    }
  }
  const runShutdown = async (signal) => {
    if (state.shuttingDown) return
    state.shuttingDown = true
    // Un hook que no termina no puede impedir el apagado.
    setTimeout(() => process.exit(1), g.__fxlShutdownDeadline ?? 15000).unref()
    await run('shutdown', signal)
    process.exit(0)
  }
  // En el proceso de workers manda el principal, que avisa cuando ya atendió sus peticiones. Una señal que llega a
  // ambos (Ctrl+C) no lo corta antes; si el aviso no llega, se apaga solo.
  const isWorkerProcess = process.env.FXL_WORKER === '1'
  delete process.env.FXL_WORKER
  for (const sig of ['SIGTERM', 'SIGINT']) {
    if (isWorkerProcess) process.on(sig, () => setTimeout(() => runShutdown(sig), 30000).unref())
    else process.once(sig, () => runShutdown(sig))
  }
  g.__fxlLifecycle = { hooks, run, runShutdown }
  return g.__fxlLifecycle
}

function onBoot(hook)     { getRegistry().hooks.boot.push(hook) }
function onReady(hook)    { getRegistry().hooks.ready.push(hook) }
function onShutdown(hook) { getRegistry().hooks.shutdown.push(hook) }
/** Comprobación de la ruta de salud: falla si lanza, devuelve `false` o no termina a tiempo. */
function healthCheck(name, check) { (globalThis.__fxlHealthChecks ??= new Map()).set(name, check) }
function emitBoot(arg)    { return getRegistry().run('boot', arg) }
function emitReady(arg)   { return getRegistry().run('ready', arg) }
function runShutdown(signal) { return getRegistry().runShutdown(signal) }
function emitShutdown(arg) { return getRegistry().run('shutdown', arg) }

export { onBoot, onReady, onShutdown, healthCheck, emitBoot, emitReady, emitShutdown, runShutdown }
