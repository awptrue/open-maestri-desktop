import { homedir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { resolveWorkspaceWorkingDirectory } from '../../src/main/paths'

afterEach(() => vi.unstubAllEnvs())

describe('diretorio inicial do workspace', () => {
  it('preserva o diretorio solicitado no portatil', () => {
    vi.stubEnv('PORTABLE_EXECUTABLE_DIR', 'D:/Downloads')

    expect(resolveWorkspaceWorkingDirectory('  D:/Projetos  ')).toBe('D:/Projetos')
  })

  it('usa home em vez da pasta temporaria de extracao no portatil', () => {
    vi.stubEnv('PORTABLE_EXECUTABLE_DIR', 'D:/Downloads')

    expect(resolveWorkspaceWorkingDirectory('  ')).toBe(homedir())
  })

  it('mantem o diretorio de lancamento fora do portatil', () => {
    vi.stubEnv('PORTABLE_EXECUTABLE_DIR', undefined)

    expect(resolveWorkspaceWorkingDirectory()).toBe(process.cwd())
  })
})
