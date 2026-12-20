import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import sessions from '../../migrations/001_sessions.sql'

// En orden. Una sentencia por archivo: MySQL no deshace un cambio de esquema a medias.
const migrations: [name: string, sql: string][] = [['001_sessions', sessions]]

@CommandGroup('db')
export class Database {
  @Adapter('db') private pool: Pool

  @Command('migrate', undefined, 'Aplica las migraciones pendientes')
  async migrate() {
    const connection = await this.pool.getConnection()
    try {
      // Dos despliegues a la vez no deben aplicar lo mismo.
      const [[lock]] = await connection.query<RowDataPacket[]>("SELECT GET_LOCK('migrate', 30) AS ok")
      if (Number(lock.ok) !== 1) throw new Error('Otra migración está en curso')
      await connection.query('CREATE TABLE IF NOT EXISTS migrations (name VARCHAR(190) PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)')
      const [rows] = await connection.query<RowDataPacket[]>('SELECT name FROM migrations')
      const applied = new Set(rows.map(row => row.name))
      const pending = migrations.filter(([name]) => !applied.has(name))
      for (const [name, sql] of pending) {
        await connection.query(sql)
        await connection.query('INSERT INTO migrations (name) VALUES (?)', [name])
        logger.info(`Aplicada: ${name}`)
      }
      if (pending.length === 0) logger.info('No hay migraciones pendientes.')
    } finally {
      await connection.query("SELECT RELEASE_LOCK('migrate')")
      connection.release()
    }
  }

  @Command('purge', undefined, 'Borra las sesiones vencidas (para el cron)')
  async purge() {
    const [result] = await this.pool.query<ResultSetHeader>('DELETE FROM sessions WHERE expires <= ?', [Date.now()])
    logger.info(`Sesiones vencidas borradas: ${result.affectedRows}`)
  }
}
