async function runValidation(validator, data) {
  // Zod: schema.safeParse(data)
  if (validator && typeof validator.safeParse === 'function') {
    const r = validator.safeParse(data)
    return r.success ? { ok: true, data: r.data } : { ok: false, details: r.error?.issues ?? r.error }
  }
  // Joi (sync) / Yup (throws): schema.validate(data)
  if (validator && typeof validator.validate === 'function') {
    try {
      const r = await validator.validate(data, { abortEarly: false })
      if (r && r.error) return { ok: false, details: r.error.details ?? r.error } // Joi
      return { ok: true, data: (r && r.value !== undefined) ? r.value : data }
    } catch (e) {
      return { ok: false, details: e.errors ?? e.message } // Yup
    }
  }
  // Función propia: (data) => true | false | errores | Promise<...>
  if (typeof validator === 'function') {
    const r = await validator(data)
    if (r === true || r === undefined) return { ok: true, data }
    if (r === false) return { ok: false, details: 'Datos inválidos' }
    return { ok: false, details: r }
  }
  return { ok: true, data }
}

export { runValidation }
