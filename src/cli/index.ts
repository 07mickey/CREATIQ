#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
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
import { formatExecutionPlan, generateExecutionPlan, type AdapterTarget } from "../compiler/index.js";
import {
  applyInstallationPlan,
  applyUninstall,
  getInstallationStatus,
  planInstallation,
  planUninstall,
  recordExplicitApproval,
  recoverInstallation,
  rollbackInstallation,
  revokeApprovalInProject,
} from "../installer/index.js";

const FRAMEWORK_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const VALID_TASKS = new Set<TaskType>(["create", "audit", "redesign", "general"]);
const VALID_ACTIONS = new Set<string>(ALL_RESOURCE_ACTIONS);
const VALID_TARGETS = new Set<AdapterTarget>(["antigravity", "claude-code", "agents-md"]);
const RESOURCE_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

function getPackageVersion(): string {
  try {
    const raw = fs.readFileSync(path.join(FRAMEWORK_ROOT, "package.json"), "utf8");
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version ?? "0.1.0";
  } catch {
    return "0.1.0";
  }
}

const PKG_VERSION = getPackageVersion();

function printUsage(): void {
  console.log(`CREATIQ v${PKG_VERSION} — Design and Creation Intelligence Framework
Usage:
  creatiq validate [--json]
  creatiq inspect [path] [--json]
  creatiq plan [path] [--task create|audit|redesign|general] [--json]
  creatiq install [path] [--target antigravity|claude-code|agents-md] [--plan|--apply|--status|--recover|--rollback <op-id>] [--resource <id>] [--resource-version <ver>] [--confirm-merge] [--json]
  creatiq uninstall [path] [--operation <op-id>] [--confirm] [--json]
  creatiq approvals list [path] [--json]
  creatiq approvals grant [path] --resource <id> --action <action> [--version <ver>] [--env <env>] [--expires <iso>] [--security-reviewed] [--confirm|--reject] [--json]
  creatiq approvals revoke [path] <approval-id> [--json]
  creatiq skills list [path] [--json]
  creatiq resources list [--category <category>] [--json]
  creatiq resources search <query> [--category <category>] [--json]
  creatiq resources check <id> [--action <action>] [--all-actions] [--json]

Examples:
  creatiq inspect .
  creatiq install ./my-app --target antigravity
  creatiq install ./my-app --target antigravity --apply
  creatiq approvals grant ./my-app --resource threejs --action install --version 0.170.0 --confirm
  creatiq uninstall ./my-app
  creatiq uninstall ./my-app --confirm
`);
}

class CliExitError extends Error {
  constructor() {
    super("CLI_EXIT");
  }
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
  void runCommand();
}

