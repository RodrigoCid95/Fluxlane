import { describe, it, expect, vi, afterEach } from 'vitest'
import { logger } from '../injects/logger.js'

afterEach(() => {
  vi.restoreAllMocks()
  logger.setLevel('debug')
})

describe('logger', () => {
  it('setLevel filtra los niveles por debajo del umbral', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    logger.setLevel('warn')
    logger.info('no debe salir')
    expect(log).not.toHaveBeenCalled()
    logger.error('sí sale')
    expect(err).toHaveBeenCalled()
  })
})
