import '.'

declare global {
  namespace FXLCli {
    type FieldType = 'string' | 'number' | 'boolean'

    interface FieldSpec {
      type: FieldType
      enum?: readonly (string | number)[]
      pattern?: string | RegExp
      required?: boolean
      default?: string | number | boolean
      alias?: string
      description?: string
      array?: boolean
    }

    type Schema = Record<string, FieldSpec>

    interface RawArgs {
      arguments: string[]
      [flag: string]: string | boolean | string[] | undefined
    }

    type _Base<F> =
      F extends { enum: readonly (infer E)[] } ? E :
      F extends { type: 'boolean' } ? boolean :
      F extends { type: 'number' } ? number :
      F extends { type: 'string' } ? string :
      unknown

    type _Field<F> = F extends { array: true } ? _Base<F>[] : _Base<F>

    type Args<S extends Schema> = { arguments: string[] } & {
      [K in keyof S]:
        S[K] extends { required: true } ? _Field<S[K]> :
        S[K] extends { type: 'boolean' } ? boolean :
        _Field<S[K]> | undefined
    }
  }

  function CommandGroup(name: string, description?: string):
    <T extends new (...args: any[]) => {}>(constructor: T) => void
  function Command(name: string, schema?: FXLCli.Schema, description?: string):
    (target: Object, propertyKey: string, descriptor?: any) => any
}

export { }
