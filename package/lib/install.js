const fs = require('node:fs')
const path = require('node:path')
const { prompt } = require('inquirer').default
const npm = require('./npm')

const install = async (name, dev = false) => {
  const args = ['i', name]
  if (dev) {
    args.push('-D')
  }
  console.log(npm(args))
}
module.exports = async (config, log) => {
  const { mods = [], boot } = config
  const CWD = process.cwd()
  const configModulePath = path.join(CWD, 'config', 'index.ts')
  if (!fs.existsSync(configModulePath)) {
    const configModuleDir = path.dirname(configModulePath)
    fs.mkdirSync(configModuleDir, { recursive: true, force: true })
    fs.writeFileSync(configModulePath, '')
  }
  const helpersModulePath = path.join(CWD, 'helpers', 'index.ts')
  if (!fs.existsSync(helpersModulePath)) {
    const helpersModuleDir = path.dirname(helpersModulePath)
    fs.mkdirSync(helpersModuleDir, { recursive: true, force: true })
    fs.writeFileSync(helpersModulePath, '')
  }
  const adaptersModulePath = path.join(CWD, 'adapters', 'index.ts')
  if (!fs.existsSync(adaptersModulePath)) {
    const adaptersModuleDir = path.dirname(adaptersModulePath)
    fs.mkdirSync(adaptersModuleDir, { recursive: true, force: true })
    fs.writeFileSync(adaptersModulePath, '')
  }
  const servicesModulePath = path.join(CWD, 'services', 'index.ts')
  if (!fs.existsSync(servicesModulePath)) {
    const servicesModuleDir = path.dirname(servicesModulePath)
    fs.mkdirSync(servicesModuleDir, { recursive: true, force: true })
    fs.writeFileSync(servicesModulePath, '')
  }
  const isMultiController = mods.length > 1
  for (const mod of ['http', 'sockets', 'workers', 'cli']) {
    if (!mods.includes(mod)) continue
    const base = path.join(CWD, 'controllers', mod)
    // Un proyecto puede tener cualquiera de las dos formas: si existe una, no se crea nada.
    if (fs.existsSync(`${base}.ts`) || fs.existsSync(path.join(base, 'index.ts'))) continue
    const controllerPath = isMultiController ? path.join(base, 'index.ts') : `${base}.ts`
    fs.mkdirSync(path.dirname(controllerPath), { recursive: true })
    fs.writeFileSync(controllerPath, '')
  }
  if (boot === 'manual') {
    const mainPath = path.join(process.cwd(), 'main.ts')
    if (!fs.existsSync(mainPath)) {
      const mainDir = path.dirname(mainPath)
      fs.mkdirSync(mainDir, { recursive: true, force: true })
      fs.writeFileSync(mainPath, '')
    }
  }
  const declarationsPath = path.join(CWD, 'declarations.d.ts')
  if (!fs.existsSync(declarationsPath)) {
    fs.writeFileSync(declarationsPath, "import 'fluxlane'\nimport 'fluxlane/server'\nimport 'fluxlane/http'\nimport 'fluxlane/sockets'\nimport 'fluxlane/workers'\nimport 'fluxlane/cli'", { encoding: 'utf-8' })
  }
  const tsConfigPath = path.join(CWD, 'tsconfig.json')
  if (!fs.existsSync(tsConfigPath)) {
    fs.writeFileSync(tsConfigPath, JSON.stringify({
      "compilerOptions": {
        "declaration": true,
        "emitDeclarationOnly": true,
        "experimentalDecorators": true,
        "emitDecoratorMetadata": true,
        "target": "ES2022",
        "module": "ESNext",
        "moduleResolution": "Bundler",
        "sourceMap": true,
        "skipLibCheck": true,
        "strictNullChecks": true,
        "strictFunctionTypes": false,
        "strictPropertyInitialization": false,
        "esModuleInterop": true,
        "allowSyntheticDefaultImports": true,
        "paths": {
          "config": [
            "./config"
          ],
          "helpers": [
            "./helpers"
          ],
          "adapters": [
            "./adapters"
          ],
          "services": [
            "./services"
          ],
          "types": [
            "./types"
          ]
        }
      },
      "include": [
        "**/*.ts",
        "**/*.d.ts"
      ],
      "exclude": [
        "dist",
        "node_modules"
      ]
    }, null, '\t'))
  }
  const VSCodeConfigPath = path.join(CWD, '.vscode', 'settings.json')
  if (!fs.existsSync(VSCodeConfigPath) && process.stdin.isTTY) {
    const { yesNo } = await prompt([
      {
        type: 'list',
        name: 'yesNo',
        message: '¿Deseas agregar configuración de VSCode?',
        choices: [
          { name: 'Sí', value: true },
          { name: 'No', value: false },
        ],
        validate: () => true,
      },
    ])
    if (yesNo) {
      const VSCodeConfigDir = path.dirname(VSCodeConfigPath)
      if (!fs.existsSync(VSCodeConfigDir)) {
        fs.mkdirSync(VSCodeConfigDir, { recursive: true, force: true })
      }
      fs.writeFileSync(VSCodeConfigPath, JSON.stringify({
        "files.exclude": {
          "**/.debugger": true,
          "**/node_modules": true,
          "**/tsconfig.json": true,
          "**/package-lock.json": true,
          "**/declarations.d.ts": true,
        }
      }, null, '\t'))
    }
  }
  const package = require(process.env.npm_package_json)
  const { scripts = {}, dependencies = {}, devDependencies = {} } = package
  if (!scripts.start) {
    scripts.start = 'fxl start'
  }
  if (!scripts.build) {
    scripts.build = 'fxl build'
  }
  package.scripts = scripts
  if (config.outDir) {
    const lengthPWDSegments = (process.cwd())
      .split(path.sep)
      .length
    const outDirSegments = config.outDir.split(path.sep)
    outDirSegments.splice(0, lengthPWDSegments)
    config.outDir = path.join(...outDirSegments)
  }
  package.fxl = config
  const dependenciesList = Object.keys(dependencies)
  const devDependenciesList = Object.keys(devDependencies)
  fs.writeFileSync(process.env.npm_package_json, JSON.stringify(package, null, '\t'))
  if (mods.includes('http') && !dependenciesList.includes('express')) {
    log('Instalando ExpressJS ...')
    install('express@^5.2.1')
  }
  if (mods.includes('http') && !devDependenciesList.includes('@types/express')) {
    log('Instalando tipos de ExpressJS ...')
    install('@types/express@^5.0.6', true)
  }
  if (mods.includes('sockets') && !dependenciesList.includes('socket.io')) {
    log('Instalando Socket.IO ...')
    install('socket.io')
  }
  if (!devDependenciesList.includes('@types/node')) {
    log('Instalando @types/node ...')
    install('@types/node', true)
  }
  if (!devDependenciesList.includes('fluxlane')) {
    log('Instalando Fluxlane ...')
    install('fluxlane', true)
  }
  log('Fluxlane Framework!\n')
}
