import sqlite3 from 'sqlite3'
import session from 'express-session'
import sessionsQuery from './sessions.sql'

const DAY_MS = 86400000

export class SQLiteSessionStore extends session.Store {
  #db: sqlite3.Database

  constructor(dbPath: string) {
    super()
    this.#db = new sqlite3.Database(dbPath)
    this.#db.run(sessionsQuery)
    onShutdown(() => new Promise<void>(resolve => this.#db.close(() => resolve())))
  }

  get(sid: string, callback: (err: any, session?: session.SessionData | null) => void): void {
    this.#db.get<{ data: string; expires: number | null }>(
      'SELECT data, expires FROM "sessions" WHERE sid = ?',
      [sid],
      (err, row) => {
        if (err) return callback(err)
        if (!row) return callback(null, null)
        if (row.expires !== null && row.expires < Date.now()) {
          this.destroy(sid, () => { })
          return callback(null, null)
        }
        try {
          callback(null, JSON.parse(row.data))
        } catch (parseError) {
          callback(parseError)
        }
      }
    )
  }

  set(sid: string, sessionData: session.SessionData, callback?: (err?: any) => void): void {
    const expires = sessionData.cookie?.expires ? new Date(sessionData.cookie.expires).getTime() : Date.now() + DAY_MS
    this.#db.run(
      'INSERT INTO "sessions" (sid, expires, data) VALUES (?, ?, ?) ON CONFLICT(sid) DO UPDATE SET expires = excluded.expires, data = excluded.data',
      [sid, expires, JSON.stringify(sessionData)],
      (err) => callback?.(err ?? undefined)
    )
  }

  destroy(sid: string, callback?: (err?: any) => void): void {
    this.#db.run('DELETE FROM "sessions" WHERE sid = ?', [sid], (err) => callback?.(err ?? undefined))
  }

  touch(sid: string, sessionData: session.SessionData, callback?: () => void): void {
    const expires = sessionData.cookie?.expires ? new Date(sessionData.cookie.expires).getTime() : Date.now() + DAY_MS
    this.#db.run('UPDATE "sessions" SET expires = ? WHERE sid = ?', [expires, sid], () => callback?.())
  }
}
