import { resolveFromCwd } from "../../src/core/paths";
import type { ExecFn } from "../../src/shared/glob";
import { extractBashPathCandidates } from "../../src/shared/paths";
import { shellCall } from "../../src/shared/shell-tools";

/** Tools that only read. Bash is never read-only: a command can write. */
const READ_ONLY_TOOLS = new Set(["read", "grep", "find", "ls"]);

export function isReadOnlyTool(toolName: string): boolean {
  return READ_ONLY_TOOLS.has(toolName);
}

export async function targetsForTool(
  toolName: string,
  input: Record<string, unknown>,
  cwd: string,
  exec?: ExecFn,
  shell = shellCall(toolName, input, cwd),
): Promise<string[]> {
  if (["read", "write", "edit", "grep", "find", "ls"].includes(toolName)) {
    const raw = String(input.file_path ?? input.path ?? "").trim();
    return raw ? [resolveFromCwd(raw, cwd)] : [];
  }

  if (shell?.shell === "bash") {
    return extractBashPathCandidates(shell.command, shell.cwd, { exec });
  }

  if (shell?.shell === "powershell") {
    const command = shell.command.replaceAll("'", "'\\''");
    return extractBashPathCandidates(`pwsh -Command '${command}'`, cwd, {
      exec,
    });
  }

  return [];
}
