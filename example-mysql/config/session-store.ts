import session from 'express-session'
import type { Pool, RowDataPacket } from 'mysql2/promise'

const DAY_MS = 86400000

/** Sesiones en la tabla `sessions` (ver `migrations/`). Las vencidas no se leen; las borra `db purge`. */
export class MySQLSessionStore extends session.Store {
  constructor(private readonly pool: Pool) {
    super()
  }

  get(sid: string, callback: (err: any, data?: session.SessionData | null) => void): void {
    this.pool
      .query<RowDataPacket[]>('SELECT data FROM sessions WHERE sid = ? AND expires > ?', [sid, Date.now()])
      .then(([rows]) => callback(null, rows[0] ? JSON.parse(rows[0].data) : null), callback)
  }

  set(sid: string, data: session.SessionData, callback?: (err?: any) => void): void {
    this.run('REPLACE INTO sessions (sid, expires, data) VALUES (?, ?, ?)', [sid, this.expires(data), JSON.stringify(data)], callback)
  }

  touch(sid: string, data: session.SessionData, callback?: (err?: any) => void): void {
    this.run('UPDATE sessions SET expires = ? WHERE sid = ?', [this.expires(data), sid], callback)
  }

  destroy(sid: string, callback?: (err?: any) => void): void {
    this.run('DELETE FROM sessions WHERE sid = ?', [sid], callback)
  }

  private expires(data: session.SessionData) {
    return data.cookie?.expires ? new Date(data.cookie.expires).getTime() : Date.now() + DAY_MS
  }

  private run(sql: string, values: unknown[], callback?: (err?: any) => void) {
    this.pool.query(sql, values).then(() => callback?.(), error => callback?.(error))
  }
}
