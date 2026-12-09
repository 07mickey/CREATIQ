import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ResourceAction } from "../resources/index.js";
import { assertNoSymlinkInChain, ensureSafeParentDirs } from "./file-operations.js";

export const CURRENT_STATE_SCHEMA_VERSION = "0.1.0";

export type TransactionJournalState =
  | "PREPARED"
  | "APPLYING"
  | "COMMITTED"
  | "ROLLING_BACK"
  | "ROLLED_BACK"
  | "RECOVERY_REQUIRED";

export interface TransactionPlannedFile {
  relativePath: string;
  changeType: "created" | "updated-managed-block" | "updated-managed-file" | "deleted-managed-file";
  originalHash: string | null;
  expectedNewHash: string | null;
  backupFilePath: string | null;
}

export interface TransactionJournalEntry {
  operationId: string;
  planId: string;
  targetProject: string;
  state: TransactionJournalState;
  startedAt: string;
  updatedAt: string;
  backupId: string | null;
  plannedFiles: TransactionPlannedFile[];
  filesModified: string[];
  lastCompletedFile: string | null;
  recoveryNotes: string[];
}

export interface InstalledResourceRecord {
  id: string;
  version: string;
  installedAt: string;
  source: string;
  installedPaths: string[];
  managedMarkers: Array<{ path: string; blockId: string }>;
  contentHashes: Record<string, string>;
  licenseMetadata: {
    type: string;
    attributionRequired: boolean | string;
    redistributionAllowed: boolean | string;
  };
  approvalId: string | null;
}

export type ApprovalDecisionStatus =
  | "granted"
  | "rejected"
  | "revoked"
  | "expired"
  | "invalidated";

export interface ScopedApprovalRecord {
  id: string;
  planId: string;
  resourceId: string;
  action: ResourceAction;
  version: string;
  targetProject: string;
  environment: string;
  status: ApprovalDecisionStatus;
  source: "interactive-cli" | "explicit-cli-flag" | "test";
  decidedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  evidenceSummary: string;
  conditions: string[];
}

export interface InstallationOperationRecord {
  operationId: string;
  planId: string;
  requestedAction: string;
  startedAt: string;
  completedAt: string | null;
  result: "in_progress" | "succeeded" | "failed" | "rolled_back";
  changedFiles: Array<{
    path: string;
    changeType: "created" | "updated-managed-block" | "updated-managed-file";
    preHash: string | null;
    postHash: string;
  }>;
  backupRefs: string[];
  verificationResults: {
    passed: boolean;
    checks: string[];
  };
  rollbackStatus: "not_needed" | "rolled_back" | "rollback_failed" | "partial";
}

export interface AuditHistoryEntry {
  timestamp: string;
  eventType:
    | "governance_evaluation"
    | "approval_decision"
    | "install_operation"
    | "rollback_operation"
    | "recovery_operation";
  resourceId?: string;
  operationId?: string;
  approvalId?: string;
  verdictOrResult: string;
  details: string;
}

export interface BackupRecord {
  backupId: string;
  operationId: string;
  createdAt: string;
  backupDir: string;
  files: Array<{
    relativePath: string;
    existedBefore: boolean;
    originalHash: string | null;
    backupFilePath: string | null;
    originalMode: number | null;
  }>;
}

export interface InstalledSkillRecord {
  id: string;
  adapterId: string;
  installedAt: string;
}

export interface CreatiqPersistentState {
  schemaVersion: string;
  frameworkVersion: string;
  targetProject: string;
  updatedAt: string;
  installedResources: InstalledResourceRecord[];
  approvalRecords: ScopedApprovalRecord[];
  installationOperations: InstallationOperationRecord[];
  transactionJournal: TransactionJournalEntry[];
  auditHistory: AuditHistoryEntry[];
  backups: BackupRecord[];
  installedSkills: InstalledSkillRecord[];
}

export function getStateFilePath(projectRoot: string): string {
  return path.join(path.resolve(projectRoot), ".creatiq", "installation-state.json");
}

export function createEmptyState(
  projectRoot: string,
  frameworkVersion = "0.1.0"
): CreatiqPersistentState {
  return {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    frameworkVersion,
    targetProject: path.resolve(projectRoot),
    updatedAt: new Date().toISOString(),
    installedResources: [],
    approvalRecords: [],
    installationOperations: [],
    transactionJournal: [],
    auditHistory: [],
    backups: [],
    installedSkills: [],
  };
}

export function loadInstallationState(projectRoot: string): {
  exists: boolean;
  state: CreatiqPersistentState;
} {
  const absRoot = path.resolve(projectRoot);
  const statePath = getStateFilePath(absRoot);

  if (!fs.existsSync(statePath)) {
    return { exists: false, state: createEmptyState(absRoot) };
  }

  let parsed: unknown;
  try {
    const raw = fs.readFileSync(statePath, "utf8");
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Corrupted installation state at ${statePath}: ${
        err instanceof Error ? err.message : "invalid JSON"
      }. Refusing to overwrite.`
    );
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`Invalid installation state structure at ${statePath}. Refusing to overwrite.`);
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== CURRENT_STATE_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported installation state schemaVersion "${String(
        obj.schemaVersion
      )}" at ${statePath}. Expected "${CURRENT_STATE_SCHEMA_VERSION}".`
    );
  }

  for (const arrayField of [
    "installedResources",
    "approvalRecords",
    "installationOperations",
    "transactionJournal",
    "auditHistory",
    "backups",
  ]) {
    if (!Array.isArray(obj[arrayField])) {
      throw new Error(
        `Invalid installation state at ${statePath}: "${arrayField}" must be an array.`
      );
    }
  }

  if (obj.installedSkills === undefined) {
    // Additive migration for state files created before installed-skill tracking.
    obj.installedSkills = [];
  }
  if (!Array.isArray(obj.installedSkills)) {
    throw new Error(
      `Invalid installation state at ${statePath}: "installedSkills" must be an array.`
    );
  }

  return { exists: true, state: obj as unknown as CreatiqPersistentState };
}

export function saveInstallationStateAtomic(
  projectRoot: string,
  state: CreatiqPersistentState
): void {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const stateDir = path.join(realRoot, ".creatiq");
  const statePath = path.join(stateDir, "installation-state.json");
  ensureSafeParentDirs(realRoot, statePath);
  assertNoSymlinkInChain(realRoot, statePath);

  const tmpPath = path.join(
    stateDir,
    `installation-state.json.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`
  );
  const noFollow = fs.constants.O_NOFOLLOW ?? 0;

  const nextState: CreatiqPersistentState = {
    ...state,
    targetProject: realRoot,
    updatedAt: new Date().toISOString(),
  };

  const serialized = JSON.stringify(nextState, null, 2) + "\n";
  const fd = fs.openSync(
    tmpPath,
    fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow,
    0o600
  );
  try {
    fs.writeFileSync(fd, serialized, "utf8");
  } catch (err) {
    fs.closeSync(fd);
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Best-effort cleanup
      }
    }
    throw new Error(
      `Failed atomic state write to ${statePath}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
  fs.closeSync(fd);
  assertNoSymlinkInChain(realRoot, statePath);
  fs.renameSync(tmpPath, statePath);
}
