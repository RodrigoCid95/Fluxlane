import { parseArgv, validateArgs } from './cli.js'
import { logger } from './logger.js'
import { serializeError } from './errors.js'
import { emitShutdown } from './lifecycle.js'

function printHelp(registry) {
  console.log('\nComandos disponibles:\n')
  for (const group of Object.keys(registry)) {
    for (const name of Object.keys(registry[group].commands)) {
      const { description } = registry[group].commands[name]
      console.log(`  ${group} ${name}${description ? '  —  ' + description : ''}`)
    }
  }
  console.log('')
}

/** Cierra lo que abrieron las bibliotecas (`onShutdown`) antes de salir, sin quedarse colgado por un hook. */
async function finish(code) {
  setTimeout(() => process.exit(code), 10000).unref()
  await emitShutdown()
  process.exit(code)
}

async function runCli(argv) {
  const registry = require('./modules/cli').default
  const [group, command, ...rest] = argv
  if (!group || group === 'help' || group === '--help' || group === '-h') {
    printHelp(registry)
    process.exit(0)
  }
  const grp = registry[group]
  if (!grp) { logger.error(`El grupo de comandos "${group}" no existe.`); process.exit(1) }
  const cmd = command && grp.commands[command]
  if (!cmd) { logger.error(`El comando "${`${group} ${command || ''}`.trim()}" no existe.`); process.exit(1) }
  try {
    require('./modules/configs')
    await require('./modules/adapters').ready
    let args = parseArgv(rest, cmd.schema)
    if (cmd.schema) args = validateArgs(args, cmd.schema)
    await cmd.handler(args)
  } catch (error) {
    const { message, details } = serializeError(error)
    logger.error(message)
    if (details) logger.error(JSON.stringify(details, null, 2))
    return finish(1)
  }
  await finish(0)
}

export { runCli }
