import { Plugin } from "@opencode/plugin/tui"
import { openRoleMenu, setupTui } from "./menu.ts"

export { openRoleMenu, setupTui }

export default Plugin.define({
  id: "allonsy.tui",
  setup: setupTui,
})
