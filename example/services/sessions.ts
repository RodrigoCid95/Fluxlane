import type { Database } from 'sqlite3'

export interface SessionInfo {
  sid: string
  user?: string
  expiresAt: string | null
}

interface SessionRow {
  sid: string
  expires: number | null
  data: string
}

export class SessionService {
  @Library('Database') private database!: Database

  list(includeExpired = false): Promise<SessionInfo[]> {
    return new Promise((resolve, reject) => {
      const query = includeExpired
        ? 'SELECT sid, expires, data FROM "sessions"'
        : 'SELECT sid, expires, data FROM "sessions" WHERE expires IS NULL OR expires >= ?'
      this.database.all<SessionRow>(query, includeExpired ? [] : [Date.now()], (err, rows) => {
        if (err) return reject(err)
        resolve(rows.map(({ sid, expires, data }) => {
          let user: string | undefined
          try {
            user = JSON.parse(data).user?.user_name
          } catch { }
          return { sid, user, expiresAt: expires ? new Date(expires).toISOString() : null }
        }))
      })
    })
  }
}
