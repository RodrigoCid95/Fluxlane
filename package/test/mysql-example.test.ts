import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { build, createFixture, start, type Files } from './helpers'

/** Compila y corre `example-mysql` contra una base de prueba, que se vacía. Sin `FXL_TEST_MYSQL_URL` se omite. */
const url = process.env.FXL_TEST_MYSQL_URL
const example = path.resolve(__dirname, '..', '..', 'example-mysql')

function sources(dir = ''): Files {
  const files: Files = {}
  for (const entry of fs.readdirSync(path.join(example, dir), { withFileTypes: true })) {
    if (['node_modules', 'dist', '.env'].includes(entry.name)) continue
    const name = dir ? `${dir}/${entry.name}` : entry.name
    if (entry.isDirectory()) Object.assign(files, sources(name))
    else files[name] = fs.readFileSync(path.join(example, name), 'utf-8')
  }
  return files
}

describe.skipIf(!url)('ejemplo con MySQL', () => {
  let dir: string
  let db: mysql.Connection

  const cli = (...args: string[]) => {
    const result = spawnSync(process.execPath, ['dist/cli.js', 'db', ...args], { cwd: dir, encoding: 'utf-8', timeout: 20000 })
    expect(result.status, result.stdout + result.stderr).toBe(0)
    return result.stdout
  }

  /** Conexiones que el servidor dio por perdidas: un proceso que sale sin cerrar su pool la aumenta. */
  const aborted = async () => {
    const [rows] = await db.query<mysql.RowDataPacket[]>("SHOW GLOBAL STATUS LIKE 'Aborted_clients'")
    return Number(rows[0].Value)
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    process.env.SESSION_SECRET = 'solo-para-pruebas'
    db = await mysql.createConnection(url!)
    await db.query('DROP TABLE IF EXISTS sessions, migrations')
    dir = createFixture(sources(), ['http', 'cli'])
    build(dir)
  }, 60000)

  afterAll(async () => {
    delete process.env.DATABASE_URL
    delete process.env.SESSION_SECRET
    await db?.end()
  })

  it('las migraciones se aplican una sola vez y la CLI cierra el pool', async () => {
    const before = await aborted()
    expect(cli('migrate')).toContain('Aplicada: 001_sessions')
    expect(cli('migrate')).toContain('No hay migraciones pendientes')
    await new Promise(r => setTimeout(r, 300))
    expect(await aborted()).toBe(before)
  }, 60000)

  it('la sesión vive en la base: sobrevive a un reinicio, y la purga borra solo las vencidas', async () => {
    let cookie = ''
    const visit = async (app: { url: string }) => {
      const res = await fetch(`${app.url}/`, { headers: { cookie } })
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
      return (await res.json() as { visits: number }).visits
    }

    let app = await start(dir)
    try {
      expect(await (await fetch(`${app.url}/health`)).json()).toEqual({ status: 'ok', checks: { db: 'ok' } })
      expect(await visit(app)).toBe(1)
      expect(await visit(app)).toBe(2)
    } finally { app.stop() }
    await app.exited

    app = await start(dir)
    try {
      expect(await visit(app)).toBe(3)
    } finally { app.stop() }

    await db.query("INSERT INTO sessions (sid, expires, data) VALUES ('vieja', 1, '{}')")
    expect(cli('purge')).toContain('Sesiones vencidas borradas: 1')
    const [rows] = await db.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS total FROM sessions')
    expect(rows[0].total).toBe(1)
  }, 60000)
})
