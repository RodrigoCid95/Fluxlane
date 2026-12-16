const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

/** esbuild quita los tipos sin comprobarlos: esto corre el `tsc` del proyecto y detiene la compilación si falla. */
module.exports = (cwd, log) => {
  let tsc
  try {
    const manifest = require.resolve('typescript/package.json', { paths: [cwd] })
    tsc = path.join(path.dirname(manifest), JSON.parse(fs.readFileSync(manifest, 'utf-8')).bin.tsc)
  } catch {
    console.error('La revisión de tipos necesita TypeScript. Ejecuta: npm i -D typescript')
    process.exit(1)
  }
  log('Revisando tipos')
  const { status } = spawnSync(process.execPath, [tsc, '--noEmit', '--project', cwd], { cwd, stdio: 'inherit' })
  if (status !== 0) {
    console.error('\nLa revisión de tipos falló: no se compiló.')
    process.exit(1)
  }
}