async function runCommand(): Promise<void> {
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

    if (command === "install") {
      const parsed = parseArgs(
        args.slice(1),
        new Set(["--target", "--resource", "--resource-version", "--rollback", "--task"]),
        new Set(["--plan", "--apply", "--status", "--recover", "--confirm-merge", "--json"]),
        jsonFlag
      );
      const targetProject = parsed.positionals[0] ?? process.cwd();

      if (parsed.flags.get("--recover")) {
        const rec = recoverInstallation(targetProject);
        if (jsonFlag) {
          console.log(JSON.stringify(rec, null, 2));
        } else {
          console.log(`Recovery (${rec.operationId}): ${rec.status}`);
          console.log(
            `  Restored: ${rec.restoredFiles.length}, Removed: ${rec.removedFiles.length}, LockCleared: ${rec.lockCleared}`
          );
          if (rec.conflicts.length > 0) console.log(`  Conflicts: ${rec.conflicts.join(" | ")}`);
          if (rec.errors.length > 0) console.log(`  Errors: ${rec.errors.join(" | ")}`);
        }
        process.exitCode = rec.status === "ROLLED_BACK" ? 0 : 1;
        return;
      }

      if (parsed.flags.get("--status")) {
        const status = getInstallationStatus(targetProject);
        if (jsonFlag) {
          console.log(JSON.stringify(status, null, 2));
        } else {
          console.log(`Installation State (${status.exists ? "present" : "not initialized"}):`);
          console.log(`  Installed Resources: ${status.state.installedResources.length}`);
          console.log(`  Approval Records:    ${status.state.approvalRecords.length}`);
          console.log(`  Operations:          ${status.state.installationOperations.length}`);
          console.log(`  Backups:             ${status.state.backups.length}`);
        }
        process.exitCode = 0;
        return;
      }

      const rollbackOpId = parsed.flags.get("--rollback") as string | undefined;
      if (rollbackOpId) {
        const rb = rollbackInstallation(targetProject, rollbackOpId);
        if (jsonFlag) {
          console.log(JSON.stringify(rb, null, 2));
        } else {
          console.log(`Rollback (${rb.operationId}): ${rb.status}`);
          console.log(`  Restored: ${rb.restoredFiles.length}, Removed: ${rb.removedFiles.length}`);
          if (rb.conflicts.length > 0) console.log(`  Conflicts: ${rb.conflicts.join(" | ")}`);
          if (rb.errors.length > 0) console.log(`  Errors: ${rb.errors.join(" | ")}`);
        }
        process.exitCode = rb.status === "rolled_back" ? 0 : 1;
        return;
      }

      const adapterRaw = (parsed.flags.get("--target") as string | undefined) ?? "antigravity";
      if (!VALID_TARGETS.has(adapterRaw as AdapterTarget)) {
        fail(
          `Unsupported adapter target "${adapterRaw}". Expected: antigravity, claude-code, agents-md.`,
          jsonFlag
        );
      }

      const taskRaw = (parsed.flags.get("--task") as string | undefined) ?? "general";
      if (!VALID_TASKS.has(taskRaw as TaskType)) {
        fail(`Unsupported task mode "${taskRaw}".`, jsonFlag);
      }

      const resourceId = parsed.flags.get("--resource") as string | undefined;
      const resourceIds = resourceId ? [resourceId] : [];
      const resourceVersion = parsed.flags.get("--resource-version") as string | undefined;
      if (resourceVersion && !resourceId) {
        fail("--resource-version requires --resource <id>.", jsonFlag);
      }
      const resourceVersions =
        resourceId && resourceVersion ? { [resourceId]: resourceVersion } : undefined;
      const confirmMerge = Boolean(parsed.flags.get("--confirm-merge"));

      if (parsed.flags.get("--apply")) {
        const res = applyInstallationPlan({
          frameworkRoot: FRAMEWORK_ROOT,
          targetProject,
          adapterTarget: adapterRaw as AdapterTarget,
          task: taskRaw as TaskType,
          resourceIds,
          resourceVersions,
          confirmMerge,
        });
        if (jsonFlag) {
          console.log(JSON.stringify(res, null, 2));
        } else {
          console.log(`Apply Result (${res.operationId}): ${res.status}`);
          console.log(`  Changed Files: ${res.changedFiles.length}`);
          console.log(`  Verification Passed: ${res.verificationPassed}`);
          if (res.errors.length > 0) {
            console.error(`  Errors/Blocked: ${res.errors.join(" | ")}`);
          }
        }
        process.exitCode = res.status === "succeeded" ? 0 : 1;
        return;
      }

      const plan = planInstallation({
        frameworkRoot: FRAMEWORK_ROOT,
        targetProject,
        adapterTarget: adapterRaw as AdapterTarget,
        task: taskRaw as TaskType,
        resourceIds,
        resourceVersions,
        allowConfirmedMerge: confirmMerge,
      });
      if (jsonFlag) {
        console.log(JSON.stringify(plan, null, 2));
      } else {
        console.log(`CREATIQ Installation Plan (${plan.planId}) [Preview Only]`);
        console.log(`Target Project: ${plan.targetProject}`);
        console.log(`Adapter Target: ${plan.adapterTarget}`);
        console.log(`Planned Files:  ${plan.plannedFileActions.length}`);
        console.log(`Conflicts:      ${plan.conflicts.length}`);
        console.log(`Adapter Ready to Apply: ${plan.readyToApplyAdapter}`);
        console.log(`All Requested Resources Ready: ${plan.readyToApplyAll}`);
        if (plan.unresolvedQuestions.length > 0) {
          console.log(`Unresolved Questions:`);
          for (const q of plan.unresolvedQuestions) console.log(`  - ${q}`);
        }
      }
      process.exitCode = 0;
      return;
    }

    if (command === "uninstall") {
      const parsed = parseArgs(
        args.slice(1),
        new Set(["--operation"]),
        new Set(["--confirm", "--json"]),
        jsonFlag
      );
      if (parsed.positionals.length > 1) {
        fail(`Too many positional arguments for "uninstall".`, jsonFlag);
      }
      const targetProject = parsed.positionals[0] ?? process.cwd();
      if (!fs.existsSync(targetProject) || !fs.statSync(targetProject).isDirectory()) {
        fail(`Target project directory does not exist: ${targetProject}`, jsonFlag);
      }
      const operationId = parsed.flags.get("--operation") as string | undefined;
      const confirm = Boolean(parsed.flags.get("--confirm"));

      if (!confirm) {
        const plan = planUninstall(targetProject, { operationId });
        if (jsonFlag) {
          console.log(JSON.stringify(plan, null, 2));
        } else {
          console.log(`CREATIQ Uninstall Plan (${plan.planId}) [Preview Only]`);
          console.log(`Target Project: ${plan.targetProject}`);
          console.log(`Has Install:    ${plan.hasInstallation}`);
          console.log(`Planned Items:  ${plan.items.length}`);
          for (const item of plan.items) {
            console.log(`  - [${item.actionType}] ${item.relativePath}`);
          }
          if (plan.conflicts.length > 0) {
            console.log(`Conflicts:`);
            for (const c of plan.conflicts) console.log(`  - ${c}`);
          }
          console.log(`Ready to Apply: ${plan.readyToApply} (pass --confirm to execute)`);
        }
        process.exitCode = 0;
        return;
      }

      const res = applyUninstall(targetProject, { operationId, confirm: true });
      if (jsonFlag) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Uninstall Result (${res.operationId}): ${res.status}`);
        console.log(
          `  Removed Files: ${res.removedFiles.length}, Updated Files: ${res.updatedFiles.length}`
        );
        console.log(`  Verification Passed: ${res.verificationPassed}`);
        if (res.errors.length > 0) {
          console.error(`  Errors/Blocked: ${res.errors.join(" | ")}`);
        }
      }
      process.exitCode = res.status === "succeeded" || res.status === "nothing_to_remove" ? 0 : 1;
      return;
    }

    if (command === "approvals") {
      const sub = args[1];
      if (sub === "list") {
        const parsed = parseArgs(args.slice(2), new Set(), new Set(["--json"]), jsonFlag);
        const targetProject = parsed.positionals[0] ?? process.cwd();
        const { state } = getInstallationStatus(targetProject);
        if (jsonFlag) {
          console.log(JSON.stringify(state.approvalRecords, null, 2));
        } else {
          console.log(`Approval Records (${state.approvalRecords.length}):`);
          for (const a of state.approvalRecords) {
            console.log(
              `  - ${a.id}: ${a.resourceId} (${a.action}, ${a.version}, ${a.environment}) -> ${a.status}`
            );
          }
        }
        process.exitCode = 0;
        return;
      }

      if (sub === "grant") {
        const parsed = parseArgs(
          args.slice(2),
          new Set(["--resource", "--action", "--version", "--env", "--expires"]),
          new Set(["--confirm", "--reject", "--security-reviewed", "--json"]),
          jsonFlag
        );
        if (parsed.positionals.length > 1) {
          fail(`Too many positional arguments for "approvals grant".`, jsonFlag);
        }
        const targetProject = parsed.positionals[0] ?? process.cwd();
        if (!fs.existsSync(targetProject) || !fs.statSync(targetProject).isDirectory()) {
          fail(`Target project directory does not exist: ${targetProject}`, jsonFlag);
        }
        const absProject = fs.realpathSync(path.resolve(targetProject));

        const resourceId = parsed.flags.get("--resource") as string | undefined;
        if (!resourceId) {
          fail(`Missing required --resource <id> for "approvals grant".`, jsonFlag);
        }
        if (!RESOURCE_ID_RE.test(resourceId)) {
          fail(`Malformed resource identifier "${resourceId}".`, jsonFlag);
        }

        const actionRaw = parsed.flags.get("--action") as string | undefined;
        if (!actionRaw) {
          fail(`Missing required --action <action> for "approvals grant".`, jsonFlag);
        }
        if (!VALID_ACTIONS.has(actionRaw)) {
          fail(
            `Unsupported action "${actionRaw}". Expected one of: ${ALL_RESOURCE_ACTIONS.join(", ")}.`,
            jsonFlag
          );
        }
        const action = actionRaw as ResourceAction;

        const catalog = loadResourceCatalog(FRAMEWORK_ROOT);
        const res = catalog.find((r) => r.id === resourceId);
        if (!res) {
          fail(`Resource "${resourceId}" not found in catalog.`, jsonFlag);
        }

        const version = (parsed.flags.get("--version") as string | undefined) ?? "unversioned";
        const environment = (parsed.flags.get("--env") as string | undefined) ?? "local-dev";
        const expiresAt = (parsed.flags.get("--expires") as string | undefined) ?? null;
        if (expiresAt !== null && Number.isNaN(Date.parse(expiresAt))) {
          fail(`Invalid ISO timestamp for --expires: "${expiresAt}".`, jsonFlag);
        }

        const confirmFlag = Boolean(parsed.flags.get("--confirm"));
        const rejectFlag = Boolean(parsed.flags.get("--reject"));
        if (confirmFlag && rejectFlag) {
          fail(`Cannot pass both --confirm and --reject.`, jsonFlag);
        }

        // Security approval is a manual attestation, not an automated scanner result.
        const securityReviewed = Boolean(parsed.flags.get("--security-reviewed"));
        const gov = evaluateResourceGovernance(res, action, {
          version,
          targetProject: absProject,
          environment,
          compatibleWithProject: true,
          securityRisk: securityReviewed ? "NONE" : "UNVERIFIED",
          securityReason: securityReviewed
            ? "User explicitly attested to a manual security review; no automated scanner was run."
            : "No security review was attested. Use --security-reviewed only after reviewing dependency provenance, install scripts, and known vulnerabilities.",
        });

        if (
          gov.gates.legalPermission === "DENIED" ||
          gov.gates.accessPermission === "DENIED" ||
          gov.gates.technicalSecurity === "DENIED"
        ) {
          fail(
            `Cannot grant approval for "${resourceId}" (${action}): blocked by ${gov.restrictingGate} (${gov.reasons.join(
              "; "
            )}). User approval cannot override legal, access, or security prohibitions.`,
            jsonFlag
          );
        }

        if (
          gov.gates.legalPermission === "REQUIRES_REVIEW" ||
          gov.gates.accessPermission === "REQUIRES_REVIEW" ||
          gov.gates.technicalSecurity === "REQUIRES_REVIEW"
        ) {
          fail(
            `Cannot grant approval for "${resourceId}" (${action}): status is REQUIRES_REVIEW (${gov.reasons.join(
              "; "
            )}). Verify license and terms before granting approval.`,
            jsonFlag
          );
        }

        const evidenceSummary = `${res.licensing.type} (verified ${res.last_verified ?? "unknown"})${securityReviewed ? "; security-reviewed:manual (no automated scanner)" : ""}`;

        let decision: "granted" | "rejected";
        if (rejectFlag) {
          decision = "rejected";
        } else if (confirmFlag) {
          decision = "granted";
        } else if (process.stdin.isTTY) {
          console.log(`Scoped Approval Request:`);
          console.log(`  Resource:    ${res.name} (${res.id})`);
          console.log(`  Action:      ${action}`);
          console.log(`  Version:     ${version}`);
          console.log(`  Project:     ${absProject}`);
          console.log(`  Environment: ${environment}`);
          console.log(`  Expires:     ${expiresAt ?? "never"}`);
          console.log(`  Evidence:    ${evidenceSummary}`);
          const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
          });
          try {
            const answer = await rl.question("Grant this scoped approval? [y/N]: ");
            decision = answer.trim().toLowerCase() === "y" ? "granted" : "rejected";
          } finally {
            rl.close();
          }
        } else {
          fail(
            `Non-interactive execution requires explicit --confirm (or --reject) to record a scoped approval for (${resourceId}, ${action}, ${version}, ${absProject}, ${environment}).`,
            jsonFlag
          );
        }

        const record = recordExplicitApproval({
          projectRoot: absProject,
          planId: "cli-approval",
          resourceId,
          action,
          version,
          environment,
          decision,
          evidenceSummary,
          expiresAt,
        });

        if (jsonFlag) {
          console.log(JSON.stringify(record, null, 2));
        } else {
          console.log(
            `Recorded approval ${record.id}: ${record.resourceId} (${record.action}, ${record.version}, ${record.environment}) -> ${record.status}`
          );
        }
        process.exitCode = 0;
        return;
      }

      if (sub === "revoke") {
        const parsed = parseArgs(args.slice(2), new Set(), new Set(["--json"]), jsonFlag);
        const targetProject =
          parsed.positionals.length >= 2 ? parsed.positionals[0] : process.cwd();
        const approvalId =
          parsed.positionals.length >= 2 ? parsed.positionals[1] : parsed.positionals[0];
        if (!approvalId) {
          fail(`Missing required <approval-id> for "approvals revoke".`, jsonFlag);
        }
        const revoked = revokeApprovalInProject(targetProject, approvalId);
        if (jsonFlag) {
          console.log(JSON.stringify(revoked, null, 2));
        } else {
          console.log(`Revoked approval ${revoked.id} (${revoked.resourceId}, ${revoked.action}).`);
        }
        process.exitCode = 0;
        return;
      }

      fail(
        `Unknown or missing subcommand for "approvals". Expected: list | grant | revoke.`,
        jsonFlag
      );
    }

    fail(`Unknown command "${command}". Run with --help for usage.`, jsonFlag);
  } catch (err) {
    if (err instanceof CliExitError) return;
    fail(err instanceof Error ? err.message : String(err), jsonFlag);
  }
}
