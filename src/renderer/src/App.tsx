/**
 * Shell do app: carrega o workspace do main, desenha o canvas e devolve as
 * intencoes do usuario (mover no, selecionar, mover viewport).
 *
 * O renderer nunca escreve JSON: cada acao vira um `api.workspace.*`, e o main
 * e quem grava. O autosave de verdade e o do main (intervalo fixo); aqui so
 * commitamos o frame no fim do gesto, para nao gerar um IPC por pixel.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CANVAS_MAX_ZOOM, CANVAS_MIN_ZOOM, CANVAS_ZOOM_STEP } from '@shared/constants'
import { createFileTreeContent, createStickyNoteContent, createTerminalContent, createTextContent, type AgentType } from '@shared/models/node-content'

import { api, hasBridge } from './api'
import { canConnectNodes, fitFrames, placeNode } from './canvas/canvas-actions'
import { CanvasHeader, CanvasIcon, CanvasLanding, TERMINAL_PRESETS, type CreateTool } from './canvas/CanvasChrome'
import { CanvasNodes, NODE_DEFAULT_SIZE } from './canvas/CanvasNodes'
import { ConnectionLayer, flattenConnections } from './canvas/ConnectionLayer'
import { Viewport } from './canvas/Viewport'
import { useCanvasStore } from './store'

interface ViewportSnapshot {
  origin: { x: number; y: number }
  zoom: number
}

export function App(): React.JSX.Element {
  const document = useCanvasStore((s) => s.document)
  const nodes = useCanvasStore((s) => s.nodes)
  const connections = useCanvasStore((s) => s.connections)
  const noteConnections = useCanvasStore((s) => s.noteConnections)
  const portalConnections = useCanvasStore((s) => s.portalConnections)
  const portalToPortalConnections = useCanvasStore((s) => s.portalToPortalConnections)
  const setDocument = useCanvasStore((s) => s.setDocument)
  const selectedIds = useCanvasStore((s) => s.selectedIds)
  const select = useCanvasStore((s) => s.select)
  const clearSelection = useCanvasStore((s) => s.clearSelection)
  const viewport = useCanvasStore((s) => s.viewport)
  const setZoom = useCanvasStore((s) => s.setZoom)
  const panMode = useCanvasStore((s) => s.panMode)
  const togglePanMode = useCanvasStore((s) => s.togglePanMode)
  const moveNode = useCanvasStore((s) => s.moveNode)

  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [booting, setBooting] = useState(true)
  const [bootError, setBootError] = useState<string | undefined>(undefined)
  const [bootAttempt, setBootAttempt] = useState(0)
  const [actionError, setActionError] = useState<string>()
  const [creating, setCreating] = useState(false)
  const createInFlight = useRef(false)
  const [agentType, setAgentType] = useState<AgentType>('generic_shell')

  // -------------------------------------------------------------------------
  // Boot: abre o workspace ativo (ou cria um) no processo main.
  // -------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const snapshot = await api.workspace.open({
          name: 'Meu Workspace',
          workingDirectory: '',
        })
        if (cancelled) return
        if (!snapshot) {
          setBootError(hasBridge() ? 'Nenhum workspace foi retornado.' : 'A integração com o aplicativo não está disponível.')
          return
        }
        setDocument(snapshot.document)
      } catch (e) {
        if (!cancelled) setBootError(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setBooting(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [bootAttempt, setDocument])

  function retryBoot(): void {
    setBooting(true)
    setBootError(undefined)
    setBootAttempt((attempt) => attempt + 1)
  }

  // Mudancas vindas do main (autosave de outro lugar, comando do CLI).
  useEffect(() => {
    return api.workspace.onChanged(({ document: next }) => setDocument(next))
  }, [setDocument])

  /**
   * Sobe o PTY de TODO nó terminal, mesmo os fora da tela.
   *
   * O PTY e o agente: se ele so nascer quando o nó entra no viewport, um
   * workspace reaberto com a camera em outra area deixa os agentes mortos e o
   * `omaestri list` vazio. O xterm (barato de montar, caro de manter) continua
   * condicionado a visibilidade em `TerminalNode`.
   */
  useEffect(() => {
    const payload = document?.payload
    if (!payload) return
    let cancelled = false
    for (const node of payload.nodes) {
      if (node.content.type !== 'terminal') continue
      const content = node.content.value
      // `terminal.create` e idempotente: no visivel ja criou; aqui nao duplica.
      void api.terminal
        .create({
          terminalId: content.id,
          agentType: content.agentType,
          command: content.command,
          workingDirectory: content.workingDirectory,
          shellPath: content.shellPath || undefined,
          cols: 120,
          rows: 32,
        })
        .then((result) => {
          if (cancelled || result.running) return
          console.warn(`PTY de ${content.name} nao subiu: ${result.error ?? 'motivo desconhecido'}`)
        })
    }
    return () => {
      cancelled = true
    }
  }, [document])

  // Tamanho real do canvas: sem isso o culling usa um viewport errado.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // -------------------------------------------------------------------------
  // Persistencia do viewport: so no fim do gesto, nunca a cada evento.
  // -------------------------------------------------------------------------
  const lastCommitted = useRef<ViewportSnapshot | undefined>(undefined)
  useEffect(() => {
    if (!document) return
    const timer = setTimeout(() => {
      const previous = lastCommitted.current
      if (previous && previous.origin.x === viewport.origin.x && previous.origin.y === viewport.origin.y && previous.zoom === viewport.zoom) {
        return
      }
      lastCommitted.current = { origin: { ...viewport.origin }, zoom: viewport.zoom }
      void api.workspace.setViewport({ origin: viewport.origin, zoom: viewport.zoom })
    }, 500)
    return () => clearTimeout(timer)
  }, [document, viewport])

  const rendered = useMemo(
    () =>
      connections.length + noteConnections.length + portalConnections.length + portalToPortalConnections.length,
    [connections, noteConnections, portalConnections, portalToPortalConnections],
  )
  const connectionSets = useMemo(
    () => ({ connections, noteConnections, portalConnections, portalToPortalConnections, noteToNoteConnections: [] }),
    [connections, noteConnections, portalConnections, portalToPortalConnections],
  )

  const renderedConnections = useMemo(() => flattenConnections(connectionSets), [connectionSets])

  const [firstId, secondId] = selectedIds
  const firstSelected = selectedIds.size === 1 ? firstId : undefined
  const canConnectPair = selectedIds.size === 2 && !!firstId && !!secondId &&
    canConnectNodes({ nodes, connections, noteConnections, portalConnections }, firstId, secondId)

  const onSelect = useCallback((id: string, additive: boolean) => select(id, additive), [select])
  const onDrag = useCallback((id: string, x: number, y: number) => moveNode(id, x, y), [moveNode])
  const onResize = useCallback(
    (id: string, frame: { x: number; y: number; width: number; height: number }) =>
      useCanvasStore.getState().resizeNode(id, frame),
    [],
  )

  /** Fim do arrasto: manda o frame final ao main, que marca dirty e grava. */
  const onDragEnd = useCallback((id: string) => {
    const node = useCanvasStore.getState().nodes.find((n) => n.id === id)
    if (!node) return
    void api.workspace.updateNodeFrame({ nodeId: id, frame: node.frame })
  }, [])

  // -------------------------------------------------------------------------
  // Conexao entre nos: por arrasto (alcas) e por Shift+clique + Enter
  // -------------------------------------------------------------------------
  /** Cria a conexao entre dois nos e recarrega o documento com os ids do main. */
  const connectNodes = useCallback(async (fromId: string, toId: string) => {
    const state = useCanvasStore.getState()
    const workspaceId = state.document?.payload.id
    if (!workspaceId || !canConnectNodes(state, fromId, toId)) return
    setActionError(undefined)
    try {
      const created = await api.workspace.addConnection({ aId: fromId, bId: toId })
      if (!created) {
        setActionError('Não foi possível conectar os nós.')
        return
      }
      const snapshot = await api.workspace.open({ workspaceId })
      const current = useCanvasStore.getState()
      if (current.document?.payload.id !== workspaceId) return
      if (snapshot?.document.payload.id === workspaceId) {
        current.setDocument(snapshot.document)
        useCanvasStore.setState({ viewport: current.viewport })
      } else {
        setActionError('Conexão criada, mas não foi possível atualizar o canvas.')
      }
    } catch {
      setActionError('Não foi possível concluir a operação de conexão.')
    }
  }, [])

  const connectSelected = useCallback(async () => {
    const ids = [...useCanvasStore.getState().selectedIds]
    if (ids.length !== 2) return
    const [aId, bId] = ids
    if (!aId || !bId) return
    await connectNodes(aId, bId)
  }, [connectNodes])

  const deleteSelected = useCallback(async () => {
    const ids = [...useCanvasStore.getState().selectedIds]
    if (ids.length === 0) return
    for (const id of ids) {
      await api.workspace.removeNode(id)
    }
    useCanvasStore.getState().removeNodes(ids)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      // Alguem ja tratou (xterm, textarea, menu): nao roubar o atalho.
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target
      // Botoes tratam Enter/Espaco como ativacao: apagar nó ou conectar aqui
      // faria a tecla disparar duas acoes diferentes.
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, button, a[href], .xterm'))) return
      if (e.key === 'Escape') clearSelection()
      if ((e.key === 'Delete' || e.key === 'Backspace') && useCanvasStore.getState().selectedIds.size && !e.repeat) {
        e.preventDefault()
        setActionError(undefined)
        void deleteSelected().catch(() => setActionError('Não foi possível remover todos os nós selecionados.'))
      }
      if (e.key === 'Enter' && !e.repeat) {
        void connectSelected()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clearSelection, connectSelected, deleteSelected])

  // -------------------------------------------------------------------------
  // Criacao de nos pela toolbar
  // -------------------------------------------------------------------------
  const createNode = useCallback(
    async (type: CreateTool) => {
      const state = useCanvasStore.getState()
      const payload = state.document?.payload
      if (!payload || createInFlight.current) return
      createInFlight.current = true
      setCreating(true)
      setActionError(undefined)
      const cwd = payload.workingDirectory || ''
      const { frame, reveal } = placeNode(state.viewport, size, NODE_DEFAULT_SIZE[type], state.nodes.map((node) => node.frame))
      const preset = TERMINAL_PRESETS.find((item) => item.agentType === agentType)

      const request =
        type === 'terminal'
          ? {
              type,
              frame,
              value: createTerminalContent(agentType === 'generic_shell' ? 'Terminal' : (preset?.name ?? 'Terminal'), cwd, {
                agentType, command: preset?.command ?? '',
              }),
            }
          : type === 'stickyNote'
            ? { type, frame, value: createStickyNoteContent(`Nota ${newIdSuffix()}`) }
            : type === 'text'
              ? { type, frame, value: createTextContent('Texto') }
              : { type, frame, value: createFileTreeContent('Arquivos', cwd) }

      try {
        const created = await api.workspace.addNode(request)
        if (!created) {
          setActionError('Não foi possível criar o nó.')
          return
        }
        const current = useCanvasStore.getState()
        if (current.document?.payload.id !== payload.id) return
        current.appendNode(created)
        select(created.id)
        const next = reveal && current.viewport === state.viewport ? fitFrames([created.frame], size) : undefined
        if (next) useCanvasStore.setState({ viewport: next })
      } catch {
        setActionError('Não foi possível criar o nó.')
      } finally {
        createInFlight.current = false
        setCreating(false)
      }
    },
    [agentType, select, size],
  )

  function fitCanvas(): void {
    const state = useCanvasStore.getState()
    const next = fitFrames(state.nodes.filter((node) => !state.selectedIds.size || state.selectedIds.has(node.id))
      .map((node) => node.frame), size)
    if (next) useCanvasStore.setState({ viewport: next })
  }

  const title = document?.payload.name ?? (booting ? 'Carregando...' : 'Sem workspace')

  return (
    <div className="app-root">
      <CanvasHeader title={title} ready={!!document && !booting} busy={creating}
        agentType={agentType} onAgentChange={setAgentType} onCreate={(type) => void createNode(type)} />

      <main className="app-canvas" ref={containerRef} aria-label="Canvas do workspace">
        <Viewport onBackgroundClick={clearSelection}>
          <ConnectionLayer connections={renderedConnections} nodes={nodes} selectedId={firstSelected} />
          <CanvasNodes
            width={size.width}
            height={size.height}
            selectedIds={selectedIds}
            onSelect={onSelect}
            onDrag={onDrag}
            onResize={onResize}
            onDragEnd={onDragEnd}
            onConnect={connectNodes}
          />
        </Viewport>
        {booting || bootError || (document && !nodes.length) ? (
          <CanvasLanding booting={booting} error={bootError} onRetry={retryBoot} />
        ) : null}
      </main>

      <footer className="app-status">
        {actionError && (
          <div className="canvas-action-error">
            <p role="alert">{actionError}</p>
            <button type="button" className="toolbar-button" onClick={() => setActionError(undefined)}>Dispensar</button>
          </div>
        )}
        <div className="canvas-context">
          <span className="app-muted" title={hasBridge() ? 'Integração com o aplicativo conectada' : 'Sem integração com o aplicativo'}>{nodes.length} {nodes.length === 1 ? 'nó' : 'nós'}</span>
          <span className="app-muted">{rendered} {rendered === 1 ? 'conexão' : 'conexões'}</span>
          <span className="selection-count" role="status">{selectedIds.size} {selectedIds.size === 1 ? 'selecionado' : 'selecionados'}</span>
          <button type="button" className="toolbar-button" aria-disabled={!canConnectPair}
            title="Selecione dois nós compatíveis com Shift, ou arraste uma alça de conexão."
            onClick={() => { if (canConnectPair) void connectSelected() }}>
            <CanvasIcon path="M5 6 6.5 4.5a3 3 0 0 1 4.25 4.25L9.5 10m1.5 0-1.5 1.5a3 3 0 0 1-4.25-4.25L6.5 6m0 3.5 3-3" />Conectar
          </button>
        </div>
        <div className="canvas-navigation" role="group" aria-label="Navegação do canvas">
          <button type="button" className="toolbar-button" aria-pressed={panMode} title="Arraste o fundo para mover a vista"
            onClick={togglePanMode}>Mover vista</button>
          <button type="button" className="toolbar-button" aria-disabled={!nodes.length || !size.width || !size.height}
            onClick={fitCanvas} title={selectedIds.size ? 'Enquadrar nós selecionados' : 'Enquadrar todos os nós'}>Enquadrar</button>
          <div className="canvas-zoom" role="group" aria-label="Zoom">
            <button type="button" className="toolbar-button zoom-step" aria-label="Reduzir zoom" aria-disabled={viewport.zoom <= CANVAS_MIN_ZOOM}
              onClick={() => { if (viewport.zoom > CANVAS_MIN_ZOOM) setZoom(viewport.zoom - CANVAS_ZOOM_STEP) }}>
              <CanvasIcon path="M3 8h10" />
            </button>
            <span className="app-zoom">{(viewport.zoom * 100).toFixed(0)}%</span>
            <button type="button" className="toolbar-button zoom-step" aria-label="Aumentar zoom" aria-disabled={viewport.zoom >= CANVAS_MAX_ZOOM}
              onClick={() => { if (viewport.zoom < CANVAS_MAX_ZOOM) setZoom(viewport.zoom + CANVAS_ZOOM_STEP) }}>
              <CanvasIcon path="M3 8h10M8 3v10" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}

let suffix = 0
function newIdSuffix(): string {
  suffix += 1
  return String(suffix)
}
