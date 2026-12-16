import { describe, it, expect } from 'vitest'
import { parseEnv } from '../injects/env.js'

describe('parseEnv', () => {
  it('parsea claves, comillas, comentarios y vacíos', () => {
    const content = [
      '# comentario',
      'FOO=bar',
      'QUOTED="hola mundo"',
      'SINGLE=\'x\'',
      'URL=postgres://a:b@host:5432/db',
      'TOKEN=a=b',
      'EMPTY=',
      ''
    ].join('\n')
    expect(parseEnv(content)).toEqual({
      FOO: 'bar',
      QUOTED: 'hola mundo',
      SINGLE: 'x',
      URL: 'postgres://a:b@host:5432/db',
      TOKEN: 'a=b',
      EMPTY: ''
    })
  })
  it('ignora líneas sin =', () => {
    expect(parseEnv('solo_texto\nA=1')).toEqual({ A: '1' })
  })
})
