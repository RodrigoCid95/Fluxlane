function getRouteIndex(target, pk) {
  const index = target.$routes.findIndex(({ propertyKey }) => propertyKey === pk)
  if (index > -1) {
    if (!Object.prototype.hasOwnProperty.call(target.$routes[index], 'middlewares')) {
      target.$routes[index].middlewares = { before: [], after: [] }
    }
  }
  return index
}

function Before(mws = []) {
  return (target, propertyKey, descriptor) => {
    const index = getRouteIndex(target, propertyKey)
    if (index > -1) {
      for (const mw of mws) {
        target.$routes[index].middlewares.before.push(mw)
      }
    }
    return descriptor
  }
}

function After(mws = []) {
  return (target, propertyKey, descriptor) => {
    const index = getRouteIndex(target, propertyKey)
    if (index > -1) {
      for (const mw of mws) {
        target.$routes[index].middlewares.after.push(mw)
      }
    }
    return descriptor
  }
}

function Validate(validator) {
  return (target, propertyKey, descriptor) => {
    const index = getRouteIndex(target, propertyKey)
    if (index > -1) {
      target.$routes[index].middlewares.before.push(async (args) => {
        const result = await runValidation(validator, args.data)
        if (!result.ok) {
          throw new FluxError('Validación fallida', { status: 400, code: 'FXL_VALIDATION', details: result.details })
        }
      })
    }
    return descriptor
  }
}

export { Before, After, Validate }