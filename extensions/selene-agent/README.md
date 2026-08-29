# Selene Agent

The built-in, **model-agnostic** coding agent for [Selene](https://github.com/MoonLIth133/selene)
(by MoonLith). It gives Selene a Cursor/Codex-style chat surface that can read your
code, edit files, run commands, and show its plan — driven by **any**
OpenAI-compatible endpoint you point it at. Nothing is locked to a single vendor.

## How it works

The extension contributes a **Selene** activity-bar view hosting the agent chat.
Under the hood it launches the external [`grok`](https://github.com/xai-org/grok-build)
CLI in ACP mode (`grok agent stdio`) and speaks the
[Agent Client Protocol](https://agentclientprotocol.com) (newline-delimited
JSON-RPC 2.0) over stdio:

1. `initialize` — declares client capabilities (file read/write).
2. `session/new` — opens a session rooted at the workspace folder.
3. `session/prompt` — sends your message; the agent streams back
   `session/update` notifications (thoughts, messages, tool calls, plan).
4. File reads/writes and permission prompts come back as client requests and are
   handled by the extension (and surfaced in the chat for approval).

## Providers ("cc-switch")

Providers are OpenAI-compatible profiles you manage from the view toolbar
(**Add Provider…**, **Select Provider**) or in Settings:

- `selene.agent.providers` — `{ id, label, baseUrl, model, contextWindow?, apiBackend? }[]`
- `selene.agent.activeProvider` — the active provider `id`
- `selene.agent.autoApprove` — skip permission prompts (maps to grok yolo mode)
- `selene.agent.grokPath` — path to the `grok` binary (defaults to `grok` on `PATH`)

At launch the extension materializes a **Selene-owned `GROK_HOME`** (in the
extension's global storage) containing a generated `config.toml` that registers
each provider as a `[model.<id>]` block. Custom models must be registered through
`GROK_HOME` — the `GROK_CONFIG` overlay is a fail-closed allowlist that drops
`[model.*]` tables.

### API keys

**Keys are never written to disk.** Each key is stored in the OS secret store
(VS Code `SecretStorage`) and injected only as an environment variable
(`SELENE_KEY_<ID>`, referenced by `env_key` in the generated config) when the
`grok` process is spawned.

## Requirements

The `grok` binary must be installed and on your `PATH` (or set
`selene.agent.grokPath`). See the grok-build project for installation.

## Attribution

This extension drives [`grok`](https://github.com/xai-org/grok-build) by xAI,
which is licensed under the **Apache License 2.0**. `grok` is an external runtime
dependency and is not bundled or redistributed by Selene. Selene itself is a fork
of [Code - OSS](https://github.com/microsoft/vscode) (MIT, © Microsoft).
