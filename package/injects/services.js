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

function getAdapters(ctor) {
  if (!Object.hasOwn(ctor, '$adapters')) {
    const parent = Object.getPrototypeOf(ctor)
    const inherited = parent?.$adapters || {}
    ctor.$adapters = { ...inherited }
  }
  return ctor.$adapters
}

function clearAdapters(ctor) {
  while (ctor && ctor !== Function.prototype) {
    if (Object.hasOwn(ctor, '$adapters')) {
      delete ctor.$adapters
    }
    ctor = Object.getPrototypeOf(ctor)
  }
}

function Adapter(value) {
  return function(target, key) {
    const ctor = target.constructor
    const adapters = getAdapters(ctor)
    adapters[key] = value
  }
}

function getHelpers(ctor) {
  if (!Object.hasOwn(ctor, '$helpers')) {
    const parent = Object.getPrototypeOf(ctor)
    const inherited = parent?.$helpers || {}
    ctor.$helpers = { ...inherited }
  }
  return ctor.$helpers
}

function clearHelpers(ctor) {
  while (ctor && ctor !== Function.prototype) {
    if (Object.hasOwn(ctor, '$helpers')) {
      delete ctor.$helpers
    }
    ctor = Object.getPrototypeOf(ctor)
  }
}

function Helper(value) {
  return function(target, key) {
    const ctor = target.constructor
    const helpers = getHelpers(ctor)
    helpers[key] = value
  }
}

export {
  Config,
  Adapter,
  Helper,
  getConfigs,
  clearConfigs,
  getAdapters,
  clearAdapters,
  getHelpers,
  clearHelpers
}
