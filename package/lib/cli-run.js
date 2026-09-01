const fs = require('node:fs')
const path = require('node:path')
const { fork } = require('node:child_process')

module.exports = async (config, args, log) => {
  const cwd = process.env.PWD || process.cwd()
  if (!config.mods.includes('cli')) {
    console.error('El módulo "cli" no está activado. Agrégalo a fxl.mods en package.json.')
    process.exit(1)
  }
  // 1) reutiliza el build del watch (.debugger) si el server está corriendo; luego dist; si no, compila
  const candidates = [
    path.join(cwd, '.debugger', 'cli.js'),
    path.join(config.outDir, 'cli.js')
  ]
  let entry = candidates.find(p => fs.existsSync(p))
  if (!entry) {
    const { buildSync } = require('esbuild')
    const generate = require('./generate')
    const outDir = path.join(cwd, '.debugger')
    const { modules, plugins } = generate({ ...config, isRelease: false, outDir })
    for (const { input, inject, outfile, external, alias, define } of modules) {
      buildSync({
        alias, entryPoints: [input], bundle: true, inject, outfile,
        target: 'node18', format: 'cjs', platform: 'node',
        external, absWorkingDir: cwd, loader: config.loader, plugins, define
      })
    }
    entry = path.join(outDir, 'cli.js')
  }
  const child = fork(entry, args, { stdio: 'inherit' })
  child.on('exit', code => process.exit(code ?? 0))
}
