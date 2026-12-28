![banner](https://assets.aliou.me/github/aliou/pi-guardrails/banner.png)

# Guardrails

> [!WARNING]
> I am not responsible for any issues, damage, or data loss caused by agents, even when using Guardrails. Guardrails is not a sandbox and does not guarantee safety. You are responsible for adding and maintaining rules that prevent dangerous operations in your environment; do not rely on the defaults alone.

Guardrails adds safety checks to Pi so agents are less likely to read secrets, write protected files, access paths outside the workspace, or run dangerous shell commands by accident.

The package installs five Pi extensions:

- **guardrails** — file protection policies, settings, onboarding, and examples.
- **path-access** — controlling access outside the current workspace.
- **permission-gate** — confirming or blocking risky shell commands.
- **herdr** — reporting Guardrails approval prompts to Herdr.
- **away** — optional away mode: what happens to prompts when nobody is there to answer them.

## Install

```bash
pi install npm:@aliou/pi-guardrails
```

## First run

After installing, run the onboarding command to choose a starting setup: `/guardrails:onboarding`. You can change everything later with `/guardrails:settings`.

[![Guardrails onboarding walkthrough](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/onboarding.gif)](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/onboarding.mp4)

## Included extensions

### guardrails

Protects files like `.env`, private keys, local credentials, database dumps, or any project-specific path you do not want Pi to read or modify without clear intent. Rules respect the current working directory by default and are configurable in the settings UI.

[![Guardrails policies and settings walkthrough](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/policies.gif)](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/policies.mp4)

Use `/guardrails:examples` to add common policy and command presets without replacing your existing config.

[![Guardrails examples command walkthrough](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/examples.gif)](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/examples.mp4)

### path-access

Checks tool calls that target paths outside the current working directory. It can allow, block, or ask before Pi accesses files elsewhere on your machine; in ask mode, you can allow a file or a directory once, for the session, or always. By default, checks apply to both reads and writes outside the workspace, and "always" grants are saved to the project config — both are configurable through `/guardrails:settings`.

[![Guardrails path access prompt walkthrough](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/path-access.gif)](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/path-access.mp4)

### permission-gate

Detects dangerous bash commands before they run — recursive deletes, privileged commands, disk formatting, broad permission changes, and any custom patterns you configure. You can allow once, allow for the session, deny, or decline and stop, which also aborts the current turn. Auto-deny patterns can set `terminate: true` to end the agent's turn after blocking, so it does not retry the blocked command.

Command, policy, and path checks also look inside command and process substitutions, so a risky call wrapped in `$(...)` is still caught. Built-in command detection also sees through wrappers such as `env`, `nohup`, `timeout`, `xargs`, `find -exec`, `sh -c` and `eval`, and absolute paths like `/usr/bin/sudo`.

[![Guardrails permission gate walkthrough](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/permission-gate.gif)](https://assets.aliou.me/github/aliou/pi-guardrails/v0.22.0/permission-gate.mp4)

### herdr

The included Herdr adapter reports active Guardrails approval prompts through Herdr's `herdr:blocked` event, so Herdr can show the Pi pane as blocked while a prompt waits for a decision. It has no configuration and no effect unless Herdr's Pi integration is active.

Approval prompts also report `blocked` program status (OSC 7501) natively through the `blocked` option of `ctx.ui.custom()`, so terminals such as Rex show Pi as blocked while a prompt waits; no extension is needed for that anymore.

Answer interactive prompts from other apps with [pi-live](docs/pi-live.md).

### away

Away mode is opt-in. With `away.mode` unset or `"off"`, Guardrails behaves exactly as before: a prompt waits until someone answers it. For long or overnight runs, turn it on so every decision ends in a set time instead of waiting forever. Add this to your Guardrails settings file:

```json
{ "away": { "mode": "auto" }, "delegation": { "timeoutMs": 120000 } }
```

Modes:

- `off` (default): today's behavior.
- `auto`: a prompt waits `away.promptTimeoutMs` (2 minutes), then you count as away. Typing or pressing a key brings you back. Print and JSON runs count as away.
- `always`: never prompts; the away rules always apply. For a server.

While you are away, a flagged action that your delegates can't settle is either run and logged (when a delegate rates it low risk and `away.lowRisk` is `"allow"`) or queued for you and not run. The agent is told it was queued, so it moves on instead of working around it. Clearly harmful actions are blocked and end the turn. Repeats, stuck runs and too many blocks are handled too, and a paused run resumes when you return. A high-risk action that a delegate allows while you are away also runs, and is listed under "allowed while you were away" for review. Without a delegate that reports risk, everything unsettled is queued. See [decision delegation](docs/decision-delegation.md) for how delegates and advisors plug in.

Commands:

- `/guardrails:inbox`: review what was queued or allowed while you were away, across every Pi session on the machine. Approve once, always allow, reject, or mark an allowed action fine or not. Each agent picks up its decisions, even if it was closed in the meantime.
- `/guardrails:away` (`auto` only): count as away now, without waiting for a prompt to time out.

`permissionGate.allowSafeCleanup` (default `false`) stops `rm -rf` of known build and cache folders strictly inside the working directory (`node_modules`, `dist`, `build`, ...) from being flagged. It is conservative: anything else in the command, any glob, variable, `..` or path outside the project keeps it flagged.

Standing permissions (`away.standingPermissions`) are plain-language rules, such as "delete anything inside the project folder", passed to your delegates. `/guardrails:inbox` suggests one after you approve the same kind of action five times.

Away mode is not a sandbox. See [docs/away-mode.md](docs/away-mode.md) for the full design.

## Decision delegation

Before permission-gate or path-access prompts you, other extensions can decide for you. If every registered delegate allows the action, it runs without a prompt; if any blocks it, it is blocked; anything else, including a timeout, falls back to the usual prompt. Each decision shows up under the tool call as a `[guardrails]` line.

See [docs/decision-delegation.md](docs/decision-delegation.md) for the rules and how to write a delegate, with runnable examples in `examples/delegates/` — including a classifier-model delegate you can copy and tune for your own policies.

## Extension events

Guardrails emits paired events on Pi's shared event bus: `guardrails:prompt:opened` when an interactive prompt starts waiting for input and `guardrails:prompt:closed` when it stops. Both carry the same `prompt.id` for correlation.

Decision delegation events are listed in [docs/decision-delegation.md](docs/decision-delegation.md#events). Away mode adds `guardrails:presence:changed`, `guardrails:away:item`, `guardrails:away:paused` and `guardrails:tripwire`, described in [docs/away-mode.md](docs/away-mode.md#events).

## Configuration

Most configuration happens through the interactive settings UI (`/guardrails:settings`). Advanced users can edit the settings file directly:

- Global: `~/.pi/agent/extensions/guardrails.json`
- Project: `.pi/extensions/guardrails.json`

Project settings apply only after Pi trusts the folder (`/trust`, then restart Pi). Until then, untrusted project files are ignored and left unchanged, while global settings and built-in protections still apply. Set `pathAccess.alwaysScope` to `"global"` to save "always" path grants without trusting the project.

Approval prompts wait for `prompts.inputGuardMs` milliseconds of input inactivity before accepting an answer (default `1000`). Each keypress restarts the delay, preventing keystrokes intended for the editor from answering a prompt that just opened. Set it to `0` to disable the guard.

`shellTools` lists tools besides `bash` and `powershell` that run bash commands, so their commands get the same checks. Each entry names the inputs that hold the command and, optionally, the folder it runs in. `job_start` is included by default:

```json
{
  "shellTools": {
    "job_start": { "command": "command", "cwd": "cwd" }
  }
}
```

A command that runs in another folder is checked as `cd '<folder>' && <command>`, so approving it there does not approve it anywhere else.

Saved files include a `$schema` field for editor autocomplete and validation; the schema is committed at [`schema.json`](schema.json).

## Similar but different

Pi is designed to make agent safety extensible. Guardrails focuses on deterministic, configurable file policies, path access control, and dangerous-command prompts. See [pi.dev/packages](https://pi.dev/packages) for the full registry.

Closest alternatives:

- [@gotgenes/pi-permission-system](https://pi.dev/packages/%40gotgenes/pi-permission-system): broad permission enforcement for Pi tool calls.
- [@vtstech/pi-security](https://pi.dev/packages/%40vtstech/pi-security): command, path, network, mode, and audit controls.
- [@casualjim/pi-heimdall](https://pi.dev/packages/%40casualjim/pi-heimdall): secret exposure guards, command policies, protected `.env` files, and a sandbox guard.
- [pi-sandbox](https://pi.dev/packages/pi-sandbox): OS-level sandboxing for bash, with allow/deny checks and prompts for file tools.
- [pi-container-sandbox](https://pi.dev/packages/pi-container-sandbox): runs read, write, edit, bash, and user bash operations inside a container session.

You can also make your own: start from the [Pi permission gate example](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/examples/extensions/permission-gate.ts) and ask Pi to customize it for your workflow.

## Development

```bash
pnpm test         # Run tests
pnpm test:watch   # Run tests in watch mode
pnpm typecheck    # Type check
pnpm lint         # Lint
pnpm format       # Format
pnpm gen:schema   # Regenerate schema.json
pnpm check:schema # Verify schema.json is current
```
