<div align="center">

<img src="resources/selene/selene-logo.svg" alt="Selene" width="88" height="88" />

# Selene

**An AI-native code editor by MoonLith.**

A fork of [Code - OSS](https://github.com/microsoft/vscode) with a built-in,
**model-agnostic** coding agent — bring your own model, own your workspace.

<p>
<img alt="Base" src="https://img.shields.io/badge/base-Code%20--%20OSS%201.135.0-3b4252?labelColor=11151c" />
<img alt="Agent" src="https://img.shields.io/badge/agent-model--agnostic-5b8def?labelColor=11151c" />
<img alt="Extensions" src="https://img.shields.io/badge/extensions-Open%20VSX-8a63d2?labelColor=11151c" />
<img alt="Status" src="https://img.shields.io/badge/status-early%20development-e0a458?labelColor=11151c" />
<img alt="License" src="https://img.shields.io/badge/license-MIT-3fb27f?labelColor=11151c" />
</p>

</div>

---

## Why Selene

**Bring your own model.**
The agent is not tied to any single provider. Point it at any OpenAI-compatible
endpoint — an official API, a relay or gateway, OpenRouter, or a local runtime such
as Ollama or LM Studio — with just a base URL, an API key, and a model name. Your
key is injected into the agent process at launch and never written to disk.

**A real editor, not a chat box.**
Selene is built on the VS Code editing core, so the agent works against your actual
project: it reads files, proposes diffs, and runs commands — every change gated
behind your approval.

**Open by default.**
The extension gallery points at [Open VSX](https://open-vsx.org) instead of the
Microsoft Marketplace, and the editor core stays open source.

## The built-in agent

Selene embeds a coding agent that speaks a provider-agnostic layer, so you decide
what runs behind it:

| You control     | How                                                              |
| --------------- | ---------------------------------------------------------------- |
| **Provider**    | Any OpenAI-compatible base URL — official, relay, or local       |
| **Model**       | Any model your endpoint serves                                   |
| **Credentials** | Kept in the OS secret store, injected at spawn — never on disk   |
| **Permissions** | File edits and commands run only after you approve them          |

## Status

Early development, based on Code - OSS `1.135.0`. This tree is **Selene v1**: a
self-contained baseline that no longer tracks upstream — fixes and features now land
here directly. Branding and the agent panel are actively being reworked; the project
is not yet packaged as an installable Selene build.

## Roadmap

- [x] Fork Code - OSS as the editor base
- [x] Rebrand core identity (`product.json`, application id, bundle id)
- [ ] Brand assets — icons, logo, splash (in progress)
- [ ] Point the extension gallery to Open VSX
- [ ] Remove Microsoft-proprietary extensions (Copilot, etc.)
- [ ] Built-in model-agnostic coding agent (chat / composer)
- [ ] User-supplied provider settings (base URL + API key + model)
- [ ] File-edit approval flow and tool permissions
- [ ] MCP + workspace context

## Building from source

Selene follows the standard Code - OSS toolchain (Node.js plus a one-time
`npm install`, then the `watch` / build tasks). A verified, Selene-specific build
recipe will be documented here once the packaging work in the roadmap lands.

## License & attribution

Selene is based on Code - OSS, licensed under the MIT License (© Microsoft). The
upstream [`LICENSE.txt`](./LICENSE.txt) and
[`ThirdPartyNotices.txt`](./ThirdPartyNotices.txt) are retained unmodified, and
MoonLith's own additions are released under the MIT License as well.

Microsoft trademarks — the "Visual Studio Code" name and its logos — are **not**
covered by that license and are not used by Selene.
