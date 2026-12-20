import * as cliControllers from 'cli'
import getConfig from './configs'
import getAdapter from './adapters'
import getHelper from './helpers'
import getService from './services'

declare const getConfigs: any
declare const clearConfigs: any
declare const getAdapters: any
declare const clearAdapters: any
declare const getHelpers: any
declare const clearHelpers: any
declare const getServices: any
declare const clearServices: any

function injectGetter(target: any, propertyKey: string, getValue: () => any) {
  Object.defineProperty(target, propertyKey, { get: getValue, configurable: true })
}

const registry: any = {}

for (const Controller of Object.values<any>(cliControllers)) {
  if (!Controller.prototype) continue
  let group = Controller.name
  let groupDescription: string | undefined
  if (Controller.$commandGroup) {
    group = Controller.$commandGroup.name
    groupDescription = Controller.$commandGroup.description
    delete Controller.$commandGroup
  }
  let commands: any[] = []
  if (Controller.prototype.$commands) {
    commands = Controller.prototype.$commands
    delete Controller.prototype.$commands
  }
  const configs = getConfigs(Controller); const eConfigs = Object.entries<string>(configs); clearConfigs(Controller)
  const adapters = getAdapters(Controller); const eAdapters = Object.entries<string>(adapters); clearAdapters(Controller)
  const helpers = getHelpers(Controller); const eHelpers = Object.entries<string>(helpers); clearHelpers(Controller)
  const services = getServices(Controller); const eServices = Object.entries<string>(services); clearServices(Controller)
  const instance = new Controller()
  for (const [pk, name] of eConfigs) injectGetter(instance, pk, () => getConfig(name))
  for (const [pk, name] of eAdapters) injectGetter(instance, pk, () => getAdapter(name))
  for (const [pk, name] of eHelpers) injectGetter(instance, pk, () => getHelper(name))
  for (const [pk, name] of eServices) injectGetter(instance, pk, () => getService(name))

  if (!registry[group]) registry[group] = { description: groupDescription, commands: {} }
  for (const { name, propertyKey, schema, description } of commands) {
    registry[group].commands[name] = {
      handler: instance[propertyKey].bind(instance),
      schema,
      description
    }
  }
}

export default registry
