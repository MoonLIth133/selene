<p align="center">
  <strong>Selene</strong>
</p>
<p align="center">A model-agnostic AI coding tool with a GUI, by MoonLith.</p>

---

## What is Selene?

Selene is a desktop AI coding agent. It edits files, runs commands, talks to
language servers, and drives multi-step coding sessions — all from a native
desktop GUI rather than a terminal.

Selene is **model-agnostic**: bring your own OpenAI-compatible endpoint (base
URL + API key + model). It is not locked to any single provider or relay.

- **Desktop GUI** — an Electron app wrapping a fast SolidJS interface.
- **Bring your own model** — point Selene at any OpenAI-compatible API.
- **Real coding agent** — file edits, shell, LSP, MCP, and persistent sessions.

## Development

Selene is a Bun monorepo.

```bash
bun install
bun run dev:desktop
```

The desktop app launches its own local server as a sidecar, so it is
self-contained in development.

### Layout

- `packages/desktop` — the Electron desktop shell.
- `packages/app` — the SolidJS web GUI the desktop shell renders.
- `packages/ui`, `packages/session-ui` — shared UI and conversation components.

## License

Selene is released under the [MIT License](LICENSE).

Selene is built on the open-source [opencode](https://github.com/anomalyco/opencode)
project (MIT). Its copyright notice is retained in [LICENSE](LICENSE) as required
by that license.
