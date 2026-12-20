import * as servicesModule from 'services'
import getConfig from './configs'
import getAdapter from './adapters'
import getHelper from './helpers'

declare const getConfigs: any
declare const clearConfigs: any
declare const getAdapters: any
declare const clearAdapters: any
declare const getHelpers: any
declare const clearHelpers: any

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
      const adapters = getAdapters(Service)
      const eAdapters = Object.entries<string>(adapters)
      clearAdapters(Service)
      const helpers = getHelpers(Service)
      const eHelpers = Object.entries<string>(helpers)
      clearHelpers(Service)
      const service = new Service()
      if (eConfigs.length > 0) {
        for (const [propertyKey, name] of eConfigs) {
          injectGetter(service, propertyKey, () => getConfig(name))
        }
      }
      if (eAdapters.length > 0) {
        for (const [propertyKey, name] of eAdapters) {
          injectGetter(service, propertyKey, () => getAdapter(name))
        }
      }
      if (eHelpers.length > 0) {
        for (const [propertyKey, name] of eHelpers) {
          injectGetter(service, propertyKey, () => getHelper(name))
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
