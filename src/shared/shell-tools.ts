import { resolveFromCwd } from "../core/paths";
import type { ShellToolConfig } from "./config/types";

/** A tool call that runs a shell command. */
export interface ShellCall {
  shell: "bash" | "powershell";
  /** The command to check. Starts with `cd` when it runs outside the session's folder. */
  command: string;
  /** Absolute folder the command runs in. */
  cwd: string;
}

export function isShellTool(
  toolName: string,
  shellTools: Record<string, ShellToolConfig> = {},
): boolean {
  return (
    toolName === "bash" ||
    toolName === "powershell" ||
    Object.hasOwn(shellTools, toolName)
  );
}

/**
 * The shell command a tool call runs, or undefined when the tool runs none.
 *
 * A call with its own folder is checked as `cd '<folder>' && <command>`, the
 * way it would be written in bash. Prompts then show the folder, and approving
 * a command in one folder does not approve it in another.
 */
export function shellCall(
  toolName: string,
  input: Record<string, unknown>,
  cwd: string,
  shellTools: Record<string, ShellToolConfig> = {},
): ShellCall | undefined {
  if (toolName === "bash" || toolName === "powershell") {
    return { shell: toolName, command: String(input.command ?? ""), cwd };
  }

  if (!Object.hasOwn(shellTools, toolName)) return undefined;
  const tool = shellTools[toolName];
  if (typeof tool?.command !== "string") return undefined;

  const command = String(input[tool.command] ?? "");
  const folder = tool.cwd ? input[tool.cwd] : undefined;
  const commandCwd =
    typeof folder === "string" ? resolveFromCwd(folder, cwd) : cwd;
  if (commandCwd === cwd) return { shell: "bash", command, cwd };

  const quoted = `'${commandCwd.replaceAll("'", "'\\''")}'`;
  return {
    shell: "bash",
    command: `cd ${quoted} && ${command}`,
    cwd: commandCwd,
  };
}
