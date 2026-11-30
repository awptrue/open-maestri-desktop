# open-maestri-desktop

[English](README.md)

Canvas espacial para orquestrar agentes de IA. A versão 1 tem como alvo o **Windows 10 (x64)**.
Feito com Electron e TypeScript, o projeto reimplementa o open-maestri, originalmente desenvolvido para macOS com Swift e AppKit.

Use Claude Code, Codex, OpenCode, Gemini CLI ou um shell em terminais reais num canvas infinito.
Conecte os terminais para que os agentes conversem diretamente pela CLI `omaestri`.

## Estado do Projeto

**O desenvolvimento está pausado.** Não há data prevista para retomar. O código-fonte continua disponível, mas a v1 para Windows 10 (x64) não foi lançada.

O último candidato de QA (portátil `971870D0`, NSIS `191AFC1F`) passou nos testes de empacotamento, ConPTY, CLI, recuperação do workspace e instalação por usuário. Não é uma versão estável. Ainda faltam validar o arrasto da alça de conexão com o mouse, o layout a 125% nativos na janela mínima e maximizada, a troca de mensagens com um agente autenticado e a exibição de banner e a limpeza COM no instalador atual.

| Etapa | Estado |
| --- | --- |
| Canvas, terminais com PTY, notas em Markdown, árvore de arquivos, persistência do workspace e CLI `omaestri` | Implementados |
| Versão portátil no Windows 10 | Os portáteis `9884301D`, `291820B3` e `971870D0` passaram no Windows 10 x64: o ConPTY retornou um marcador em linha própria. A ajuda e o comando `list` funcionaram pelo shim da CLI, foi possível ler e gravar notas pelo nome exato do arquivo e pelo nome curto, e a reabertura após encerramento limpo preservou o workspace e a nota. No `971870D0`, ConPTY e CLI foram verificados em rodadas separadas. |
| Árvore de arquivos e recuperação do workspace no Windows 10 | Nos portáteis `7a93d44`, `291820B3` e `971870D0`, a árvore exibiu um arquivo recém-criado sem recarregar a interface. Ao reabrir após um encerramento abrupto, o app restaurou o último workspace salvo. O aviso de recuperação apareceu só no log e não voltou após um encerramento normal. |
| `omaestri ask` e `omaestri check` no Windows 10 | Os dois comandos passaram de ponta a ponta via shim da CLI entre dois terminais ConPTY conectados: PowerShell no build histórico `7a93d44` e CMD no portátil atual `971870D0`. No `971870D0`, cada comando retornou um marcador distinto em linha própria, separado do eco do comando. Ambos os builds também rejeitaram um terminal sem conexão. O teste com agente de IA autenticado não foi executado por falta de um perfil de QA autenticado. |
| Instalador NSIS no Windows 10 | O NSIS `7ACE1C1D` passou na instalação silenciosa por usuário em uma conta administrativa. O app instalado passou nos testes de ConPTY e da ajuda da CLI e encerrou de forma limpa. A instalação e a desinstalação pelo assistente gráfico foram validadas na build histórica `7a93d44`, no modo por usuário em uma conta administrativa. O teste com uma conta padrão do Windows foi adiado para a v1. O novo instalador `B1F39B14`, com o mesmo conteúdo do app, passou no ciclo silencioso de instalação e desinstalação por usuário. A desinstalação removeu a pasta, as chaves de instalação e os atalhos verificados, além do ativador COM do Electron observado para o executável de QA. A entrada COM histórica e a chave de configurações de notificação do app permaneceram; isso não comprova restauração integral do registro. O instalador do redesign `563B81AD` passou na instalação e desinstalação silenciosas por usuário no Windows 10 x64. As verificações confirmaram o executável, o pacote do app e os atalhos instalados, a remoção dos itens de instalação verificados e a preservação das configurações de notificação e do cache anterior do atualizador. O app instalado também passou nos testes de ConPTY e da ajuda da CLI e encerrou de forma limpa. O assistente gráfico, banners e limpeza COM não foram validados nesta build. O NSIS `191AFC1F` passou na instalação gráfica automatizada por usuário e na desinstalação silenciosa no Windows 10 x64. O assistente conferiu o destino e concluiu sem abrir o app. Os itens de instalação verificados foram removidos, o cache anterior do atualizador foi restaurado e as configurações de notificação ficaram inalteradas. Esta rodada não verificou a aparência do assistente, os banners ou a limpeza COM. Uma desinstalação gráfica separada do `191AFC1F` também foi concluída sem recorrer ao modo silencioso e removeu os itens de instalação verificados. Essa rodada não avaliou a aparência, os banners ou a limpeza COM. Um ciclo silencioso separado no `191AFC1F` confirmou a ajuda da CLI instalada, um marcador ConPTY em linha própria e o encerramento limpo. |
| Layout e navegação por teclado no redesign no Windows 10 | No portátil `971870D0`, F6 seguido de Tab ou Shift+Tab moveu o foco para fora do terminal sem enviar entrada ao ConPTY; Tab sem F6 continuou chegando ao ConPTY. Quatro capturas a 100% nativos mostraram as dicas de teclado e a prévia Markdown inteiras na janela mínima (900 x 600 DIP) e na maximizada nativa. Uma rodada separada mediu as duas barras e verificou cinco controles por barra nos dois estados da janela. O título do terminal apareceu abreviado (`Termi...`) nessas capturas. Três capturas adicionais na janela mínima nativa mostraram o canvas vazio, dois nós selecionados e quatro nós com prévia Markdown após recarregar. As barras e os nós não se sobrepuseram; o caminho na Árvore de arquivos apareceu abreviado. O arrasto da alça de conexão e a escala nativa de 125% seguem sem validação. |
| Exibição e notificações no Windows 10 | No portátil `f4750c1`, o layout passou na escala nativa de 100% com a janela no tamanho mínimo (900 x 600 DIP) e maximizada de forma nativa. Falta testar os dois estados na escala nativa de 125%. O commit `dc531ac` alinhou a identidade de notificação no Windows e adicionou diagnóstico de falhas nativas. Com o NSIS `7ACE1C1D`, o operador confirmou visualmente o banner de controle WinRT e, em rodada separada, o banner do app instalado disparado por `omaestri notify`. As duas confirmações usaram marcadores distintos. A exibição de banner no portátil não foi validada. |
| Windows 11 | Adiado para depois da v1; não validado |

