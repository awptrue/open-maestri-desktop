import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CANVAS_MAX_ZOOM } from '@shared/constants'
import { createFileTreeContent, createStickyNoteContent, createTerminalContent, createTextContent } from '@shared/models/node-content'
import { createCanvasNode, createWorkspaceDocument, createWorkspacePayload } from '@shared/models/workspace'
import { api } from '@renderer/api'
import { App } from '@renderer/App'
import { Viewport } from '@renderer/canvas/Viewport'
import { screenToWorld, useCanvasStore, worldToScreen } from '@renderer/store'

vi.mock('@renderer/canvas/TerminalNode', () => ({ TerminalNode: () => null }))

const origin = { x: 1000, y: 2000 }

beforeEach(() => {
  useCanvasStore.setState({ viewport: { origin, zoom: 2 } })
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(): void {
      this.callback([{ contentRect: new DOMRect(0, 0, 884, 451) } as ResizeObserverEntry], this)
    }
    unobserve(): void {}
    disconnect(): void {}
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useCanvasStore.setState(useCanvasStore.getInitialState(), true)
})

function renderViewport(children = createElement('textarea')): HTMLElement {
  const { container } = render(createElement(Viewport, { children }))
  const viewport = container.querySelector<HTMLElement>('.canvas-viewport')!
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 60, 800, 600))
  Object.assign(viewport, { setPointerCapture: vi.fn(), hasPointerCapture: () => false })
  return viewport
}

describe('viewport do canvas', () => {
  it('mantem o ponto sob o cursor ao dar zoom ate o limite', () => {
    useCanvasStore.setState({ viewport: { origin, zoom: 2.9 } })
    const viewport = renderViewport()
    const anchor = { x: 140, y: 110 }
    const before = screenToWorld(useCanvasStore.getState().viewport, anchor)

    fireEvent.wheel(viewport, { clientX: 170, clientY: 170, deltaY: -80 })

    const after = useCanvasStore.getState().viewport
    const projected = worldToScreen(after, before)
    expect(after.zoom).toBe(CANVAS_MAX_ZOOM)
    expect(projected.x).toBeCloseTo(anchor.x)
    expect(projected.y).toBeCloseTo(anchor.y)
  })

  it('nao altera o zoom com roda exclusivamente horizontal', () => {
    const viewport = renderViewport()
    fireEvent.wheel(viewport, { deltaX: 40, deltaY: 0 })
    expect(useCanvasStore.getState().viewport).toEqual({ origin, zoom: 2 })
  })

  it('move o conteudo no sentido e na distancia do arrasto com zoom', () => {
    const viewport = renderViewport()
    const world = { x: 1040, y: 2020 }
    const before = worldToScreen(useCanvasStore.getState().viewport, world)

    fireEvent.pointerDown(viewport, { button: 1, pointerId: 1, clientX: 150, clientY: 120 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 190, clientY: 100 })
    fireEvent.pointerUp(viewport, { button: 1, pointerId: 1 })

    expect(worldToScreen(useCanvasStore.getState().viewport, world)).toEqual({
      x: before.x + 40,
      y: before.y - 20,
    })
  })

  it('permite arrastar com Espaço quando a área de navegação está em foco', () => {
    const viewport = renderViewport()
    const navigation = screen.getByRole('group', { name: 'Área de navegação do canvas' })
    expect(navigation.tabIndex).toBe(0)
    fireEvent.keyDown(navigation, { key: ' ', code: 'Space' })
    fireEvent.pointerDown(viewport, { button: 0, pointerId: 1, clientX: 150, clientY: 120 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 190, clientY: 100 })
    fireEvent.pointerUp(viewport, { button: 0, pointerId: 1 })
    fireEvent.keyUp(navigation, { key: ' ', code: 'Space' })
    expect(useCanvasStore.getState().viewport.origin).toEqual({ x: origin.x - 20, y: origin.y + 10 })
  })

  it.each(['+', '=', '-', '_', ' '])('preserva %j ao digitar na nota', (key) => {
    renderViewport()
    const handledByEditor = fireEvent.keyDown(screen.getByRole('textbox'), { key, code: key === ' ' ? 'Space' : '' })
    expect(handledByEditor).toBe(true)
    expect(useCanvasStore.getState().viewport).toEqual({ origin, zoom: 2 })
    expect(document.body.style.cursor).toBe('')
  })
})

async function renderApp(nodes: ReturnType<typeof createCanvasNode>[] = []): Promise<void> {
  const payload = createWorkspacePayload('workspace', 'Workspace de teste', 'C:/Projeto')
  Object.assign(payload, { nodes, canvasOrigin: origin, canvasZoom: 1 })
  vi.spyOn(api.workspace, 'open').mockResolvedValue({ document: createWorkspaceDocument(payload), isDirty: false })
  render(createElement(App))
  await screen.findByText('Workspace de teste')
}

