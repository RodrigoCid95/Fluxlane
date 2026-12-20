import * as adaptersModule from 'adapters'

const instances = {}
const pending: Promise<void>[] = []

function isClass(value: any) {
  return typeof value === 'function' && /^class\s/.test(Function.prototype.toString.call(value))
}

for (const [key, lib] of Object.entries<any>(adaptersModule)) {
  let value = lib
  if (typeof lib === 'function') {
    value = isClass(lib) ? new lib() : lib()
  }
  if (value && typeof value.then === 'function') {
    pending.push(value.then((resolved: any) => {
      Object.defineProperty(instances, key, { value: resolved, writable: false })
    }))
  } else {
    Object.defineProperty(instances, key, { value, writable: false })
  }
}

// Si una biblioteca falla, la app no arranca.
const ready = Promise.all(pending).catch(err => {
  console.error(err)
  process.exit(1)
})

export default (name: string) => instances[name]
export { ready }
