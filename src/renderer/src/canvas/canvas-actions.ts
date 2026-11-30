import { frameIntersects, type Frame } from '@shared/models/geometry'

import { clampZoom, visibleWorldFrame, type CanvasState, type Viewport } from '../store'

type Size = Pick<Frame, 'width' | 'height'>
type Graph = Pick<CanvasState, 'nodes' | 'connections' | 'noteConnections' | 'portalConnections'>

const CANVAS_INSET = 24

export function canConnectNodes(graph: Graph, fromId: string, toId: string): boolean {
  if (fromId === toId) return false
  const from = graph.nodes.find((node) => node.id === fromId)
  const to = graph.nodes.find((node) => node.id === toId)
  if (!from || !to) return false
  const terminal = from.content.type === 'terminal' ? from : to
  const other = terminal === from ? to : from
  if (terminal.content.type !== 'terminal') return false

  const terminalId = terminal.content.value.id
  switch (other.content.type) {
    case 'terminal': {
      const otherId = other.content.value.id
      return otherId !== terminalId && !graph.connections.some(({ terminalIdA, terminalIdB }) =>
        (terminalIdA === terminalId && terminalIdB === otherId) || (terminalIdA === otherId && terminalIdB === terminalId),
      )
    }
    case 'stickyNote':
      return !graph.noteConnections.some((link) => link.terminalId === terminalId && link.noteNodeId === other.id)
    case 'portal':
      return !graph.portalConnections.some((link) => link.terminalId === terminalId && link.portalNodeId === other.id)
    default:
      return false
  }
}

export function fitFrames(frames: readonly Frame[], size: Size): Viewport | undefined {
  const first = frames[0]
  if (!first || size.width <= 0 || size.height <= 0) return undefined
  const bounds = frames.reduce((box, frame) => ({
    left: Math.min(box.left, frame.x), top: Math.min(box.top, frame.y),
    right: Math.max(box.right, frame.x + frame.width), bottom: Math.max(box.bottom, frame.y + frame.height),
  }), { left: first.x, top: first.y, right: first.x + first.width, bottom: first.y + first.height })
  const zoom = clampZoom(Math.min(1,
    (size.width - 2 * CANVAS_INSET) / Math.max(1, bounds.right - bounds.left),
    (size.height - 2 * CANVAS_INSET) / Math.max(1, bounds.bottom - bounds.top),
  ))
  return {
    zoom,
    origin: {
      x: (bounds.left + bounds.right - size.width / zoom) / 2,
      y: (bounds.top + bounds.bottom - size.height / zoom) / 2,
    },
  }
}

export function placeNode(viewport: Viewport, size: Size, nodeSize: Size, frames: readonly Frame[]): { frame: Frame; reveal: boolean } {
  const visible = visibleWorldFrame(viewport, size.width, size.height)
  const inset = CANVAS_INSET / viewport.zoom
  const gap = 16 / viewport.zoom
  const stride = 32 / viewport.zoom
  const nearby = frames.filter((frame) => frameIntersects(frame, visible, gap))
  const left = visible.x + inset
  const top = visible.y + inset
  for (let y = top; y <= visible.y + visible.height - inset - nodeSize.height; y += stride) {
    for (let x = left; x <= visible.x + visible.width - inset - nodeSize.width; x += stride) {
      const frame = { x, y, ...nodeSize }
      if (!nearby.some((other) => frameIntersects(frame, other, gap))) return { frame, reveal: false }
    }
  }
  const x = frames.reduce((right, frame) => Math.max(right, frame.x + frame.width + gap), left)
  return { frame: { x, y: top, ...nodeSize }, reveal: true }
}
