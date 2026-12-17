# allonsy

A portable, two-tier OpenCode V2 plugin for engineering discipline with a built-in visual menu to configure your core role models live:

1. **Tier 1 — Always-on baseline invariants (~120 cached tokens)**: injected once into the stable system prompt (`context` hook) so every session gets your default posture across every project with prompt-cache reuse and built-in proportionality + anti-recursion guards.
2. **Tier 2 — On-demand posh triggers**: virtually expand short trigger words in user prompts before model dispatch (`context`, `compaction`, and `generate` hooks) while keeping your persisted chat history clean.
3. **Interactive role-model picker (`/allonsy` / `/roles`)**: assign one or multiple models (and optional `#variant` levels) to **Implementer**, **Reviewer**, and **Problem-Solver** without ever editing prompts manually.

## Install

One command on any OpenCode install (loads server, TUI, and RPC parts automatically):

```sh
opencode plugin add github:splashsky/allonsy#main
```

Or pin to the current commit without auto-updates:

```sh
opencode plugin add github:splashsky/allonsy
```

## Configure role models (Visual Menu)

Run `/allonsy` (or `/roles`), or open the Command Palette (`Ctrl+P`) and select **Allonsy: Configure role models**.

| Role | Purpose | Default |
| --- | --- | --- |
| **Implementer** | Primary implementers (peer-review each other when multiple are selected) | `Gemini 4 Neon`, `DeepSeek V4.1 Flash 1214` |
| **Reviewer** | Primary adversarial reviewer & rubber-duck | `Gemini 4 Hydrogen` |
| **Problem-Solver** | Hardcore adversarial reviewer for exceptional cases | `Gemini 4 Carbon` |

Inside any role picker:
- **Search** across all enabled chat models from your active OpenCode providers.
- **Enter / click** a model to toggle it on or off for that role (supports 0, 1, or multiple models per role).
- **`Ctrl+V`** on a model to pick a reasoning/effort variant (e.g. `#high`, `#xhigh`, `#max`).
- **`Ctrl+X`** to clear all models for that role, or **`+ Add custom model...`** to enter any custom ID.
- **Preview generated prompts** from the main menu to inspect the exact Tier 1 invariants and Tier 2 expansions currently active.

Changes persist immediately in OpenCode plugin storage and apply on the next model turn across sessions—no restart or prompt edits required.

## Tier 1: Always-on invariants

Generated dynamically from your configured roles and added to the system prompt on every model turn (KV-cached across turns). With default roles:

- **Proportionality**: handle questions and small edits directly—no planning preambles, extra turns, or subagents. Reserve plans, parallel implementation & mutual review (Gemini 4 Neon and DeepSeek V4.1 Flash 1214), and adversarial review (Gemini 4 Hydrogen primarily; Gemini 4 Carbon only in exceptional cases) for substantial, risky, or clearly parallel work; never delegate recursively from subagents.
- **Minimal & uncapped**: simplest clean design, tight diffs, delete dead code; no artificial limits or caps.
- **Verify & finish**: watch edge cases, perf, and correctness as you write; prove changes with real targeted tests/runs and fix failures before stopping.

## Tier 2: On-demand triggers

All triggers match case-insensitively in user text parts and can be stacked in the same prompt (`allons-y!` and `j'accuse!` automatically reflect your current role models):

| Trigger | Virtual expansion (default roles) |
| --- | --- |
| `allons-y!` | Swarm implementation and cross-review each other with Gemini 4 Neon and DeepSeek V4.1 Flash 1214. Use Gemini 4 Hydrogen as primary adversarial reviewer (Gemini 4 Carbon only in exceptional cases). Commit small and often. Push every milestone. |
| `nonpareil!` | No artificial limits or caps. Audit performance and correctness. |
| `veritas!` | Prove every change with real tests and execution. Verify edge cases; never assume. |
| `laconic!` | Keep it minimal. Simplest clean design, tight diff, remove dead code, no bloat. |
| `maquette!` | Design before editing. Outline the plan, tradeoffs, and invariants first. |
| `bravura!` | Finish end-to-end without stopping early. Resolve every failure and cleanup item until everything passes. |
| `j'accuse!` | Review adversarially with Gemini 4 Hydrogen as primary reviewer (Gemini 4 Carbon only in exceptional cases). Try to break it—hunt for bugs, race conditions, security flaws, and weak assumptions. |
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

Set baseline role models, override or disable Tier 1 invariants, or add/override triggers in `opencode.json(c)`. Interactive changes saved via `/allonsy` take precedence until reset.

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "github:splashsky/allonsy#main",
      "options": {
        "roles": {
          "implementer": [
            { "id": "github-copilot/gemini-4-neon", "name": "Gemini 4 Neon" },
            { "id": "opencode-go/deepseek-v4.1-flash#high", "name": "DeepSeek V4.1 Flash 1214" }
          ],
          "reviewer": ["github-copilot/gemini-4-hydrogen"],
          "problemSolver": ["github-copilot/gemini-4-carbon"]
        },
        "invariants": true, // or a custom string, or false to disable Tier 1
        "triggers": {
          "presto!": "Optimize for latency and startup time."
        }
      }
    }
  ]
}
```
