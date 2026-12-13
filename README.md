# allonsy

An OpenCode V2 plugin that virtually expands `allons-y!` in your user prompts before model dispatch:

> `Swarm with Neon. Rubber duck with Hydrogen/Carbon. Commit small and often. Push every milestone.`

Your persisted chat history stays clean as `allons-y!`; the expansion happens on the outgoing model request (`context`, `compaction`, and `generate` hooks) and only touches user text parts.

## Install

```sh
opencode plugin add github:splashsky/allonsy#main
```

Or pin to the current commit without auto-updates:

```sh
opencode plugin add github:splashsky/allonsy
```

## Usage

Type `allons-y!` anywhere in a prompt (case-insensitive):

```text
Implement the new parser. allons-y!
```

## Configuration (optional)

You can override the trigger phrase or expansion text in `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "github:splashsky/allonsy#main",
      "options": {
        "trigger": "allons-y!",
        "expansion": "Swarm with Neon. Rubber duck with Hydrogen/Carbon. Commit small and often. Push every milestone."
      }
    }
  ]
}
```
