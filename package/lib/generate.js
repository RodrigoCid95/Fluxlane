const fs = require('node:fs')
const path = require('node:path')
const { buildSync } = require('esbuild')

/**
 * Los decoradores de Fluxlane son los de `experimentalDecorators`: sin la opción la app compila y falla al arrancar.
 * Se compila un decorador en un archivo temporal del proyecto, para que esbuild aplique su tsconfig (con `extends`
 * y comentarios) igual que en la compilación real.
 */
function assertDecorators(cwd) {
  const dir = fs.mkdtempSync(path.join(cwd, '.fxl-probe-'))
  let text
  try {
    const file = path.join(dir, 'probe.ts')
    fs.writeFileSync(file, 'function d() {}\nexport class C { @d m() {} }\n')
    text = buildSync({
      entryPoints: [file],
      absWorkingDir: cwd,
      bundle: true,
      write: false,
      format: 'cjs',
      logLevel: 'silent'
    }).outputFiles[0].text
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  if (!text.includes('__decorateClass')) {
    console.error('Fluxlane necesita "experimentalDecorators": true en compilerOptions de tsconfig.json.')
    process.exit(1)
  }
}

module.exports = ({ mods, boot, isRelease, outDir, omitAuto, singleProcess }, watch = undefined) => {
  const PWD = process.cwd()
  assertDecorators(PWD)
  const injectables = path.resolve(__dirname, '..', 'injects')
  const modsPath = path.resolve(__dirname, '..', 'mods')
  const dist = path.join(outDir)
  const modules = [
    {
      name: 'Configurations module',
      input: path.join(modsPath, 'configs.ts'),
      inject: [
        path.join(injectables, 'flags.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'configs.js'),
      alias: { 'config': path.join(PWD, 'config') },
    },
    {
      name: 'Helpers module',
      input: path.join(modsPath, 'helpers.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'helper-guards.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'helpers.js'),
      alias: { 'helpers': path.join(PWD, 'helpers') },
      ext: ['./configs'],
    },
    {
      name: 'Adapters module',
      input: path.join(modsPath, 'adapters.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'get-helper.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'adapters.js'),
      alias: { 'adapters': path.join(PWD, 'adapters') },
      ext: ['./configs', './helpers'],
    },
    {
      name: 'Services module',
      input: path.join(modsPath, 'services.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'services.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'services.js'),
      alias: { 'services': path.join(PWD, 'services') },
      ext: ['./configs', './helpers', './adapters'],
    }
  ]
  if (mods.includes('http')) {
    modules.push({
      name: 'HTTP Controllers module',
      input: path.join(modsPath, 'http.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'controllers.js'),
        path.join(injectables, 'controllers.http.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js'),
        path.join(injectables, 'validation.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'http.js'),
      alias: { 'http': path.join(PWD, 'controllers', 'http') },
      ext: ['./configs', './helpers', './adapters', './services'],
    })
  }
  if (mods.includes('sockets')) {
    modules.push({
      name: 'Sockets Controllers module',
      input: path.join(modsPath, 'sockets.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'middlewares.js'),
        path.join(injectables, 'controllers.js'),
        path.join(injectables, 'controllers.sockets.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js'),
        path.join(injectables, 'validation.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'sockets.js'),
      alias: { 'sockets': path.join(PWD, 'controllers', 'sockets') },
      ext: ['./configs', './helpers', './adapters', './services'],
    })
  }
  if (mods.includes('workers')) {
    modules.push({
      name: 'Workers module',
      input: path.join(modsPath, 'workers.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'middlewares.js'),
        path.join(injectables, 'controllers.js'),
        path.join(injectables, 'controllers.workers.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js'),
        path.join(injectables, 'validation.js')
      ],
      outfile: path.join(dist, 'modules', 'workers.js'),
      alias: { 'workers': path.join(PWD, 'controllers', 'workers') },
      ext: ['./configs', './helpers', './adapters', './services'],
      define: {
        SINGLE_PROCESS: singleProcess ? 'true' : 'false',
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
    })
  }
  if (mods.includes('cli')) {
    modules.push({
      name: 'CLI module',
      input: path.join(modsPath, 'cli.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'controllers.js'),
        path.join(injectables, 'cli.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: { IS_RELEASE: isRelease ? 'true' : 'false' },
      outfile: path.join(dist, 'modules', 'cli.js'),
      alias: { 'cli': path.join(PWD, 'controllers', 'cli') },
      ext: ['./configs', './helpers', './adapters', './services']
    })
  }
  modules.push({
    name: 'Boot',
    input: boot === 'manual' ? path.join(PWD, 'main.ts') : path.join(modsPath, 'main.ts'),
    inject: [
      path.join(injectables, 'main.configs.js'),
      path.join(injectables, 'main.http.js'),
      path.join(injectables, 'main.sockets.js'),
      path.join(injectables, 'main.workers.js'),
      path.join(injectables, 'env.js'),
      path.join(injectables, 'errors.js'),
      path.join(injectables, 'logger.js'),
      path.join(injectables, 'lifecycle.js')
    ],
    define: {
      BOOT: `"${boot}"`,
      IS_HTTP: mods.includes('http') ? 'true' : 'false',
      IS_SOCKETS: mods.includes('sockets') ? 'true' : 'false',
      IS_WORKERS: mods.includes('workers') ? 'true' : 'false',
      IS_HTTP_SOCKETS: mods.includes('http') && mods.includes('sockets') ? 'true' : 'false',
      IS_HTTP_SOCKETS_WORKERS: mods.includes('http') && mods.includes('sockets') && mods.includes('workers') ? 'true' : 'false',
      IS_RELEASE: isRelease ? 'true' : 'false',
      OMIT_AUTO: omitAuto ? 'true' : 'false',
      SINGLE_PROCESS: singleProcess ? 'true' : 'false'
    },
    outfile: path.join(dist, 'main.js'),
    ext: ['./modules/*']
  })
  if (mods.includes('http')) {
    modules.push({
      name: 'App (createApp)',
      input: path.join(modsPath, 'main.app.ts'),
      inject: [
        path.join(injectables, 'main.configs.js'),
        path.join(injectables, 'main.http.js'),
        path.join(injectables, 'main.workers.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_WORKERS: mods.includes('workers') ? 'true' : 'false',
        IS_RELEASE: isRelease ? 'true' : 'false',
        SINGLE_PROCESS: singleProcess ? 'true' : 'false'
      },
      outfile: path.join(dist, 'app.js'),
      ext: ['./modules/*']
    })
  }
  if (mods.includes('cli')) {
    modules.push({
      name: 'CLI Boot',
      input: path.join(modsPath, 'main.cli.ts'),
      inject: [
        path.join(injectables, 'main.cli.js'),
        path.join(injectables, 'cli.js'),
        path.join(injectables, 'env.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: { IS_RELEASE: isRelease ? 'true' : 'false' },
      outfile: path.join(dist, 'cli.js'),
      ext: ['./modules/*']
    })
  }
  // Un proyecto de la 1.x no tiene helpers/: se crea vacío para que el módulo compile.
  const helpersIndex = path.join(PWD, 'helpers', 'index.ts')
  if (!fs.existsSync(helpersIndex) && !fs.existsSync(path.join(PWD, 'helpers.ts'))) {
    fs.mkdirSync(path.dirname(helpersIndex), { recursive: true })
    fs.writeFileSync(helpersIndex, '', 'utf-8')
  }
  for (const { input } of modules) {
    if (!fs.existsSync(input)) {
      fs.mkdirSync(path.dirname(input), { recursive: true, force: true })
      fs.writeFileSync(input, '', 'utf-8')
    }
  }
  const { dependencies = { 'fluxlane': null }, devDependencies = { 'fluxlane': null } } = require(process.env.npm_package_json)
  const externalDeps = [...Object.keys(dependencies), ...Object.keys(devDependencies)]
  let plugins = []
  let pluginsPath = path.join(PWD, 'plugins.js')
  if (!fs.existsSync(pluginsPath)) {
    pluginsPath = path.join(PWD, 'plugins', 'index.js')
  }
  if (fs.existsSync(pluginsPath)) {
    const pluginsModule = require(pluginsPath)
    if (Array.isArray(pluginsModule)) {
      plugins = pluginsModule
    }
  }
  if (watch) {
    plugins.push({
      name: 'watching',
      setup(build) {
        build.onEnd(watch)
      }
    })
  }
  return {
    modules: modules.map(mod => {
      const external = [...externalDeps, ...(mod.ext || [])]
      mod.external = external
      if (mod.ext) {
        delete mod.ext
      }
      return mod
    }),
    plugins
  }
}
