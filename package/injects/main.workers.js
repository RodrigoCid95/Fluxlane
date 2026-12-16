import { onShutdown } from './lifecycle.js'
import { logger } from './logger.js'

function initWorkerServer(isGlobal) {
  const crypto = require('node:crypto')
  const DEFAULT_TIMEOUT = 30000
  const createError = ({ message, stack, code }) => {
    const error = new Error(message)
    if (stack) {
      error.stack = stack
    }
    if (code) {
      error.code = code
    }
    return error
  }
  const resolveTimeout = (options) => {
    if (typeof options === 'number') {
      return options
    }
    if (options && typeof options.timeout === 'number') {
      return options.timeout
    }
    return DEFAULT_TIMEOUT
  }
  let emit
  !SINGLE_PROCESS && (() => {
    const { fork } = require('node:child_process')
    const path = require('node:path')
    const pending = new Map()
    const workersPath = path.join(__dirname, 'modules', 'workers.js')
    // Un proceso que duró esto se considera estable: la siguiente caída se relanza sin espera.
    const STABLE_AFTER = 10000
    const MAX_DELAY = 10000
    let child
    let failures = 0
    let stopping = false
    const rejectPending = (error) => {
      for (const { reject, timer } of pending.values()) {
        clearTimeout(timer)
        reject(error)
      }
      pending.clear()
    }
    const spawn = () => {
      if (stopping) return
      const startedAt = Date.now()
      child = fork(workersPath, process.argv, { env: { ...process.env, FXL_WORKER: '1' } })
      child.on('message', ({ id, result }) => {
        const call = pending.get(id)
        if (!call) {
          return
        }
        clearTimeout(call.timer)
        pending.delete(id)
        if (result?.ok) {
          call.resolve(result.data)
        } else {
          call.reject(createError(result?.error || { message: 'Worker request failed' }))
        }
      })
      child.on('error', error => logger.error(error))
      child.on('exit', (code, signal) => {
        const reason = `${code === null ? '' : ` with code ${code}`}${signal ? ` and signal ${signal}` : ''}`
        rejectPending(createError({
          message: `Worker process exited${reason}`,
          code: 'FXL_WORKER_EXIT'
        }))
        if (stopping) return
        if (Date.now() - startedAt >= STABLE_AFTER) failures = 0
        const delay = failures === 0 ? 0 : Math.min(250 * 2 ** (failures - 1), MAX_DELAY)
        failures++
        logger.error(`El proceso de workers terminó${reason}. Se relanza en ${delay} ms.`)
        setTimeout(spawn, delay).unref()
      })
      child.on('disconnect', () => {
        rejectPending(createError({
          message: 'Worker process disconnected',
          code: 'FXL_WORKER_DISCONNECT'
        }))
      })
    }
    const stop = () => { stopping = true }
    // Ctrl+C llega también al hijo: no hay que relanzarlo mientras se apaga.
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    // Se le pide que cierre (corre sus hooks `onShutdown`) y se espera; si no termina, se corta.
    onShutdown(() => {
      stop()
      const current = child
      if (current.exitCode !== null || current.signalCode !== null) return
      return new Promise(resolve => {
        const force = setTimeout(() => current.kill('SIGKILL'), 5000)
        current.once('exit', () => {
          clearTimeout(force)
          resolve()
        })
        if (current.connected) current.send({ fxl: 'shutdown' }, error => error && current.kill())
        else current.kill()
      })
    })
    spawn()
    emit = (nameEvent, data, options) => {
      return new Promise((resolve, reject) => {
        const id = crypto.randomUUID()
        const timeout = resolveTimeout(options)
        const timer = timeout > 0
          ? setTimeout(() => {
            pending.delete(id)
            reject(createError({
              message: `Worker request timed out after ${timeout}ms: ${nameEvent}`,
              code: 'FXL_WORKER_TIMEOUT'
            }))
          }, timeout)
          : undefined
        timer?.unref?.()
        if (!child.connected) {
          clearTimeout(timer)
          reject(createError({ message: `Los workers se están relanzando: ${nameEvent}`, code: 'FXL_WORKER_UNAVAILABLE' }))
          return
        }
        pending.set(id, { resolve, reject, timer })
        try {
          child.send({ id, nameEvent, data }, error => {
            if (!error) {
              return
            }
            clearTimeout(timer)
            pending.delete(id)
            reject(error)
          })
        } catch (error) {
          clearTimeout(timer)
          pending.delete(id)
          reject(error)
        }
      })
    }
  })()
  SINGLE_PROCESS && (() => {
    const { workersEmitter, responseEmitter } = require('./modules/workers.js')
    emit = (nameEvent, data, options) => {
      return new Promise((resolve, reject) => {
        const id = crypto.randomUUID()
        const timeout = resolveTimeout(options)
        const timer = timeout > 0
          ? setTimeout(() => {
            responseEmitter.off(id, onResponse)
            reject(createError({
              message: `Worker request timed out after ${timeout}ms: ${nameEvent}`,
              code: 'FXL_WORKER_TIMEOUT'
            }))
          }, timeout)
          : undefined
        timer?.unref?.()
        const onResponse = result => {
          clearTimeout(timer)
          if (result?.ok) {
            resolve(result.data)
          } else {
            reject(createError(result?.error || { message: 'Worker request failed' }))
          }
        }
        responseEmitter.once(id, onResponse)
        if (workersEmitter.listenerCount(nameEvent) === 0) {
          responseEmitter.off(id, onResponse)
          clearTimeout(timer)
          reject(createError({
            message: `No existe un worker registrado para "${nameEvent}"`,
            code: 'FXL_WORKER_NOT_FOUND'
          }))
          return
        }
        workersEmitter.emit(nameEvent, id, data)
      })
    }
  })()
  if (isGlobal) {
    Object.defineProperty(global, 'emitToWorker', {
      value: emit,
      writable: false
    })
  }
  return emit
}

export { initWorkerServer }
