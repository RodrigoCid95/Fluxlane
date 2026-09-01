function getRegistry() {
  const g = globalThis
  if (g.__fxlShutdown) return g.__fxlShutdown
  const hooks = []
  const state = { running: false }
  const run = async (signal) => {
    if (state.running) return
    state.running = true
    for (const hook of [...hooks].reverse()) {
      try { await hook(signal) } catch (e) { console.error(e) }
    }
    process.exit(0)
  }
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.once(sig, () => run(sig))
  }
  g.__fxlShutdown = { hooks, run }
  return g.__fxlShutdown
}

function onShutdown(hook) { getRegistry().hooks.push(hook) }

export { onShutdown }
