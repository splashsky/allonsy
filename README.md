# allonsy

A portable, two-tier OpenCode V2 plugin for engineering discipline:

1. **Tier 1 — Always-on baseline invariants (~120 cached tokens)**: injected once into the stable system prompt (`context` hook) so every session gets your default posture across every project with prompt-cache reuse and built-in proportionality + anti-recursion guards.
2. **Tier 2 — On-demand posh triggers**: virtually expand short trigger words in user prompts before model dispatch (`context`, `compaction`, and `generate` hooks) while keeping your persisted chat history clean.

## Install

One command on any OpenCode install:

```sh
opencode plugin add github:splashsky/allonsy#main
```

Or pin to the current commit without auto-updates:

```sh
opencode plugin add github:splashsky/allonsy
```

## Tier 1: Always-on invariants

Added to the system prompt on every model turn (static string, KV-cached across turns):

- **Proportionality**: handle questions and small edits directly—no planning preambles, extra turns, or subagents. Reserve plans, parallel implementation & mutual review (Gemini 4 Neon and DeepSeek V4.1 Flash 1214), and adversarial review (Hydrogen primarily; Carbon only in exceptional cases) for substantial, risky, or clearly parallel work; never delegate recursively from subagents.
- **Minimal & uncapped**: simplest clean design, tight diffs, delete dead code; no artificial limits or caps.
- **Verify & finish**: watch edge cases, perf, and correctness as you write; prove changes with real targeted tests/runs and fix failures before stopping.

## Tier 2: On-demand triggers

All triggers match case-insensitively in user text parts and can be stacked in the same prompt:

| Trigger | Virtual expansion |
| --- | --- |
| `allons-y!` | Swarm implementation and cross-review each other with Gemini 4 Neon and DeepSeek V4.1 Flash 1214. Use Hydrogen as primary adversarial reviewer (Carbon only in exceptional cases). Commit small and often. Push every milestone. |
| `nonpareil!` | No artificial limits or caps. Audit performance and correctness. |
| `veritas!` | Prove every change with real tests and execution. Verify edge cases; never assume. |
| `laconic!` | Keep it minimal. Simplest clean design, tight diff, remove dead code, no bloat. |
| `maquette!` | Design before editing. Outline the plan, tradeoffs, and invariants first. |
| `bravura!` | Finish end-to-end without stopping early. Resolve every failure and cleanup item until everything passes. |
| `j'accuse!` | Review adversarially with Hydrogen as primary reviewer (Carbon only in exceptional cases). Try to break it—hunt for bugs, race conditions, security flaws, and weak assumptions. |
| `carte blanche!` | Expands to **all** of the above combined. |

## Usage

Just work normally—Tier 1 invariants apply automatically without turning simple tasks into multi-agent cascades.

When you want explicit extra gear, drop one or more triggers anywhere in a prompt:

```text
Implement the new parser. allons-y! nonpareil!
```

Or trigger everything at once:

```text
Build the sync engine. carte blanche!
```

## Configuration (optional)

Override or disable the baseline invariants, or add/override triggers in `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "github:splashsky/allonsy#main",
      "options": {
        "invariants": true, // or a custom string, or false to disable Tier 1
        "triggers": {
          "presto!": "Optimize for latency and startup time."
        }
      }
    }
  ]
}
```
