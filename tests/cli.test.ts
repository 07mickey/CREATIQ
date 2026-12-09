import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const CLI_PATH = path.join(REPO_ROOT, "dist", "src", "cli", "index.js");

function runCli(args: string[]) {
  return spawnSync("node", [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
}

describe("CLI Reliability & Error Handling", () => {
  it("returns non-zero exit codes and clear errors for invalid arguments and flags", () => {
    const unknownCmd = runCli(["bogus-cmd"]);
    assert.notEqual(unknownCmd.status, 0);
    assert.match(unknownCmd.stderr, /Unknown command/);

    const unknownFlag = runCli(["validate", "--unknown-flag"]);
    assert.notEqual(unknownFlag.status, 0);
    assert.match(unknownFlag.stderr, /Unknown flag/);

    const missingTaskVal = runCli(["plan", ".", "--task"]);
    assert.notEqual(missingTaskVal.status, 0);
    assert.match(missingTaskVal.stderr, /requires a value/);

    const badTask = runCli(["plan", ".", "--task", "invalid-mode"]);
    assert.notEqual(badTask.status, 0);
    assert.match(badTask.stderr, /Unsupported task mode/);
  });

  it("handles nonexistent paths, malformed resource IDs, and unsupported actions", () => {
    const missingDir = runCli(["inspect", "/tmp/creatiq-nonexistent-path-99999"]);
    assert.notEqual(missingDir.status, 0);
    assert.match(missingDir.stderr, /does not exist/);

    const badResId = runCli(["resources", "check", "BAD_ID!"]);
    assert.notEqual(badResId.status, 0);
    assert.match(badResId.stderr, /Malformed resource identifier/);

    const badAction = runCli(["resources", "check", "shadcn-ui", "--action", "hack"]);
    assert.notEqual(badAction.status, 0);
    assert.match(badAction.stderr, /Unsupported action/);

    const missingQuery = runCli(["resources", "search"]);
    assert.notEqual(missingQuery.status, 0);
    assert.match(missingQuery.stderr, /Missing required search query/);
  });

  it("emits valid JSON for --json errors and --all-actions resource checks", () => {
    const jsonErr = runCli(["resources", "check", "does-not-exist", "--json"]);
    assert.notEqual(jsonErr.status, 0);
    const parsedErr = JSON.parse(jsonErr.stderr) as { error: string };
    assert.match(parsedErr.error, /not found/);

    const allActions = runCli(["resources", "check", "haikei", "--all-actions", "--json"]);
    assert.equal(allActions.status, 0);
    const parsedAll = JSON.parse(allActions.stdout) as Record<string, { finalVerdict: string }>;
    assert.equal(parsedAll.browse.finalVerdict, "ALLOWED");
    assert.equal(parsedAll.redistribute.finalVerdict, "DENIED");
  });
});