describe('controles do canvas', () => {
  it('alterna selecao com Shift e limpa ao clicar no fundo', async () => {
    const first = createCanvasNode('first', { ...origin, width: 60, height: 60 }, { type: 'text', value: createTextContent('Primeiro') })
    const second = createCanvasNode('second', { ...origin, x: origin.x + 80, width: 60, height: 60 }, { type: 'text', value: createTextContent('Segundo') })
    await renderApp([first, second])

    fireEvent.pointerDown(screen.getByRole('group', { name: 'text: Primeiro' }), { button: 0 })
    expect(screen.getByText('1 selecionado')).toBeTruthy()
    fireEvent.pointerDown(screen.getByRole('group', { name: 'text: Segundo' }), { button: 0, shiftKey: true })
    expect(screen.getByText('2 selecionados')).toBeTruthy()
    fireEvent.pointerDown(screen.getByText('Primeiro'), { button: 0, shiftKey: true })
    expect(screen.getByText('1 selecionado')).toBeTruthy()

    const background = document.querySelector('.canvas-world')!
    fireEvent.pointerDown(background, { button: 0 })
    fireEvent.pointerUp(background, { button: 0 })
    fireEvent.click(background)
    expect(screen.getByText('0 selecionados')).toBeTruthy()
  })

  it('altera o zoom pelos botoes da toolbar', async () => {
    await renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar zoom' }))
    expect(screen.getByText('125%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reduzir zoom' }))
    expect(screen.getByText('100%')).toBeTruthy()
  })

  it.each([
    { button: 'Terminal', content: { type: 'terminal', value: createTerminalContent('Terminal', 'C:/Projeto') } },
    { button: 'Nota', content: { type: 'stickyNote', value: createStickyNoteContent('Nota') } },
    { button: 'Texto', content: { type: 'text', value: createTextContent('Texto') } },
    { button: 'Arquivos', content: { type: 'fileTree', value: createFileTreeContent('Arquivos', 'C:/Projeto') } },
  ] as const)('cria e seleciona o no pelo botao $button', async ({ button, content }) => {
    const addNode = vi.spyOn(api.workspace, 'addNode').mockImplementation(async ({ frame }) => (
      createCanvasNode('new-node', frame, content)
    ))
    await renderApp()

    fireEvent.click(screen.getByRole('button', { name: button }))

    expect(addNode).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: content.type,
      frame: expect.objectContaining({ x: origin.x + 24, y: origin.y + 24 }),
    }))
    await waitFor(() => expect(useCanvasStore.getState().selectedIds).toEqual(new Set(['new-node'])))
    expect(screen.getByText('1 nó')).toBeTruthy()
  })

  it('revela o novo nó sem deslocar o existente quando a área está ocupada', async () => {
    const frame = { ...origin, width: 884, height: 451 }
    const occupied = createCanvasNode('occupied', frame, { type: 'text', value: createTextContent('Área ocupada') })
    const addNode = vi.spyOn(api.workspace, 'addNode').mockImplementation(async ({ frame }) => (
      createCanvasNode('new-node', frame, { type: 'text', value: createTextContent('Novo') })
    ))
    await renderApp([occupied])

    fireEvent.click(screen.getByRole('button', { name: 'Texto' }))

    expect(addNode).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      frame: expect.objectContaining({ x: origin.x + 884 + 16, y: origin.y + 24 }),
    }))
    expect(await screen.findByRole('group', { name: 'text: Novo' })).toBeTruthy()
    const state = useCanvasStore.getState()
    expect(state.nodes[0]?.frame).toEqual(frame)
    expect(state.viewport.origin).not.toEqual(origin)
  })

  it('usa o comando real do preset e desativa atalhos no seletor', async () => {
    const add = vi.spyOn(api.workspace, 'addNode').mockResolvedValue(undefined)
    await renderApp()
    const picker = screen.getByRole('combobox', { name: 'Agente do próximo terminal' })
    fireEvent.change(picker, { target: { value: 'codex' } })
    fireEvent.keyDown(picker, { key: '+' })
    expect(screen.getByText('100%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Terminal' }))
    expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: 'terminal', value: expect.objectContaining({ name: 'Codex', agentType: 'codex', command: 'codex' }),
    }))
    expect(await screen.findByText('Não foi possível criar o nó.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar' }))
    expect(screen.queryByText('Não foi possível criar o nó.')).toBeNull()
  })

  it('descreve carregamento e erro, e tenta abrir de novo', async () => {
    const open = vi.spyOn(api.workspace, 'open').mockRejectedValueOnce(Error('Workspace indisponível'))
      .mockResolvedValueOnce({ document: createWorkspaceDocument(createWorkspacePayload('workspace', 'Recuperado', '')), isDirty: false })
    render(createElement(App))
    expect(screen.getByText('Abrindo workspace...')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Terminal' }).getAttribute('aria-disabled')).toBe('true')
    expect((await screen.findByRole('alert')).textContent).toContain('Workspace indisponível')
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Seu canvas começa aqui')).toBeTruthy()
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('seleciona pelo teclado, conecta por botão ou Enter e limpa por Escape', async () => {
    const terminal = createCanvasNode('terminal', { ...origin, width: 180, height: 120 }, {
      type: 'terminal', value: createTerminalContent('Agente', 'C:/Projeto'),
    })
    const note = createCanvasNode('note', { ...origin, x: origin.x + 200, width: 180, height: 120 }, {
      type: 'stickyNote', value: createStickyNoteContent('Plano'),
    })
    const addConnection = vi.spyOn(api.workspace, 'addConnection').mockResolvedValue(false)
    await renderApp([terminal, note])
    const connect = screen.getByRole('button', { name: 'Conectar' })
    const agentGroup = screen.getByRole('group', { name: 'terminal: Agente' })
    const noteGroup = screen.getByRole('group', { name: 'stickyNote: Plano' })
    fireEvent.click(connect)
    expect(addConnection).not.toHaveBeenCalled()
    fireEvent.keyDown(agentGroup, { key: ' ', code: 'Space' })
    fireEvent.keyDown(noteGroup, { key: ' ', code: 'Space', shiftKey: true })
    expect(connect.getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(connect)
    expect(addConnection).toHaveBeenCalledExactlyOnceWith({ aId: 'terminal', bId: 'note' })
    expect(await screen.findByText('Não foi possível conectar os nós.')).toBeTruthy()
    fireEvent.keyDown(noteGroup, { key: 'Enter' })
    expect(addConnection).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(noteGroup, { key: 'Escape' })
    expect(connect.getAttribute('aria-disabled')).toBe('true')
    await screen.findByText('Não foi possível conectar os nós.')
  })

  it('enquadra um nó selecionado sem mover seu frame e alterna o modo de pan', async () => {
    const frame = { x: origin.x + 4800, y: origin.y + 9200, width: 200, height: 60 }
    const node = createCanvasNode('distant', frame, { type: 'text', value: createTextContent('Distante') })
    const nearby = createCanvasNode('nearby', { ...frame, x: origin.x, y: origin.y }, {
      type: 'text', value: createTextContent('Perto'),
    })
    await renderApp([node, nearby])
    expect(screen.queryByRole('group', { name: 'text: Distante' })).toBeNull()
    act(() => useCanvasStore.getState().select('distant', false))
    fireEvent.click(screen.getByRole('button', { name: 'Enquadrar' }))
    const state = useCanvasStore.getState()
    expect(worldToScreen(state.viewport, { x: frame.x + 100, y: frame.y + 30 })).toEqual({ x: 442, y: 225.5 })
    expect(state.nodes[0]?.frame).toEqual(frame)
    expect(screen.getByRole('group', { name: 'text: Distante' })).toBeTruthy()
    const pan = screen.getByRole('button', { name: 'Mover vista' })
    fireEvent.click(pan)
    expect(pan.getAttribute('aria-pressed')).toBe('true')
  })

  it('recarrega a conexão criada sem restaurar a posição antiga da câmera', async () => {
    const terminalContent = createTerminalContent('Agente', 'C:/Projeto')
    const terminal = createCanvasNode('terminal', { ...origin, width: 180, height: 120 }, {
      type: 'terminal', value: terminalContent,
    })
    const note = createCanvasNode('note', { ...origin, x: origin.x + 200, width: 180, height: 120 }, {
      type: 'stickyNote', value: createStickyNoteContent('Plano'),
    })
    const addConnection = vi.spyOn(api.workspace, 'addConnection').mockResolvedValue(true)
    await renderApp([terminal, note])
    const payload = { ...useCanvasStore.getState().document!.payload, noteConnections: [
      { id: 'connection', terminalId: terminalContent.id, noteNodeId: note.id, createdAt: new Date(0), ropePoints: [] },
    ] }
    vi.mocked(api.workspace.open).mockResolvedValue({ document: createWorkspaceDocument(payload), isDirty: true })
    const camera = { origin: { x: origin.x + 20, y: origin.y + 12 }, zoom: 1.25 }
    act(() => {
      useCanvasStore.setState({ viewport: camera })
      useCanvasStore.getState().select(terminal.id)
      useCanvasStore.getState().select(note.id, true)
    })
    const connect = screen.getByRole('button', { name: 'Conectar' })
    fireEvent.click(connect)
    expect(await screen.findByText('1 conexão')).toBeTruthy()
    expect(useCanvasStore.getState().viewport).toEqual(camera)
    act(() => {
      useCanvasStore.getState().select(terminal.id)
      useCanvasStore.getState().select(note.id, true)
    })
    expect(connect.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(connect)
    expect(addConnection).toHaveBeenCalledTimes(1)
  })
})
