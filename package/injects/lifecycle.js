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
    await run('shutdown', signal)
    process.exit(0)
  }
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => runShutdown(sig))
  g.__fxlLifecycle = { hooks, run, runShutdown }
  return g.__fxlLifecycle
}

function onBoot(hook)     { getRegistry().hooks.boot.push(hook) }
function onReady(hook)    { getRegistry().hooks.ready.push(hook) }
function onShutdown(hook) { getRegistry().hooks.shutdown.push(hook) }
function emitBoot(arg)    { return getRegistry().run('boot', arg) }
function emitReady(arg)   { return getRegistry().run('ready', arg) }

export { onBoot, onReady, onShutdown, emitBoot, emitReady }
