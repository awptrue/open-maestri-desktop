import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TerminalNode } from '@renderer/canvas/TerminalNode'
import { createTerminalContent } from '@shared/models/node-content'

const terminalApi = vi.hoisted(() => ({
  create: vi.fn(async () => ({ running: true, initialChunk: '', seq: 0 })),
  input: vi.fn(async () => {}),
  setActive: vi.fn(async () => {}),
  resize: vi.fn(async () => {}),
  onData: vi.fn(() => () => {}),
  onExit: vi.fn(() => () => {}),
}))

vi.mock('@renderer/api', () => ({ api: { terminal: terminalApi } }))
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit() {} } }))
vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    textarea = document.createElement('textarea')
    cols = 80
    rows = 24
    keyHandler?: (event: KeyboardEvent) => boolean
    send?: (data: string) => void

    loadAddon() {}

    open(host: HTMLElement) {
      this.textarea.setAttribute('aria-label', 'Terminal input')
      host.append(this.textarea)
      this.textarea.addEventListener('keyup', (event) => {
        if (this.keyHandler?.(event) !== false && event.key === 'Tab') this.textarea.focus()
      })
      this.textarea.addEventListener('keydown', (event) => {
        if (this.keyHandler?.(event) === false) return
        if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
          event.preventDefault()
          this.send?.(event.shiftKey ? '\x1b[Z' : '\t')
        } else if (event.key === 'F6') {
          event.preventDefault()
          const modifiers = Number(event.shiftKey) + 2 * Number(event.altKey) + 4 * Number(event.ctrlKey) + 8 * Number(event.metaKey)
          this.send?.(modifiers ? `\x1b[17;${modifiers + 1}~` : '\x1b[17~')
        } else if (event.key.length === 1) {
          this.send?.(event.key)
        }
      })
    }

    attachCustomKeyEventHandler(handler: (event: KeyboardEvent) => boolean) { this.keyHandler = handler }
    onData(send: (data: string) => void) { this.send = send; return { dispose: () => {} } }
    dispose() { this.textarea.remove() }
  },
}))

const content = createTerminalContent('Shell', 'D:/qa/home')

function renderBetweenControls() {
  const user = userEvent.setup()
  render(
    <>
      <button type="button">Anterior</button>
      <TerminalNode content={content} active />
      <button type="button">Seguinte</button>
    </>,
  )
  return {
    user,
    before: screen.getByRole('button', { name: 'Anterior' }),
    after: screen.getByRole('button', { name: 'Seguinte' }),
    terminal: screen.getByRole('textbox', { name: 'Terminal input' }),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Terminal keyboard focus', () => {
  it('describes the escape and preserves regular Tab and Shift+Tab for the PTY', async () => {
    const { user, terminal } = renderBetweenControls()
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(terminal)
    expect(terminal.getAttribute('aria-keyshortcuts')).toBe('F6')
    expect(terminal.getAttribute('aria-describedby')).toBe(screen.getByText('Sair do terminal: F6, depois Tab').id)

    await user.tab()
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(terminal)
    expect(terminalApi.input.mock.calls).toEqual([
      [{ terminalId: content.id, data: '\t' }],
      [{ terminalId: content.id, data: '\x1b[Z' }],
    ])
  })

  it.each([false, true])('leaves in DOM order with Shift=%s without sending F6 or Tab to the PTY', async (shift) => {
    const { user, before, after, terminal } = renderBetweenControls()
    if (shift) await user.click(after)
    else await user.tab()
    await user.tab({ shift })
    expect(document.activeElement).toBe(terminal)

    await user.keyboard('{F6}')
    expect(document.activeElement).toBe(terminal)
    expect(screen.getByText(/Shift\+Tab volta/)).toBeTruthy()
    await user.tab({ shift })
    expect(document.activeElement).toBe(shift ? before : after)
    expect(terminalApi.input).not.toHaveBeenCalled()
    expect(terminalApi.setActive).not.toHaveBeenCalled()

    await user.tab({ shift: !shift })
    expect(document.activeElement).toBe(terminal)
    await user.tab()
    expect(document.activeElement).toBe(terminal)
    expect(terminalApi.input).toHaveBeenCalledExactlyOnceWith({ terminalId: content.id, data: '\t' })
  })

  it('cancels the one-shot escape after typing or losing focus', async () => {
    const { user, after, terminal } = renderBetweenControls()
    await user.click(terminal)
    await user.keyboard('{F6}x')
    await user.tab()
    expect(document.activeElement).toBe(terminal)
    expect(terminalApi.input.mock.calls).toEqual([
      [{ terminalId: content.id, data: 'x' }],
      [{ terminalId: content.id, data: '\t' }],
    ])

    terminalApi.input.mockClear()
    await user.keyboard('{F6}')
    await user.click(after)
    await user.tab({ shift: true })
    await user.tab()
    expect(document.activeElement).toBe(terminal)
    expect(terminalApi.input).toHaveBeenCalledExactlyOnceWith({ terminalId: content.id, data: '\t' })
  })

  it('prevents reserved F6 but leaves modified F6 with the terminal', async () => {
    const { user, terminal } = renderBetweenControls()
    await user.click(terminal)
    expect(fireEvent.keyDown(terminal, { key: 'F6', ctrlKey: true })).toBe(false)
    expect(terminalApi.input).toHaveBeenCalledExactlyOnceWith({ terminalId: content.id, data: '\x1b[17;5~' })
    expect(screen.getByText('Sair do terminal: F6, depois Tab')).toBeTruthy()
    terminalApi.input.mockClear()

    expect(fireEvent.keyDown(terminal, { key: 'F6' })).toBe(false)
    expect(fireEvent.keyDown(terminal, { key: 'Tab' })).toBe(true)
    expect(fireEvent.keyDown(terminal, { key: 'Tab', repeat: true })).toBe(true)
    fireEvent.keyUp(terminal, { key: 'Tab' })
    expect(terminalApi.input).not.toHaveBeenCalled()
    await user.tab()
    expect(terminalApi.input).toHaveBeenCalledExactlyOnceWith({ terminalId: content.id, data: '\t' })
  })
})