## Requisitos

- Windows 10 (x64)
- Node.js 22.12 ou superior
- Não precisa de ferramentas de compilação C++: o PTY usa binários ConPTY pré-compilados.

## Desenvolvimento

```powershell
npm install
npm run dev          # Electron com recarregamento automático
npm run typecheck    # Verifica os tipos dos projetos Node.js e renderer
npm test             # Executa o Vitest
npm run build        # Verifica os tipos e gera a versão de produção
npm run package      # Gera o instalador NSIS e o executável portátil em dist/
```

## Compatibilidade com o macOS

O app para Windows usa a mesma estrutura de dados de workspace do app para macOS:

```
%USERPROFILE%\.open-maestri\
├── manifest.json               # índice de workspaces (schemaVersion 1)
├── preferences.json
├── app-state.json              # activeWorkspaceId + cleanShutdown
└── workspaces\{UUID}\
    ├── workspace.json          # schemaVersion 2: nós e conexões
    ├── notes\{name}.md
    └── terminals\{UUID}.scrollback
```

Veja o [guia de compatibilidade](docs/compatibility.md) para detalhes de formato e migração.

### Diferenças entre Plataformas

| Item | macOS | Windows |
|------|-------|---------|
| Transporte da CLI | Socket Unix + TCP | Named pipe `\\.\pipe\omaestri-agent` + TCP em loopback |
| Caminhos no JSON | POSIX (`/Users/...`) | Gravados em formato POSIX e convertidos na leitura |
| Shell | `zsh`/`bash` | PowerShell, `cmd`, Git Bash (`shell-resolver.ts`) |
| Portal | WKWebView | `WebContentsView` do Electron |
| Ombro | Apple Foundation Models | Sem equivalente; fora do escopo |

## Documentação

- [Arquitetura](docs/architecture.md): estrutura, fluxo de dados e módulos
- [Compatibilidade](docs/compatibility.md): formato dos dados em disco
- [Protocolo da CLI](docs/cli-protocol.md): protocolo de comandos da `omaestri`

## Licença

GPL-3.0-or-later. Veja [LICENSE](LICENSE) e [NOTICE](NOTICE).
