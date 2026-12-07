# Autoflow

A lightweight desktop app for building and running visual automation flows — no backend, no accounts, no cloud.

![Tauri v2](https://img.shields.io/badge/Tauri-v2-blue)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![Platform](https://img.shields.io/badge/platform-Windows-lightgrey)

<!-- TODO: add a screenshot or short GIF of the flow editor here, e.g. ![Autoflow editor](docs/screenshot.png) -->

## Download

Get the Windows installer from the [Releases page](https://github.com/GhostUnderBlanket/autoflow/releases/latest). Installed copies update themselves from there.

## What It Does

- **Visual flow editor** — drag-and-drop node graph to wire up automation steps
- **Node types** — 14 built-in types, see [Node Types](#node-types)
- **Flow variables** — define key-value pairs on the flow and reference them with `${var:NAME}` in any node field
- **Flow tags** — tag flows for filtering and organisation
- **Flow runner** — executes nodes in topological order, streams output in a live log panel
- **Cron scheduler** — Rust-side `tokio-cron-scheduler` fires flows on schedule even when the window is hidden
- **Arm / disarm** — enable or disable a scheduled flow directly from the home page card
- **Delay node** — pause a flow for N milliseconds; passes upstream stdout through as-is
- **Sub-flow node** — run another flow as an inline step; upstream stdout becomes `${var:INPUT}` in the sub-flow
- **Watch trigger** — fire on file or directory change (create/modify); changed path available as `${prev}`
- **Webhook trigger** — listen on a local HTTP port (127.0.0.1 only); fire on POST with a per-trigger token; request body available as `${prev}`
- **Start minimized** — optional autostart-to-tray mode in Settings → Window & Tray
- **Secret store** — global key-value secrets referenced with `${secret:NAME}` in any field; masked in run logs; managed in Settings → Secrets (stored locally in plain text, see [Security](#security))
- **Group collapse** — fold a node group to a compact chip to reduce canvas clutter
- **Run health** — weather icon on each card shows success rate of the last 5 runs
- **In-app toasts** — completion notifications for all run types with one-click log navigation
- **System tray** — minimize to tray, OS desktop notifications for background runs
- **Run Log** — full execution history, filterable and exportable
- **Launch at login** — optional autostart via OS login entry
- **Light / dark theme** — toggle in Settings → Window & Tray
- **Auto-update** — checks GitHub Releases on startup; one-click install from Settings → About

## Tech Stack

| Layer | Choice |
|---|---|
| Shell | Tauri v2 |
| UI | React 19 + TypeScript + Vite 7 |
| Styling | Tailwind CSS v4 |
| Flow graph | @xyflow/react v12 |
| State | Zustand v5 |
| HTTP | tauri-plugin-http |
| Scheduler | tokio-cron-scheduler (Rust) |
| Updates | tauri-plugin-updater |
| Autostart | tauri-plugin-autostart |

## Development

```bash
npm install
npm run tauri dev      # dev window with HMR
npx tsc --noEmit       # type check
npm run tauri build    # production build + installer
```

## Node Types

| Node | Purpose |
|---|---|
| **Trigger** | Starts the flow — manually, on a cron schedule, on a file/directory change (watch), or via a local HTTP POST (webhook); one per flow |
| **REST API** | HTTP request with form-row or raw-JSON body; per-node URL and token override |
| **Script** | Inline cmd / PowerShell / bash script |
| **Condition** | Branches flow on a condition; true/false edges route downstream nodes |
| **Loop** | Repeats a node N times, retries until exit 0, or iterates over a list (forEach) |
| **File** | Read / write / append / check-exists on a local file |
| **Open URL** | Opens a URL in the default browser or a path with the default system app |
| **Launch App** | Launches an executable with optional arguments; fire-and-forget (default) or wait-for-exit to capture stdout and exit code downstream |
| **Group** | Visual container — select 2+ nodes and click Group; drag the container to move children together; resize with corner handles |
| **Delay** | Pauses the flow for N milliseconds; accepts `${var:NAME}`; passes upstream stdout through unchanged |
| **Sub-flow** | Runs another flow inline; upstream stdout available as `${var:INPUT}`; leaf output becomes this node's stdout |
| **Notify** | Shows a desktop notification with a title and optional body |
| **Env Var** | Sets an environment variable on the Autoflow process; scripts started later in the run inherit it |
| **Custom** | A node you define yourself (Nodes page): form fields plus a script template or a JS function |

## Canvas Controls

| Action | How |
|---|---|
| Box-select nodes | Drag on empty canvas |
| Pan | Middle-click drag or right-click drag |
| Add to selection | Shift+click |
| Group selected nodes | Toolbar **Group** button |
| Ungroup | Select the group, click **Ungroup** |
| Toggle snap to grid | Toolbar **⊕** button or press **G** |
| Snap is on by default | 20 px grid; group resize also snaps |

### Interpolation

| Syntax | Resolves to |
|---|---|
| `${prev}` | stdout of the immediate upstream node |
| `${node-id}` | stdout of a named node |
| `${node-id.field}` | JSON field extracted from a node's stdout |
| `${var:NAME}` | flow-level variable |
| `${loop.item}` | current forEach loop item |
| `${loop.item.field}` | JSON field extracted from the current forEach loop item |
| `${secret:NAME}` | app-level secret (from Settings → Secrets; masked in logs) |

### Passing values into scripts

Script nodes (and custom nodes with a script template) never get run-time data pasted into the script text, because a webhook body or a file name could then run as code. Instead the value is put in an environment variable and the placeholder is replaced with a reference to it:

| Shell | `${prev}` becomes | Other run-time refs (`${node-id}`, `${loop.item}`, ...) |
|---|---|---|
| PowerShell | `${env:AUTOFLOW_PREV}` | `${env:AUTOFLOW_REF_1}`, `${env:AUTOFLOW_REF_2}`, ... |
| bash | `${AUTOFLOW_PREV}` | `${AUTOFLOW_REF_1}`, ... |
| cmd | `!AUTOFLOW_PREV!` (run with `cmd /v:on`) | `!AUTOFLOW_REF_1!`, ... |

So `Write-Output "got ${prev}"` keeps working. You can also read `AUTOFLOW_PREV` directly (`$env:AUTOFLOW_PREV`, `$AUTOFLOW_PREV`, `!AUTOFLOW_PREV!`); it is set for every script node. Things to know:

- Inside single quotes (`'${prev}'` in PowerShell or bash) the reference is not expanded. Use double quotes.
- In cmd, a script that uses a run-time ref runs with delayed expansion on, so a literal `!` elsewhere in that script may be swallowed.
- `${var:NAME}`, `${secret:NAME}` and `${prev.exit}` are still pasted in as text; they come from you, not from outside.
- Other nodes (REST body, file path, notify text, conditions, ...) interpolate exactly as before.

## Security

- **Webhooks listen on 127.0.0.1 only.** They are not reachable from other machines.
- **Every webhook trigger has a secret token**, shown in the trigger's settings with copy and regenerate buttons. Callers must send `POST` with the header `X-Autoflow-Token: <token>`. Wrong or missing token gets `401`, other methods get `405`. Triggers saved before tokens existed get one on the next start; copy it into your callers.
- **Web pages can't trigger flows.** The listener sends no CORS headers to other origins and rejects requests that carry a foreign `Origin` header, so a site open in your browser can't call it.

  ```bash
  curl -X POST http://127.0.0.1:3000/run -H "X-Autoflow-Token: <token>" -d '{"hello":"world"}'
  ```

- **Webhook and watch data reaches scripts only through environment variables** (see [Passing values into scripts](#passing-values-into-scripts)).
- **Secrets are stored locally in plain text** (the app's local storage). They are masked in run logs and left out of flow exports, but anyone with access to your Windows account can read them. Don't store anything you can't afford to rotate.
- Scripts run with your user's permissions. Only import flows and custom nodes you trust.

## License

MIT
