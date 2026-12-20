import * as helpersModule from 'helpers'

const instances = {}

function isClass(value: any) {
  return typeof value === 'function' && /^class\s/.test(Function.prototype.toString.call(value))
}

// Las funciones y los valores se comparten tal cual. Solo las clases se instancian, una vez.
for (const [key, helper] of Object.entries<any>(helpersModule)) {
  Object.defineProperty(instances, key, { value: isClass(helper) ? new helper() : helper, writable: false })
}

export default (name: string) => instances[name]
