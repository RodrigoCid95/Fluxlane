const fs = require('node:fs')
const path = require('node:path')
const { prompt } = require('inquirer').default

function getFlag(name) {
  const argList = process.argv
  const args = {}
  let a
  let opt
  let thisOpt
  let curOpt
  for (a = 0; a < argList.length; a++) {
    thisOpt = argList[a].trim()
    opt = thisOpt.replace(/^\-+/, '')
    if (opt === thisOpt) {
      if (curOpt) args[curOpt] = opt
      curOpt = null
    } else {
      curOpt = opt
      args[curOpt] = true
    }
  }
  return args[name]
}

module.exports = async (isDebugging = false) => {
  const packageJsonPath = process.env.npm_package_json || path.join(process.cwd(), 'package.json')
  process.env.npm_package_json = packageJsonPath
  if (!fs.existsSync(packageJsonPath)) {
    const { execFileSync } = require('node:child_process')
    execFileSync('npm', ['init', '-y'], { encoding: 'utf-8', cwd: process.cwd() })
  }
  const pkg = require(packageJsonPath)
  const { fxl = {} } = pkg
  let {
    omitAuto,
    boot,
    resources = [],
    loader = {},
    mods = [],
    outDir,
    singleProcess,
    typecheck
  } = fxl
  const typeFlag = getFlag('mods') || getFlag('m')
  if (typeof typeFlag === 'string') {
    const typeFiltered = typeFlag.split(',').filter(s => ['http', 'sockets', 'workers', 'cli'].includes(s))
    if (typeFiltered.length > 0) {
      mods = typeFiltered
    }
  }
  const bootFlag = getFlag('boot') || getFlag('b')
  if (typeof bootFlag === 'string') {
    if (['manual', 'auto'].includes(bootFlag)) {
      boot = bootFlag
    }
  }
  // Sin terminal (CI, el hosting) no hay a quién preguntar.
  const interactive = Boolean(process.stdin.isTTY)
  const missing = [mods.length === 0 && 'mods', !boot && 'boot'].filter(Boolean)
  if (!interactive && missing.length > 0) {
    console.error(`Falta ${missing.map(name => `"fxl.${name}"`).join(' y ')} en package.json (mods: http, sockets, workers, cli; boot: auto o manual).`)
    process.exit(1)
  }
  if (mods.length === 0) {
    const { modsProject } = await prompt([
      {
        type: 'checkbox',
        name: 'modsProject',
        message: 'Selecciona que módulos quieres usar:',
        choices: [
          { name: 'HTTP', value: 'http' },
          { name: 'Sockets', value: 'sockets' },
          { name: 'Workers', value: 'workers' },
          { name: 'CLI', value: 'cli' },
        ],
        validate: (answer) => {
          if (answer.length < 1) {
            return 'Debes seleccionar al menos una opción.'
          }
          return true
        },
      },
    ])
    mods = modsProject
  }
  if (!boot) {
    const { bootProject } = await prompt([
      {
        type: 'list',
        name: 'bootProject',
        message: 'Selecciona un modo de inicio:',
        choices: [
          { name: 'Automático', value: 'auto' },
          { name: 'Manual', value: 'manual' }
        ],
      },
    ])
    boot = bootProject
  }
  const omitAutoFlag = getFlag('omit-auto') || getFlag('oa')
  if (typeof omitAutoFlag === 'boolean') {
    omitAuto = omitAutoFlag
  }
  if (omitAuto === undefined && !interactive) {
    omitAuto = false
  }
  if (omitAuto === undefined) {
    const { omitAutoProject } = await prompt([
      {
        type: 'list',
        name: 'omitAutoProject',
        message: 'Omitir la automatización del Framework:',
        choices: [
          { name: 'No', value: false },
          { name: 'Sí', value: true }
        ],
      },
    ])
    omitAuto = omitAutoProject
  }
  const singleProcessFlag = getFlag('single-process') || getFlag('sp')
  if (typeof singleProcessFlag === 'boolean') {
    singleProcess = singleProcessFlag
  }
  const outDirFlag = getFlag('out-dir') || getFlag('od')
  if (typeof outDirFlag === 'string') {
    outDir = path.resolve(process.cwd(), outDirFlag)
  }
  if (outDir === undefined) {
    outDir = path.resolve(process.cwd(), isDebugging ? '.debugger' : 'dist')
  } else {
    outDir = path.resolve(process.cwd(), outDir)
  }
  if (getFlag('typecheck') === true) {
    typecheck = true
  }
  const config = { mods, boot, resources, loader, omitAuto, outDir, singleProcess, typecheck }
  return config
}
