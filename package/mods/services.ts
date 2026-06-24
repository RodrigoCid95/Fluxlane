import * as servicesModule from 'services'
import getConfig from './configs'
import getLib from './libs'

declare const getConfigs: any
declare const clearConfigs: any
declare const getLibraries: any
declare const clearLibraries: any

const instances = {}

function injectGetter(target: any, propertyKey: string, getValue: () => any) {
  Object.defineProperty(target, propertyKey, {
    get: getValue,
    configurable: true
  })
}

const keys = Object.keys(servicesModule)
const values = Object
  .values<any>(servicesModule)
  .map(Service => {
    if (Service.prototype) {
      const configs = getConfigs(Service)
      const eConfigs = Object.entries<string>(configs)
      clearConfigs(Service)
      const libraries = getLibraries(Service)
      const eLibraries = Object.entries<string>(libraries)
      clearLibraries(Service)
      const service = new Service()
      if (eConfigs.length > 0) {
        for (const [propertyKey, name] of eConfigs) {
          injectGetter(service, propertyKey, () => getConfig(name))
        }
      }
      if (eLibraries.length > 0) {
        for (const [propertyKey, name] of eLibraries) {
          injectGetter(service, propertyKey, () => getLib(name))
        }
      }
      return service
    }
    return null
  })
for (let i = 0; i < keys.length; i++) {
  Object.defineProperty(instances, keys[i], { value: values[i], writable: false })
}
export default (name: string) => instances[name]
