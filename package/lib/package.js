const fs = require('node:fs')
const path = require('node:path')
const build = require('./build')
const { zipDirectory } = require('./zip')

/** Compila en una carpeta vacía, para no arrastrar restos de `dist/`, y la comprime en `<nombre>-<versión>.zip`. */
module.exports = (config, log) => {
  const cwd = process.cwd()
  const { name = 'fxl-server', version = '1.0.0' } = require(process.env.npm_package_json)
  const file = path.join(cwd, `${name.replace(/^@/, '').replace(/[\\/]/g, '-')}-${version}.zip`)
  // Dentro del proyecto, para que las rutas de los source maps sean las de siempre.
  const staging = fs.mkdtempSync(path.join(cwd, '.fxl-package-'))
  const clean = () => fs.rmSync(staging, { recursive: true, force: true })
  // La compilación puede terminar el proceso (errores de tipos): la carpeta se borra igual.
  process.once('exit', clean)
  build({ ...config, outDir: staging }, log)
  const { files, bytes } = zipDirectory(staging, file)
  clean()
  process.stdout.write('\n')
  log(`Empaquetado: ${path.basename(file)} (${files} archivos, ${Math.ceil(bytes / 1024)} KB)\n`)
}
