// Los helpers son la capa más baja: no pueden depender por inyección de nada que los use a ellos. Estos decoradores
// existen solo para fallar con un mensaje claro cuando alguien los usa dentro de `helpers/`.
function forbid(name, reason) {
  return function () {
    throw new Error(`Los helpers no pueden usar @${name}: ${reason}`)
  }
}

const upper = 'dependerían de capas que a su vez los usan. Si necesitas esa lógica, escríbela en un servicio.'

const Adapter = forbid('Adapter', upper)
const Service = forbid('Service', upper)
const Helper = forbid('Helper', 'un helper usa otros con import normal dentro de helpers/.')
const Config = forbid('Config', 'lee la configuración con getConfig().')

export { Adapter, Service, Helper, Config }
