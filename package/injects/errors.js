class FluxError extends Error {
  constructor(message, { code, status = 500, details } = {}) {
    super(message)
    this.name = 'FluxError'
    this.isFluxError = true
    this.code = code
    this.status = status
    this.details = details
  }
}

function serializeError(error) {
  if (error && error.isFluxError) {
    return { message: error.message, code: error.code, status: error.status, details: error.details, stack: error.stack }
  }
  if (error instanceof Error) {
    return { message: error.message, code: error.code, stack: error.stack }
  }
  return { message: typeof error === 'string' ? error : 'Error desconocido' }
}

export { FluxError, serializeError }
