import type {
  ExtensionAPI,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { createMock } from "@golevelup/ts-vitest";
import { vol } from "memfs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import guardrails from "../extensions/guardrails";
import pathAccess from "../extensions/path-access";
import permissionGate from "../extensions/permission-gate";
import { configLoader, type GuardrailsConfig } from "../src/shared/config";

const CWD = "/work/project";

type Handler = (
  event: unknown,
  ctx: ExtensionContext,
) => Promise<{ block?: boolean; reason?: string } | undefined>;

/** Loads all three checks. `call` returns the block reason, if any. */
async function setup(config: GuardrailsConfig = {}, answer?: string) {
  const pi = createMock<ExtensionAPI>();
  pi.exec.mockResolvedValue({ code: 1, stdout: "", stderr: "", killed: false, truncated: false });
  await guardrails(pi);
  await pathAccess(pi);
  await permissionGate(pi);
  // Loading an extension reloads the config, so settings go in afterwards.
  await configLoader.save("memory", {
    features: { policies: true, permissionGate: true, pathAccess: true },
    pathAccess: { mode: "block" },
    ...config,
  });
  const handlers = (pi.on.mock.calls as unknown[][])
    .filter(([event]) => event === "tool_call")
    .map(([, handler]) => handler as Handler);
  const custom = vi.fn().mockResolvedValue(answer);
  const ctx = createMock<ExtensionContext>({
    cwd: CWD,
    hasUI: answer !== undefined,
    ui: { custom },
  });

  const call = async (toolName: string, input: Record<string, unknown>) => {
    for (const handler of handlers) {
      const result = await handler(
        { type: "tool_call", toolCallId: "call", toolName, input },
        ctx,
      );
      if (result?.block) return result.reason;
    }
    return undefined;
  };
  return { call, custom };
}

beforeEach(() => {
  vol.fromJSON({
    "/work/project/.env": "SECRET=1",
    "/work/project/app/secret.key": "",
    "/work/project/app/main.ts": "",
    "/work/other/.env": "SECRET=1",
    "/work/other/notes.txt": "",
    "/etc/passwd": "",
  });
});

describe("shell tools", () => {
  it.each([
    ["cat .env", true],
    ["cat /etc/passwd", true],
    ["sudo ls", true],
    ["rm -rf build", true],
    ["npm test", false],
    ["cat app/main.ts", false],
  ])("gives %s the same result in bash and job_start", async (command, blocked) => {
    const { call } = await setup();
    const viaBash = await call("bash", { command });

    expect(viaBash !== undefined).toBe(blocked);
    expect(await call("job_start", { command, name: "job" })).toBe(viaBash);
  });

  it.each([
    ["cat .env", undefined, true],
    ["cat /etc/passwd", undefined, true],
    ["sudo ls", undefined, true],
    ["cat notes.txt", "/work/other", true],
    ["npm test", undefined, false],
  ])("checks job_start in away mode: %s in %s", async (command, cwd, blocked) => {
    const { call } = await setup({
      away: { mode: "always", lowRisk: "defer" },
      pathAccess: { mode: "ask" },
    });
    const reason = await call("job_start", { command, cwd });

    expect(reason !== undefined).toBe(blocked);
  });

  it("checks a job in another folder like cd in bash", async () => {
    const { call } = await setup();
    const command = "cat notes.txt";
    const viaBash = await call("bash", {
      command: `cd '/work/other' && ${command}`,
    });

    expect(viaBash).toContain("/work/other");
    expect(await call("job_start", { command, cwd: "/work/other" })).toBe(
      viaBash,
    );
  });

  it("resolves relative paths against the job's folder", async () => {
    const { call } = await setup({
      policies: {
        rules: [
          {
            id: "keys",
            patterns: [{ pattern: "app/secret.key" }],
            protection: "noAccess",
          },
        ],
      },
    });

    expect(
      await call("job_start", { command: "cat secret.key", cwd: "app" }),
    ).toContain("app/secret.key");
    expect(
      await call("job_start", { command: "cat ../app/main.ts", cwd: "app" }),
    ).toBeUndefined();
    expect(
      await call("job_start", { command: "cat ../../other/.env", cwd: "app" }),
    ).toBeDefined();
  });

  it("keeps a session approval to the folder it was given in", async () => {
    const { call, custom } = await setup(
      { pathAccess: { mode: "allow" } },
      "allow-session",
    );
    const command = "rm -rf build";

    await call("job_start", { command });
    await call("job_start", { command });
    await call("bash", { command });
    expect(custom).toHaveBeenCalledTimes(1);

    await call("job_start", { command, cwd: "/work/other" });
    expect(custom).toHaveBeenCalledTimes(2);
  });

  it("does not exempt cleanup in another folder", async () => {
    const { call } = await setup({
      pathAccess: { mode: "allow" },
      permissionGate: { allowSafeCleanup: true },
    });
    const command = "rm -rf node_modules";

    expect(await call("job_start", { command })).toBeUndefined();
    expect(
      await call("job_start", { command, cwd: "/work/other" }),
    ).toBeDefined();
  });

  it("checks tools added in settings and skips the rest", async () => {
    const { call } = await setup({
      shellTools: { run_remote: { command: "script" } },
    });

    expect(await call("run_remote", { script: "sudo ls" })).toBeDefined();
    expect(await call("job_start", { command: "sudo ls" })).toBeDefined();
    expect(await call("job_stop", { command: "sudo ls" })).toBeUndefined();
  });
});
