function Middlewares(mws = {}) {
  return function (constructor) {
    if (mws.before) {
      constructor.$beforeMiddlewares = mws.before
    }
    if (mws.after) {
      constructor.$afterMiddlewares = mws.after
    }
    return constructor
  }
}

function getConfigs(ctor) {
  if (!Object.hasOwn(ctor, '$configs')) {
    const parent = Object.getPrototypeOf(ctor)
    const inherited = parent?.$configs || {}
    ctor.$configs = { ...inherited }
  }
  return ctor.$configs
}

function clearConfigs(ctor) {
  while (ctor && ctor !== Function.prototype) {
    if (Object.hasOwn(ctor, '$configs')) {
      delete ctor.$configs
    }
    ctor = Object.getPrototypeOf(ctor)
  }
}

function Config(value) {
  return function(target, key) {
    const ctor = target.constructor
    const configs = getConfigs(ctor)
    configs[key] = value
  }
}

function getLibraries(ctor) {
  if (!Object.hasOwn(ctor, '$libraries')) {
    const parent = Object.getPrototypeOf(ctor)
    const inherited = parent?.$libraries || {}
    ctor.$libraries = { ...inherited }
  }
  return ctor.$libraries
}

function clearLibraries(ctor) {
  while (ctor && ctor !== Function.prototype) {
    if (Object.hasOwn(ctor, '$libraries')) {
      delete ctor.$libraries
    }
    ctor = Object.getPrototypeOf(ctor)
  }
}

function Library(value) {
  return function(target, key) {
    const ctor = target.constructor
    const libraries = getLibraries(ctor)
    libraries[key] = value
  }
}

function getServices(ctor) {
  if (!Object.hasOwn(ctor, '$services')) {
    const parent = Object.getPrototypeOf(ctor)
    const inherited = parent?.$services || parent?.$models || {}
    ctor.$services = { ...inherited }
  }
  return ctor.$services
}

function clearServices(ctor) {
  while (ctor && ctor !== Function.prototype) {
    if (Object.hasOwn(ctor, '$services')) {
      delete ctor.$services
    }
    if (Object.hasOwn(ctor, '$models')) {
      delete ctor.$models
    }
    ctor = Object.getPrototypeOf(ctor)
  }
}

function Service(value) {
  return function (target, key) {
    const ctor = target.constructor
    const services = getServices(ctor)
    services[key] = value
  }
}

const Model = Service
const getModels = getServices
const clearModels = clearServices

function Namespace(...namespace) {
  return function (constructor) {
    constructor.$namespace = namespace
    return constructor
  }
}

export {
  Middlewares,
  Config,
  Library,
  Service,
  Model,
  Namespace,
  getConfigs,
  clearConfigs,
  getLibraries,
  clearLibraries,
  getServices,
  clearServices,
  getModels,
  clearModels
}
