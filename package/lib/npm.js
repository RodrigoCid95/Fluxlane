const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

/**
 * En Windows `npm` es un `.cmd`, que `execFileSync` no puede lanzar sin un shell, y con un shell `cmd.exe` se come el
 * `^` de `express@^5.2.1`. Por eso se ejecuta el guion de npm con Node.
 */
function npmScript() {
  const { npm_execpath: execPath } = process.env
  // Al correr con `npm run` o `npx` ya viene la ruta; con pnpm o yarn apunta a otro programa y se ignora.
  if (execPath && path.basename(execPath) === 'npm-cli.js') return execPath
  const bundled = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  return fs.existsSync(bundled) ? bundled : undefined
}

module.exports = (args) => {
  const script = npmScript()
  const [command, commandArgs] = script ? [process.execPath, [script, ...args]] : ['npm', args]
  return execFileSync(command, commandArgs, { encoding: 'utf-8', cwd: process.cwd() })
}
