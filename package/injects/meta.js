// Los middlewares de un método se guardan aparte de sus rutas: así da igual en qué orden
// se escriban los decoradores. TypeScript los aplica de abajo hacia arriba.

function getMeta(target, propertyKey) {
  if (!Object.prototype.hasOwnProperty.call(target, '$meta')) {
    target.$meta = new Map()
  }
  let meta = target.$meta.get(propertyKey)
  if (!meta) {
    meta = { before: [], validate: [], after: [] }
    target.$meta.set(propertyKey, meta)
  }
  return meta
}

/** Cadena de middlewares de un método, leída al registrar la ruta: la validación va al final de `before`. */
function methodMiddlewares(target, propertyKey) {
  return {
    get before() {
      const meta = getMeta(target, propertyKey)
      return [...meta.before, ...meta.validate]
    },
    get after() {
      return [...getMeta(target, propertyKey).after]
    }
  }
}

/** Un middleware declarado en un método sin ruta no se puede aplicar: se detiene el arranque. */
function assertRoutes(Controller) {
  const { $meta, $routes } = Controller.prototype
  if (!$meta) return
  const entries = Array.isArray($routes) ? $routes : Object.values($routes ?? {}).flatMap(route => Object.values(route))
  const routed = new Set(entries.map(entry => entry.propertyKey))
  for (const [propertyKey, meta] of $meta) {
    const declared = meta.before.length + meta.validate.length + meta.after.length
    if (declared > 0 && !routed.has(propertyKey)) {
      throw new Error(`"${Controller.name}.${String(propertyKey)}" tiene @Before, @After o @Validate pero ninguna ruta ni evento.`)
    }
  }
}

export { getMeta, methodMiddlewares, assertRoutes }
