# Selene

An AI-native code editor by **MoonLith** — a fork of
[Code - OSS](https://github.com/microsoft/vscode) with a built-in, model-agnostic
coding agent.

## What makes it different

- **Bring your own model.** The agent is not locked to a single provider. Point it
  at any OpenAI-compatible endpoint — official APIs, a relay/gateway, OpenRouter,
  or a local runtime (Ollama, LM Studio) — by filling in a base URL, API key, and
  model name.
- **A real editor, not a chat window.** Built on the VS Code editing core, so the
  agent works against your actual workspace: reads files, proposes diffs, runs
  commands, all with your approval.
- **Open ecosystem.** Extension gallery points at [Open VSX](https://open-vsx.org),
  not the Microsoft Marketplace.

## Status

Early development. Based on Code - OSS `1.135.0`. Branding and the agent panel are
in progress; not yet buildable as Selene.

## Roadmap

- [x] Fork Code - OSS as the editor base (upstream tracked for merges)
- [ ] Rebrand to MoonLith / Selene (`product.json`, icons, app id)
- [ ] Point the extension gallery to Open VSX
- [ ] Remove Microsoft-proprietary extensions (Copilot, etc.)
- [ ] Built-in model-agnostic coding agent (chat / composer)
- [ ] User-supplied provider settings (base URL + API key + model)
- [ ] File-edit approval flow and tool permissions
- [ ] MCP + workspace context

## License

Selene is based on Code - OSS, which is licensed under the MIT License (© Microsoft).
The upstream [`LICENSE.txt`](./LICENSE.txt) and [`ThirdPartyNotices.txt`](./ThirdPartyNotices.txt)
are retained unmodified, and MoonLith's own additions are also released under the MIT
License. Microsoft trademarks — the "Visual Studio Code" name and its logos — are **not**
covered by that license and are not used by Selene.
