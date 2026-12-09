#!/usr/bin/env node
import path from "node:path";
import { validateFrameworkRoot } from "../validator/index.js";
import { formatInspectionReport, inspectProject } from "../inspector/index.js";
import { recommendSkills, type TaskType } from "../skills/index.js";
import {
  ALL_RESOURCE_ACTIONS,
  evaluateAllResourceActions,
  evaluateResourceGovernance,
  loadResourceCatalog,
  searchResources,
  type ResourceAction,
} from "../resources/index.js";
import { formatExecutionPlan, generateExecutionPlan } from "../compiler/index.js";

const FRAMEWORK_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const VALID_TASKS = new Set<TaskType>(["create", "audit", "redesign", "general"]);
const VALID_ACTIONS = new Set<string>(ALL_RESOURCE_ACTIONS);
const RESOURCE_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

function printUsage(): void {
  console.log(`CREATIQ CLI (Phase 2B.1 — Intelligence & Planning)
Usage:
  creatiq validate [--json]
  creatiq inspect [path] [--json]
  creatiq plan [path] [--task create|audit|redesign|general] [--json]
  creatiq skills list [path] [--json]
  creatiq resources list [--category <category>] [--json]
  creatiq resources search <query> [--category <category>] [--json]
  creatiq resources check <id> [--action <action>] [--all-actions] [--json]
`);
}

function fail(message: string, jsonFlag: boolean): never {
  if (jsonFlag) {
    console.error(JSON.stringify({ error: message }, null, 2));
  } else {
    console.error(`Error: ${message}`);
  }
  process.exitCode = 1;
  throw new CliExitError();
}

class CliExitError extends Error {
  constructor() {
    super("CLI_EXIT");
  }
}

interface ParsedFlags {
  flags: Map<string, string | boolean>;
  positionals: string[];
}

function parseArgs(
  rawArgs: string[],
  valueFlags: Set<string>,
  booleanFlags: Set<string>,
  jsonFlag: boolean
): ParsedFlags {
  const flags = new Map<string, string | boolean>();
  const positionals: string[] = [];

  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (arg.startsWith("-")) {
      if (booleanFlags.has(arg)) {
        flags.set(arg, true);
      } else if (valueFlags.has(arg)) {
        const next = rawArgs[i + 1];
        if (!next || next.startsWith("-")) {
          fail(`Flag "${arg}" requires a value.`, jsonFlag);
        }
        flags.set(arg, next);
        i++;
      } else {
        fail(`Unknown flag "${arg}".`, jsonFlag);
      }
    } else {
      positionals.push(arg);
    }
  }

  return { flags, positionals };
}

const args = process.argv.slice(2);
const command = args[0];
const jsonFlag = args.includes("--json");

if (!command || command === "--help" || command === "-h") {
  printUsage();
} else {
  runCommand();
}

