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

export {
  Config,
  Library,
  getConfigs,
  clearConfigs,
  getLibraries,
  clearLibraries
}
