# Selene — Project Guide

Selene is an AI-native code editor by **MoonLith**: a fork of
[Code - OSS](https://github.com/microsoft/vscode) with a built-in, **model-agnostic**
coding agent (bring your own API / relay — not locked to any single provider).

**Status:** Early development. Based on Code - OSS `1.135.0`. Not yet buildable as Selene.

## Repository layout

- `main` is based on the upstream Code - OSS `1.135.0` tag; the full VS Code history
  is present. `upstream` remote = `microsoft/vscode` for merging future releases;
  `origin` = the Selene repo.
- Keep MoonLith/Selene changes isolated and minimal so upstream merges stay clean.

## Roadmap

- [x] Fork Code - OSS as the editor base
- [ ] Rebrand to MoonLith / Selene (`product.json`, icons, app id)
- [ ] Point the extension gallery to Open VSX
- [ ] Remove Microsoft-proprietary extensions (Copilot, etc.)
- [ ] Built-in model-agnostic coding agent (chat / composer)
- [ ] User-supplied provider settings (base URL + API key + model)
- [ ] File-edit approval flow and tool permissions
- [ ] MCP + workspace context

## Working in this repo

- Selene is based on Code - OSS (MIT, © Microsoft). Preserve upstream license
  headers, `LICENSE.txt`, and `ThirdPartyNotices.txt` when porting or modifying
  forked sources.
- Do not use the Microsoft Marketplace or bundle Microsoft-proprietary extensions
  (Pylance, C/C++, Remote-*, Copilot). Use Open VSX.
- The agent must speak a provider-agnostic (OpenAI-compatible) layer so users can
  fill in any endpoint/relay. Do not hard-lock it to one vendor.

## Conventions

- Match the code style of whatever module you are editing (upstream VS Code uses
  tabs, strict TypeScript, and its own lint rules).
- Run the relevant build/test step before considering a change done. Update this
  file with the exact commands once the project becomes buildable.
