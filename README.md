# open-maestri-desktop

[Português (Brasil)](README.pt-BR.md)

A spatial canvas for orchestrating AI agents. Version 1 targets **Windows 10 (x64)**.
Built with Electron and TypeScript, it reimplements [open-maestri](https://github.com/pedrotecinf/open-maestri), originally built for macOS with Swift and AppKit.

Run Claude Code, Codex, OpenCode, Gemini CLI, or a shell in real terminals on an infinite canvas.
Connect terminals to let agents communicate directly through the `omaestri` CLI.

## Project Status

**Development is paused.** There is no scheduled restart date. The source remains available, but v1 for Windows 10 (x64) has not been released.

The last QA candidate (portable `971870D0`, NSIS `191AFC1F`) passed packaging, ConPTY, CLI, workspace recovery, and per-user installation checks. It is not a stable release. Remaining checks: dragging the connection handle with a mouse, native 125% layout in the minimum and maximized windows, message exchange with an authenticated agent, and banner display and COM cleanup on the current installer.

| Milestone | Status |
| --- | --- |
| Canvas, PTY terminals, Markdown notes, file tree, workspace persistence, and `omaestri` CLI | Implemented |
| Portable build on Windows 10 | Portable builds `9884301D`, `291820B3`, and `971870D0` passed on Windows 10 x64: ConPTY returned a marker on its own line. CLI help and `list` worked through the shim, notes were read and written by exact filename and short name, and reopening after a clean shutdown preserved the workspace and note. For `971870D0`, ConPTY and CLI were checked in separate runs. |
| File tree and workspace recovery on Windows 10 | Portable builds `7a93d44`, `291820B3`, and `971870D0`: the file tree showed a newly created file without a reload. Reopening after an abrupt exit restored the last saved workspace. The recovery warning appeared only in the log and did not recur after a clean shutdown. |
| `omaestri ask` and `omaestri check` on Windows 10 | Both commands passed end to end via the CLI shim between two connected ConPTY terminals: PowerShell on historical build `7a93d44`, CMD on current portable build `971870D0`. On `971870D0`, each command returned a distinct marker on its own line, separate from the command echo. Both builds also rejected an unconnected terminal. No authenticated AI agent was tested because an authenticated QA profile was unavailable. |
| NSIS installer on Windows 10 | NSIS build `7ACE1C1D` passed silent per-user installation under an administrator account. The installed app passed ConPTY and CLI help checks and shut down cleanly. Both graphical per-user installation and uninstallation were validated on historical build `7a93d44`, under an administrator account. Testing under a standard Windows account is deferred for v1. The replacement installer `B1F39B14`, with the same app payload, passed a silent per-user install and uninstall cycle. Uninstallation removed the checked installation folder, installation registry keys, shortcuts, and the Electron COM activator observed for the QA executable. The historical COM entry and the app's notification settings key remained; this does not establish full registry rollback. Redesign installer `563B81AD` passed silent per-user installation and uninstallation on Windows 10 x64. The checks matched the installed executable, app archive, and shortcuts; verified removal of the measured installation footprint; and confirmed that notification settings and the prior updater cache returned to baseline. The installed app also passed ConPTY and CLI help checks and shut down cleanly. The graphical installer, banners, and COM cleanup were not validated for this build. NSIS `191AFC1F` passed automated graphical per-user installation and silent uninstallation on Windows 10 x64. The wizard verified the destination and finished without launching the app. The measured installation footprint was removed, the prior updater cache was restored, and notification settings stayed unchanged. This run did not check visual appearance, banners, or COM cleanup. A separate graphical uninstallation of `191AFC1F` also completed without a silent fallback and removed the checked installation footprint. No visual review, banners, or COM cleanup were performed in that cycle. A separate silent cycle on `191AFC1F` verified installed CLI help, a ConPTY marker on its own line, and clean shutdown. |
| Redesign layout and keyboard navigation on Windows 10 | In portable build `971870D0`, F6 then Tab or Shift+Tab moved focus out of the terminal without sending input to ConPTY; regular Tab still reached it. Four screenshots at native 100% showed the keyboard hints and Markdown preview intact in the minimum (900 x 600 DIP) and natively maximized windows. A separate run measured both bars and verified five controls per bar in both window states. The terminal title was truncated (`Termi...`) in those screenshots. Three additional screenshots at the native minimum showed the empty canvas, two selected nodes, and four nodes with a Markdown preview after reload. The bars and nodes did not overlap; the File Tree path was shortened. Dragging the connection handle and native 125% scaling remain unvalidated. |
| Windows 10 display and notifications | Portable build `f4750c1` passed layout tests at native 100% scaling with the minimum window size (900 x 600 DIP) and with native maximization. Both window states remain untested at native 125% scaling. Commit `dc531ac` aligned the Windows notification identity and added native failure diagnostics. With NSIS `7ACE1C1D`, the operator visually confirmed a WinRT control banner and, in a separate run, the installed app's banner triggered by `omaestri notify`. Both confirmations used distinct markers. Portable banner delivery was not validated. |
| Windows 11 | Deferred until after v1; not validated |

## Requirements

- Windows 10 (x64)
- Node.js 22.12 or later
- No C++ build tools required: the PTY uses prebuilt ConPTY binaries.

## Development

```powershell
npm install
npm run dev          # Electron with hot reload
npm run typecheck    # Type-check the Node.js and renderer projects
npm test             # Run Vitest
npm run build        # Type-check and build for production
npm run package      # Build the NSIS installer and portable executable in dist/
```

## macOS Compatibility

The Windows app uses the same workspace data layout as the macOS app:

```
%USERPROFILE%\.open-maestri\
├── manifest.json               # workspace index (schemaVersion 1)
├── preferences.json
├── app-state.json              # activeWorkspaceId + cleanShutdown
└── workspaces\{UUID}\
    ├── workspace.json          # schemaVersion 2: nodes and connections
    ├── notes\{name}.md
    └── terminals\{UUID}.scrollback
```

See [the compatibility guide](docs/compatibility.md) for the file format and migration details.

### Platform Differences

| Item | macOS | Windows |
|------|-------|---------|
| CLI transport | Unix socket + TCP | Named pipe `\\.\pipe\omaestri-agent` + loopback TCP |
| Paths in JSON | POSIX (`/Users/...`) | Written in POSIX form and converted when read |
| Shell | `zsh`/`bash` | PowerShell, `cmd`, Git Bash (`shell-resolver.ts`) |
| Portal | WKWebView | Electron `WebContentsView` |
| Ombro | Apple Foundation Models | No equivalent; out of scope |

## Documentation

- [Architecture](docs/architecture.md): system design, data flow, and modules
- [Compatibility](docs/compatibility.md): on-disk format
- [CLI protocol](docs/cli-protocol.md): `omaestri` command protocol

## License

GPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
