# allonsy

An OpenCode V2 plugin that virtually expands short posh trigger words in your user prompts before model dispatch.

Your persisted chat history stays clean (you still see `allons-y!`, `nonpareil!`, `carte blance!`, etc.); the expansion happens on outgoing model requests (`context`, `compaction`, and `generate` hooks) and only touches user text parts.

## Triggers

All triggers match case-insensitively and can be stacked in the same prompt:

| Trigger | Virtual expansion |
| --- | --- |
| `allons-y!` | Swarm with Neon. Rubber duck with Hydrogen/Carbon. Commit small and often. Push every milestone. |
| `nonpareil!` | No artificial limits or caps. Audit performance and correctness. |
| `veritas!` | Prove every change with real tests and execution. Verify edge cases; never assume. |
| `laconic!` | Keep it minimal. Simplest clean design, tight diff, remove dead code, no bloat. |
| `maquette!` | Design before editing. Outline the plan, tradeoffs, and invariants first. |
| `bravura!` | Finish end-to-end without stopping early. Resolve every failure and cleanup item until everything passes. |
| `j'accuse!` | Review adversarially. Try to break it—hunt for bugs, race conditions, security flaws, and weak assumptions. |
| `carte blance!` / `carte blanche!` | Expands to **all** of the above combined. |

## Install

```sh
opencode plugin add github:splashsky/allonsy#main
```

Or pin to the current commit without auto-updates:

```sh
opencode plugin add github:splashsky/allonsy
```

## Usage

Drop one or more triggers anywhere in a prompt:

```text
Implement the new parser. allons-y! nonpareil!
```

Or trigger everything at once:

```text
Build the sync engine. carte blance!
```

## Configuration (optional)

Add or override triggers in `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "github:splashsky/allonsy#main",
      "options": {
        "triggers": {
          "presto!": "Optimize for latency and startup time."
        }
      }
    }
  ]
}
```
