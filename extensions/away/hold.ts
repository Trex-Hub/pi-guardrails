import { resolve } from "node:path";
import type { Action } from "../../src/core/types";
import type { ShellToolConfig } from "../../src/shared/config/types";
import { shellCall } from "../../src/shared/shell-tools";

/** The action a held tool call stands for, in the shape `action-blocked` listeners expect. */
export function pausedHoldAction(
  toolName: string,
  input: Record<string, unknown>,
  cwd: string,
  shellTools?: Record<string, ShellToolConfig>,
): Action {
  const shell = shellCall(toolName, input, cwd, shellTools);
  if (shell) {
    return { kind: "command", command: shell.command, origin: toolName };
  }
  const raw = input.file_path ?? input.path;
  if (typeof raw === "string" && raw.trim()) {
    return { kind: "file", path: resolve(cwd, raw.trim()), origin: toolName };
  }
  return { kind: "command", command: toolName, origin: toolName };
}
