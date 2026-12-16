const fs = require('node:fs')
const path = require('node:path')
const { buildSync } = require('esbuild')
const generate = require('./generate')
const typecheckProject = require('./typecheck')

module.exports = ({ mods, boot, resources = [], loader, outDir, omitAuto, singleProcess, typecheck }, log) => {
  const { PWD = process.cwd() } = process.env
  if (typecheck) typecheckProject(PWD, log)
  const { modules, plugins } = generate({ mods, boot, isRelease: true, outDir, omitAuto, singleProcess })
  for (const { name, input, inject, outfile, external, alias, define } of modules) {
    log(`Compilando: ${name}`)
    buildSync({
      alias,
      entryPoints: [input],
      bundle: true,
      inject,
      outfile,
      target: 'node22',
      format: 'cjs',
      platform: 'node',
      sourcemap: true,
      color: true,
      external,
      absWorkingDir: PWD,
      loader,
      plugins,
      treeShaking: true,
      define
    })
  }
  for (const resource of resources) {
    fs.cpSync(path.join(PWD, resource), path.join(outDir, resource), { recursive: true, force: true })
  }
  if (!omitAuto) {
    const pkg = require(process.env.npm_package_json)
    const packageName = pkg.name || 'fxl-server'
    const main = 'main.js'
    const bin = {
      [packageName]: 'main.js'
    }
    const version = pkg.version || '1.0.0'
    const description = pkg.description || ''
    const scripts = {
      start: `node .`
    }
    const license = pkg.license || 'ISC'
    const newPackage = {
      ...pkg,
      name: packageName,
      main,
      bin,
      version,
      description,
      scripts,
      license
    }
    if (newPackage.devDependencies) {
      delete newPackage.devDependencies
    }
    if (newPackage.fxl) {
      delete newPackage.fxl
    }
    fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify(newPackage, null, '\t'), 'utf-8')
  }
  log('Compilado!')
}