function runCommand(): void {
try {
  if (command === "validate") {
    const parsed = parseArgs(args.slice(1), new Set(), new Set(["--json"]), jsonFlag);
    if (parsed.positionals.length > 0) {
      fail(`Unexpected argument "${parsed.positionals[0]}" for "validate".`, jsonFlag);
    }
    const result = validateFrameworkRoot(FRAMEWORK_ROOT);
    if (jsonFlag) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        `Checked ${result.filesChecked} descriptor/module files and ${result.linksChecked} internal links.`
      );
      if (result.valid) {
        console.log("Validation PASSED: 0 issues.");
      } else {
        console.error(`Validation FAILED with ${result.issues.length} issue(s):`);
        for (const issue of result.issues) {
          console.error(`  [${issue.code}] ${issue.file}: ${issue.message}`);
        }
      }
    }
    process.exitCode = result.valid ? 0 : 1;
    return;
  }

  if (command === "inspect") {
    const parsed = parseArgs(args.slice(1), new Set(), new Set(["--json"]), jsonFlag);
    if (parsed.positionals.length > 1) {
      fail(`Too many positional arguments for "inspect".`, jsonFlag);
    }
    const targetArg = parsed.positionals[0] ?? process.cwd();
    const profile = inspectProject(targetArg, { frameworkRoot: FRAMEWORK_ROOT });
    if (jsonFlag) {
      console.log(JSON.stringify(profile, null, 2));
    } else {
      console.log(formatInspectionReport(profile));
    }
    process.exitCode = 0;
    return;
  }

  if (command === "plan") {
    const parsed = parseArgs(
      args.slice(1),
      new Set(["--task"]),
      new Set(["--json"]),
      jsonFlag
    );
    if (parsed.positionals.length > 1) {
      fail(`Too many positional arguments for "plan".`, jsonFlag);
    }
    const taskRaw = (parsed.flags.get("--task") as string | undefined) ?? "general";
    if (!VALID_TASKS.has(taskRaw as TaskType)) {
      fail(
        `Unsupported task mode "${taskRaw}". Expected one of: create, audit, redesign, general.`,
        jsonFlag
      );
    }
    const targetArg = parsed.positionals[0] ?? process.cwd();
    const plan = generateExecutionPlan(targetArg, {
      frameworkRoot: FRAMEWORK_ROOT,
      task: taskRaw as TaskType,
    });
    if (jsonFlag) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log(formatExecutionPlan(plan));
    }
    process.exitCode = 0;
    return;
  }

  if (command === "skills") {
    const sub = args[1];
    if (sub !== "list") {
      fail(`Unknown or missing subcommand for "skills". Expected: list.`, jsonFlag);
    }
    const parsed = parseArgs(args.slice(2), new Set(), new Set(["--json"]), jsonFlag);
    if (parsed.positionals.length > 1) {
      fail(`Too many positional arguments for "skills list".`, jsonFlag);
    }
    const targetArg = parsed.positionals[0] ?? process.cwd();
    const profile = inspectProject(targetArg, { frameworkRoot: FRAMEWORK_ROOT });
    const report = recommendSkills(profile, FRAMEWORK_ROOT);
    if (jsonFlag) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`CREATIQ Canonical Modules (${report.catalogCount}):`);
      for (const s of report.allCatalogSkills) {
        console.log(
          `  - ${s.id} (${s.kind}) | installed=${s.installed}, activated=${s.activated}`
        );
      }
    }
    process.exitCode = 0;
    return;
  }

  if (command === "resources") {
    const sub = args[1];
    const catalog = loadResourceCatalog(FRAMEWORK_ROOT);

    if (sub === "list") {
      const parsed = parseArgs(
        args.slice(2),
        new Set(["--category"]),
        new Set(["--json"]),
        jsonFlag
      );
      if (parsed.positionals.length > 0) {
        fail(`Unexpected argument "${parsed.positionals[0]}" for "resources list".`, jsonFlag);
      }
      const category = parsed.flags.get("--category") as string | undefined;
      const filtered = category ? catalog.filter((r) => r.category === category) : catalog;
      if (jsonFlag) {
        console.log(JSON.stringify(filtered, null, 2));
      } else {
        console.log(`CREATIQ Resource Catalog (${filtered.length}):`);
        for (const r of filtered) {
          console.log(
            `  - ${r.id} (${r.category}) | ${r.capability_class} | status=${r.verification_status}`
          );
        }
      }
      process.exitCode = 0;
      return;
    }

    if (sub === "search") {
      const parsed = parseArgs(
        args.slice(2),
        new Set(["--category"]),
        new Set(["--json"]),
        jsonFlag
      );
      const query = parsed.positionals[0];
      if (!query) {
        fail(`Missing required search query for "resources search <query>".`, jsonFlag);
      }
      const category = parsed.flags.get("--category") as string | undefined;
      const matches = searchResources(catalog, query, category);
      if (jsonFlag) {
        console.log(JSON.stringify(matches, null, 2));
      } else {
        console.log(`Matches for "${query}" (${matches.length}):`);
        for (const r of matches) {
          console.log(
            `  - ${r.id} (${r.category}) | ${r.capability_class} | status=${r.verification_status}`
          );
        }
      }
      process.exitCode = 0;
      return;
    }

    if (sub === "check") {
      const parsed = parseArgs(
        args.slice(2),
        new Set(["--action"]),
        new Set(["--json", "--all-actions"]),
        jsonFlag
      );
      const id = parsed.positionals[0];
      if (!id) {
        fail(`Missing required resource ID for "resources check <id>".`, jsonFlag);
      }
      if (!RESOURCE_ID_RE.test(id)) {
        fail(
          `Malformed resource identifier "${id}". Expected lowercase alphanumeric slugs with hyphens.`,
          jsonFlag
        );
      }
      const res = catalog.find((r) => r.id === id);
      if (!res) {
        fail(`Resource "${id}" not found in catalog.`, jsonFlag);
      }

      if (parsed.flags.get("--all-actions")) {
        const all = evaluateAllResourceActions(res, { targetProject: process.cwd() });
        if (jsonFlag) {
          console.log(JSON.stringify(all, null, 2));
        } else {
          console.log(`Resource: ${res.name} (${res.id}) — All 8 Actions`);
          for (const act of ALL_RESOURCE_ACTIONS) {
            const ev = all[act];
            console.log(
              `  - ${act}: ${ev.finalVerdict}${
                ev.restrictingGate ? ` (gate=${ev.restrictingGate})` : ""
              }`
            );
          }
        }
        process.exitCode = 0;
        return;
      }

      const actionRaw = (parsed.flags.get("--action") as string | undefined) ?? "reuse";
      if (!VALID_ACTIONS.has(actionRaw)) {
        fail(
          `Unsupported action "${actionRaw}". Expected one of: ${ALL_RESOURCE_ACTIONS.join(", ")}.`,
          jsonFlag
        );
      }
      const verdict = evaluateResourceGovernance(res, actionRaw as ResourceAction, {
        targetProject: process.cwd(),
      });
      if (jsonFlag) {
        console.log(JSON.stringify(verdict, null, 2));
      } else {
        console.log(`Resource: ${res.name} (${res.id}) | Action: ${actionRaw}`);
        console.log(`Final Verdict: ${verdict.finalVerdict}`);
        console.log(`Restricting Gate: ${verdict.restrictingGate ?? "none"}`);
        console.log(`Gates: ${JSON.stringify(verdict.gates)}`);
        if (verdict.reasons.length > 0) console.log(`Reasons: ${verdict.reasons.join(" | ")}`);
        if (verdict.requiredNextStep) console.log(`Next Step: ${verdict.requiredNextStep}`);
      }
      process.exitCode = 0;
      return;
    }

    fail(`Unknown or missing subcommand for "resources". Expected: list | search | check.`, jsonFlag);
  }

  fail(`Unknown command "${command}". Run with --help for usage.`, jsonFlag);
} catch (err) {
  if (err instanceof CliExitError) return;
  fail(err instanceof Error ? err.message : String(err), jsonFlag);
}
}
