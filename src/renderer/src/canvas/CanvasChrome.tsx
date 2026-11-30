import type { AgentType } from '@shared/models/node-content'
import { defaultAgentPresets } from '@shared/models/persistence'

export const TERMINAL_PRESETS = defaultAgentPresets().filter((preset) => preset.isActive)

const CREATE_TOOLS = [
  { type: 'terminal', label: 'Terminal', path: 'm3 5 4 3-4 3M9 11h4' },
  { type: 'stickyNote', label: 'Nota', path: 'M4 2h8v8l-4 4H4zM8 14v-4h4M6 5h4M6 8h2' },
  { type: 'text', label: 'Texto', path: 'M3 4h10M8 4v8M6 12h4' },
  { type: 'fileTree', label: 'Arquivos', path: 'M2 5V3h5l2 2h5v8H2z' },
] as const

export type CreateTool = (typeof CREATE_TOOLS)[number]['type']

export function CanvasIcon({ path }: { path: string }): React.JSX.Element {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
}

interface CreationProps {
  title: string
  ready: boolean
  busy: boolean
  agentType: AgentType
  onAgentChange: (agentType: AgentType) => void
  onCreate: (type: CreateTool) => void
}

export function CanvasHeader({ title, ready, busy, agentType, onAgentChange, onCreate }: CreationProps): React.JSX.Element {
  return (
    <header className="app-header">
      <div className="workspace-identity">
        <span className="workspace-mark"><CanvasIcon path="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4M6 8h4m-2-2v4" /></span>
        <div className="workspace-name">
          <span className="workspace-kicker">open-maestri</span>
          <span className="workspace-title" title={title}>{title}</span>
        </div>
      </div>
      <div className="creation-tools" role="group" aria-label="Criar no canvas">
        {CREATE_TOOLS.map(({ type, label, path }) => (
          <div key={type} className={type === 'terminal' ? 'terminal-tool' : undefined}>
            <button type="button" className={`toolbar-button${type === 'terminal' ? ' primary-tool' : ''}`}
              aria-disabled={!ready || busy} onClick={() => { if (ready && !busy) onCreate(type) }}>
              <CanvasIcon path={path} />{label}
            </button>
            {type === 'terminal' && (
              <select className="agent-select" aria-label="Agente do próximo terminal" value={agentType}
                title="Escolha o agente e clique em Terminal. A CLI precisa estar instalada para usar o agente."
                disabled={!ready} onChange={(event) => {
                  const preset = TERMINAL_PRESETS.find((item) => item.agentType === event.currentTarget.value)
                  if (preset) onAgentChange(preset.agentType)
                }}>
                {TERMINAL_PRESETS.map((preset) => <option key={preset.id} value={preset.agentType}>{preset.name}</option>)}
              </select>
            )}
          </div>
        ))}
      </div>
    </header>
  )
}

export function CanvasLanding({ booting, error, onRetry }: {
  booting: boolean; error?: string; onRetry: () => void
}): React.JSX.Element {
  return (
    <div className="canvas-landing">
      <section className="canvas-card" aria-label={error ? 'Erro do workspace' : 'Primeiros passos no canvas'}>
        <span className="canvas-card-icon"><CanvasIcon path="M2 2h5v5H2zm7 0h5v5H9zM2 9h5v5H2zm9 0v5m-2-2.5h5" /></span>
        {booting ? <h1 role="status">Abrindo workspace...</h1> : error ? (
          <>
            <div role="alert"><h1>Não foi possível abrir o workspace</h1><p>{error}</p></div>
            <button type="button" className="toolbar-button" onClick={onRetry}>Tentar novamente</button>
          </>
        ) : (
          <>
            <h1>Seu canvas começa aqui</h1>
            <p>Abra um terminal no topo, escolha um agente ou organize o projeto com notas, texto e arquivos.</p>
            <p className="canvas-card-hint">Arraste o fundo com Espaço ou o botão do meio. Use a roda para aproximar.</p>
          </>
        )}
      </section>
    </div>
  )
}
