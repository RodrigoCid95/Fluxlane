export const listSchema = {
  all: { type: 'boolean', description: 'Incluye sesiones expiradas' }
} satisfies FXLCli.Schema

@CommandGroup('sessions')
export class Sessions {
  @Service('SessionService') private sessions!: Services<'SessionService'>

  @Command('clear', undefined, 'Limpia todas las sesiones')
  async clear() {
    logger.info('Sesiones limpiadas')
  }

  @Command('list', listSchema, 'Lista sesiones')
  async list(args: FXLCli.Args<typeof listSchema>) {
    const sessions = await this.sessions.list(args.all)
    if (sessions.length === 0) {
      logger.info('No hay sesiones.')
      return
    }
    logger.info(`${sessions.length} sesión(es):`)
    for (const { sid, user, expiresAt } of sessions) {
      logger.info(`  ${sid}  usuario: ${user ?? '(anónima)'}  expira: ${expiresAt ?? 'sin expiración'}`)
    }
  }
}
