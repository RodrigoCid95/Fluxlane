import session from 'express-session'
import mysql from 'mysql2/promise'
import { MySQLSessionStore } from './session-store'

export const REQUIRED_ENV = ['DATABASE_URL', 'SESSION_SECRET']

// Un pool por proceso. No conecta hasta la primera consulta.
const pool = mysql.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 5 })

// Se registra antes que nada, así que es lo último que se cierra: las peticiones en curso aún pueden usarlo.
onShutdown(() => pool.end())

export const database = { pool }

export const HTTP: FXLHTTP.Config = {
  accessLog: true,
  health: true,
  events: {
    // Detrás del proxy del hosting, para que la cookie segura funcione.
    beforeConfig: app => { app.set('trust proxy', 1) }
  },
  middlewares: [
    session({
      secret: env('SESSION_SECRET', ''),
      resave: false,
      saveUninitialized: false,
      cookie: { maxAge: 86400000, sameSite: 'lax', secure: 'auto' },
      store: new MySQLSessionStore(pool)
    })
  ]
}
