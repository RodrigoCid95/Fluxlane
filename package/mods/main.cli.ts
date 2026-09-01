declare const runCli: (argv: string[]) => Promise<void>
runCli(process.argv.slice(2))
