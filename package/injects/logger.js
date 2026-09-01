const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 }

function createLogger() {
  const g = globalThis
  if (g.__fxlLogger) return g.__fxlLogger
  const envLevel = (process.env.LOG_LEVEL || (typeof IS_RELEASE !== 'undefined' && IS_RELEASE ? 'info' : 'debug')).toLowerCase()
  const state = { threshold: LEVELS[envLevel] ?? LEVELS.info }
  const emit = (level, args) => {
    if (LEVELS[level] < state.threshold) return
    const prefix = `[${new Date().toISOString()}] [${level.toUpperCase()}]`
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
    fn(prefix, ...args)
  }
  g.__fxlLogger = {
    debug: (...a) => emit('debug', a),
    info: (...a) => emit('info', a),
    warn: (...a) => emit('warn', a),
    error: (...a) => emit('error', a),
    setLevel: (l) => { if (LEVELS[l] != null) state.threshold = LEVELS[l] }
  }
  return g.__fxlLogger
}

const logger = createLogger()
export { logger }
