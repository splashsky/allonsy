import { Rpc } from "@opencode/plugin/rpc"
import type { RoleModels } from "./roles.ts"

const roleModelSchema = {
  type: "object",
  properties: {
    id: { type: "string", minLength: 1 },
    name: { type: "string" },
  },
  required: ["id"],
  additionalProperties: false,
} as const

const roleModelsSchema = {
  type: "object",
  properties: {
    implementer: { type: "array", items: roleModelSchema },
    reviewer: { type: "array", items: roleModelSchema },
    problemSolver: { type: "array", items: roleModelSchema },
  },
  required: ["implementer", "reviewer", "problemSolver"],
  additionalProperties: false,
} as const

const stateSchema = {
  type: "object",
  properties: {
    roles: roleModelsSchema,
    custom: { type: "boolean" },
    invariantsEnabled: { type: "boolean" },
    invariants: { type: "string" },
    triggers: {
      type: "object",
      additionalProperties: { type: "string" },
    },
  },
  required: ["roles", "custom", "invariantsEnabled", "invariants", "triggers"],
  additionalProperties: false,
} as const

export interface AllonsyState {
  readonly roles: RoleModels
  readonly custom: boolean
  readonly invariantsEnabled: boolean
  readonly invariants: string
  readonly triggers: Record<string, string>
}

export const AllonsyRpc = Rpc.define({
  id: "allonsy",
  methods: {
    getState: {
      input: { type: "object", additionalProperties: false },
      output: stateSchema,
    },
    setRoles: {
      input: {
        type: "object",
        properties: {
          roles: roleModelsSchema,
        },
        required: ["roles"],
        additionalProperties: false,
      },
      output: stateSchema,
    },
    resetRoles: {
      input: { type: "object", additionalProperties: false },
      output: stateSchema,
    },
  },
  events: {
    updated: {
      schema: {
        type: "object",
        properties: {
          roles: roleModelsSchema,
          custom: { type: "boolean" },
        },
        required: ["roles", "custom"],
        additionalProperties: false,
      },
    },
  },
})
