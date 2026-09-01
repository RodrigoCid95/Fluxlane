const fs = require('node:fs')
const path = require('node:path')

module.exports = ({ mods, boot, isRelease, outDir, omitAuto, singleProcess }, watch = undefined) => {
  const { PWD = process.cwd() } = process.env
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
      name: 'Libraries module',
      input: path.join(modsPath, 'libs.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'libs.js'),
      alias: { 'libs': path.join(PWD, 'libraries') },
      ext: ['./configs'],
    },
    {
      name: 'Services module',
      input: path.join(modsPath, 'services.ts'),
      inject: [
        path.join(injectables, 'configs.js'),
        path.join(injectables, 'services.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: {
        IS_RELEASE: isRelease ? 'true' : 'false'
      },
      outfile: path.join(dist, 'modules', 'services.js'),
      alias: { 'services': path.join(PWD, 'services') },
      ext: ['./configs', './libs'],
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
      ext: ['./configs', './libs', './services'],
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
      ext: ['./configs', './libs', './services'],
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
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js'),
        path.join(injectables, 'validation.js')
      ],
      outfile: path.join(dist, 'modules', 'workers.js'),
      alias: { 'workers': path.join(PWD, 'controllers', 'workers') },
      ext: ['./configs', './libs', './services'],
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
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: { IS_RELEASE: isRelease ? 'true' : 'false' },
      outfile: path.join(dist, 'modules', 'cli.js'),
      alias: { 'cli': path.join(PWD, 'controllers', 'cli') },
      ext: ['./configs', './libs', './services']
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
  if (mods.includes('cli')) {
    modules.push({
      name: 'CLI Boot',
      input: path.join(modsPath, 'main.cli.ts'),
      inject: [
        path.join(injectables, 'main.cli.js'),
        path.join(injectables, 'cli.js'),
        path.join(injectables, 'errors.js'),
        path.join(injectables, 'logger.js'),
        path.join(injectables, 'lifecycle.js')
      ],
      define: { IS_RELEASE: isRelease ? 'true' : 'false' },
      outfile: path.join(dist, 'cli.js'),
      ext: ['./modules/*']
    })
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
