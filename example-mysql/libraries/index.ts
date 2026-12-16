export function db() {
  const { pool } = getConfig('database')
  healthCheck('db', () => pool.query('SELECT 1'))
  return pool
}
