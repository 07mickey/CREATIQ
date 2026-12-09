import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AdapterTarget } from "../compiler/index.js";
import type { TaskType } from "../skills/index.js";
import { checkScopedApproval, createScopedApproval, revokeScopedApproval } from "./approval.js";
import { createVerifiedBackup } from "./backup.js";
import { safeWriteFile, sha256, upsertManagedBlock } from "./file-operations.js";
import { acquireProjectLock, releaseProjectLock, type ProjectLockRecord } from "./lock.js";
import { buildInstallPlan, type StructuredInstallPlan } from "./planner.js";
import {
  executeRollbackSafely,
  recoverInterruptedOperation,
  type RecoveryResult,
  type RollbackResult,
} from "./rollback.js";
import {
  loadInstallationState,
  saveInstallationStateAtomic,
  type CreatiqPersistentState,
  type InstallationOperationRecord,
  type TransactionJournalEntry,
  type TransactionPlannedFile,
} from "./state.js";
import { verifyInstalledOperation } from "./verification.js";

export * from "./approval.js";
export * from "./backup.js";
export * from "./conflicts.js";
export * from "./file-operations.js";
export * from "./lock.js";
export * from "./planner.js";
export * from "./rollback.js";
export * from "./state.js";
export * from "./uninstall.js";
export * from "./verification.js";

export interface ApplyResult {
  operationId: string;
  planId: string;
  status: "succeeded" | "rolled_back" | "recovery_required" | "blocked";
  changedFiles: InstallationOperationRecord["changedFiles"];
  backupId: string | null;
  verificationPassed: boolean;
  errors: string[];
}

export function planInstallation(options: {
  frameworkRoot: string;
  targetProject: string;
  adapterTarget: AdapterTarget;
  environment?: string;
  task?: TaskType;
  resourceIds?: string[];
  resourceVersions?: Record<string, string>;
  allowConfirmedMerge?: boolean;
}): StructuredInstallPlan {
  return buildInstallPlan(options);
}

export function applyInstallationPlan(options: {
  frameworkRoot: string;
  targetProject: string;
  adapterTarget: AdapterTarget;
  environment?: string;
  task?: TaskType;
  resourceIds?: string[];
  resourceVersions?: Record<string, string>;
  confirmMerge?: boolean;
  simulateMidFlightError?: boolean;
  onBeforeFileWrite?: (index: number, relativePath: string) => void;
}): ApplyResult {
  const realRoot = fs.realpathSync(path.resolve(options.targetProject));
  const { state } = loadInstallationState(realRoot);

  // Refuse new installation if any incomplete transaction exists
  const incompleteStates = new Set([
    "PREPARED",
    "APPLYING",
    "ROLLING_BACK",
    "RECOVERY_REQUIRED",
  ]);
  const incomplete = state.transactionJournal.find((j) => incompleteStates.has(j.state));
  if (incomplete) {
    return {
      operationId: `op_blocked_${crypto.randomUUID().slice(0, 8)}`,
      planId: "blocked",
      status: "blocked",
      changedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: [
        `Incomplete transaction "${incomplete.operationId}" (state=${incomplete.state}) detected. Run recovery (--recover) before starting a new installation.`,
      ],
    };
  }

  // Re-build and re-validate plan immediately before application
  const plan = buildInstallPlan({
    frameworkRoot: options.frameworkRoot,
    targetProject: realRoot,
    adapterTarget: options.adapterTarget,
    environment: options.environment,
    task: options.task,
    resourceIds: options.resourceIds,
    resourceVersions: options.resourceVersions,
    allowConfirmedMerge: options.confirmMerge,
  });

  const blockedResources = plan.requestedResources.filter(
    (r) => r.denied || r.requiresReview || r.requiresApproval || !r.readyForApplication
  );
  if (blockedResources.length > 0) {
    return {
      operationId: `op_blocked_${crypto.randomUUID().slice(0, 8)}`,
      planId: plan.planId,
      status: "blocked",
      changedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: blockedResources.map(
        (r) => `Resource "${r.resourceId}" cannot be applied: ${r.explanation}`
      ),
    };
  }

  if (!plan.readyToApplyAdapter) {
    return {
      operationId: `op_blocked_${crypto.randomUUID().slice(0, 8)}`,
      planId: plan.planId,
      status: "blocked",
      changedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: plan.unresolvedQuestions,
    };
  }

  const actionable = plan.plannedFileActions.filter((a) => a.actionType !== "unchanged");
  const operationId = `op_${crypto.randomUUID().slice(0, 12)}`;
  const startedAt = new Date().toISOString();

  // Acquire exclusive project-scoped installation lock
  let lock: ProjectLockRecord;
  try {
    lock = acquireProjectLock(realRoot, operationId);
  } catch (err) {
    return {
      operationId: `op_locked_${crypto.randomUUID().slice(0, 8)}`,
      planId: plan.planId,
      status: "blocked",
      changedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const changedFiles: InstallationOperationRecord["changedFiles"] = [];
  const managedMarkers: Array<{ path: string; blockId: string }> = [];
  const contentHashes: Record<string, string> = {};

  try {
    const backup = createVerifiedBackup(
      realRoot,
      operationId,
      actionable.map((a) => a.emission.relativePath)
    );

    const preparedFiles: Array<{
      item: (typeof actionable)[number];
      preHash: string | null;
      finalContent: string;
      expectedNewHash: string;
      changeType: "created" | "updated-managed-block" | "updated-managed-file";
    }> = actionable.map((item) => {
      const existed = fs.existsSync(item.resolvedPath);
      const preContent = existed ? fs.readFileSync(item.resolvedPath, "utf8") : null;
      const preHash = preContent !== null ? sha256(preContent) : null;
      const finalContent =
        item.emission.mode === "managed-block"
          ? upsertManagedBlock(
              preContent,
              item.emission.blockId ?? "creatiq-core",
              item.emission.content
            )
          : item.emission.content;

      const changeType: "created" | "updated-managed-block" | "updated-managed-file" =
        item.actionType === "create"
          ? "created"
          : item.actionType === "update-managed-block"
            ? "updated-managed-block"
            : "updated-managed-file";

      return {
        item,
        preHash,
        finalContent,
        expectedNewHash: sha256(finalContent),
        changeType,
      };
    });

    // Write durable PREPARED transaction journal before touching target files
    const journalEntry: TransactionJournalEntry = {
      operationId,
      planId: plan.planId,
      targetProject: realRoot,
      state: "PREPARED",
      startedAt,
      updatedAt: startedAt,
      backupId: backup.backupId,
      plannedFiles: preparedFiles.map((pf) => {
        const bkp = backup.files.find((f) => f.relativePath === pf.item.emission.relativePath);
        return {
          relativePath: pf.item.emission.relativePath,
          changeType: pf.changeType,
          originalHash: pf.preHash,
          expectedNewHash: pf.expectedNewHash,
          backupFilePath: bkp?.backupFilePath ?? null,
        };
      }),
      filesModified: [],
      lastCompletedFile: null,
      recoveryNotes: [],
    };

    state.backups.push(backup);
    state.transactionJournal.push(journalEntry);
    saveInstallationStateAtomic(realRoot, state);

    // Transition to APPLYING
    journalEntry.state = "APPLYING";
    journalEntry.updatedAt = new Date().toISOString();
    saveInstallationStateAtomic(realRoot, state);

    try {
      for (let i = 0; i < preparedFiles.length; i++) {
        const pf = preparedFiles[i];
        if (options.onBeforeFileWrite) {
          options.onBeforeFileWrite(i, pf.item.emission.relativePath);
        }
        if (options.simulateMidFlightError && i === Math.floor(preparedFiles.length / 2)) {
          throw new Error("Simulated mid-flight write failure.");
        }

        safeWriteFile(realRoot, pf.item.emission.relativePath, pf.finalContent, pf.preHash);

        if (pf.item.emission.mode === "managed-block") {
          const blockId = pf.item.emission.blockId ?? "creatiq-core";
          managedMarkers.push({ path: pf.item.emission.relativePath, blockId });
          contentHashes[pf.item.emission.relativePath] = sha256(pf.item.emission.content.trim());
        } else {
          contentHashes[pf.item.emission.relativePath] = pf.expectedNewHash;
        }

        changedFiles.push({
          path: pf.item.emission.relativePath,
          changeType: pf.changeType,
          preHash: pf.preHash,
          postHash: pf.expectedNewHash,
        });

        journalEntry.filesModified.push(pf.item.emission.relativePath);
        journalEntry.lastCompletedFile = pf.item.emission.relativePath;
        journalEntry.updatedAt = new Date().toISOString();
        saveInstallationStateAtomic(realRoot, state);
      }
    } catch (err) {
      journalEntry.state = "ROLLING_BACK";
      journalEntry.updatedAt = new Date().toISOString();
      const opRecord: InstallationOperationRecord = {
        operationId,
        planId: plan.planId,
        requestedAction: `install-adapter:${options.adapterTarget}`,
        startedAt,
        completedAt: new Date().toISOString(),
        result: "failed",
        changedFiles,
        backupRefs: [backup.backupId],
        verificationResults: { passed: false, checks: [] },
        rollbackStatus: "partial",
      };
      state.installationOperations.push(opRecord);
      saveInstallationStateAtomic(realRoot, state);

      const rb = executeRollbackSafely(realRoot, operationId);
      const latest = loadInstallationState(realRoot).state;
      const j = latest.transactionJournal.find((x) => x.operationId === operationId);
      if (j) {
        j.state = rb.status === "rolled_back" ? "ROLLED_BACK" : "RECOVERY_REQUIRED";
        j.updatedAt = new Date().toISOString();
        saveInstallationStateAtomic(realRoot, latest);
      }

      return {
        operationId,
        planId: plan.planId,
        status: rb.status === "rolled_back" ? "rolled_back" : "recovery_required",
        changedFiles,
        backupId: backup.backupId,
        verificationPassed: false,
        errors: [
          err instanceof Error ? err.message : String(err),
          ...rb.conflicts,
          ...rb.errors,
        ],
      };
    }

    const verification = verifyInstalledOperation(realRoot, changedFiles, managedMarkers);
    const completedAt = new Date().toISOString();

    const opRecord: InstallationOperationRecord = {
      operationId,
      planId: plan.planId,
      requestedAction: `install-adapter:${options.adapterTarget}`,
      startedAt,
      completedAt,
      result: verification.passed ? "succeeded" : "failed",
      changedFiles,
      backupRefs: [backup.backupId],
      verificationResults: { passed: verification.passed, checks: verification.checks },
      rollbackStatus: "not_needed",
    };

    journalEntry.state = verification.passed ? "COMMITTED" : "ROLLING_BACK";
    journalEntry.updatedAt = completedAt;
    state.installationOperations.push(opRecord);

    if (!verification.passed) {
      saveInstallationStateAtomic(realRoot, state);
      const rb = executeRollbackSafely(realRoot, operationId);
      const latest = loadInstallationState(realRoot).state;
      const journal = latest.transactionJournal.find((entry) => entry.operationId === operationId);
      if (journal) {
        journal.state = rb.status === "rolled_back" ? "ROLLED_BACK" : "RECOVERY_REQUIRED";
        journal.updatedAt = new Date().toISOString();
      }
      saveInstallationStateAtomic(realRoot, latest);
      return {
        operationId,
        planId: plan.planId,
        status: rb.status === "rolled_back" ? "rolled_back" : "recovery_required",
        changedFiles,
        backupId: backup.backupId,
        verificationPassed: false,
        errors: [...verification.failures, ...rb.conflicts, ...rb.errors],
      };
    }

    const adapterResId = `creatiq-adapter-${options.adapterTarget}`;
    const existingIdx = state.installedResources.findIndex((r) => r.id === adapterResId);
    const existingRecord = existingIdx >= 0 ? state.installedResources[existingIdx] : undefined;
    const mergedPaths = Array.from(
      new Set([
        ...(existingRecord?.installedPaths ?? []),
        ...actionable.map((a) => a.emission.relativePath),
      ])
    );
    const markerMap = new Map<string, string>();
    for (const m of existingRecord?.managedMarkers ?? []) {
      markerMap.set(m.path, m.blockId);
    }
    for (const m of managedMarkers) {
      markerMap.set(m.path, m.blockId);
    }
    const mergedMarkers = Array.from(markerMap.entries()).map(([p, blockId]) => ({ path: p, blockId }));
    const mergedHashes = {
      ...(existingRecord?.contentHashes ?? {}),
      ...contentHashes,
    };

    const installedRecord = {
      id: adapterResId,
      version: "0.1.0",
      installedAt: completedAt,
      source: "creatiq-core",
      installedPaths: mergedPaths,
      managedMarkers: mergedMarkers,
      contentHashes: mergedHashes,
      licenseMetadata: {
        type: "Apache-2.0",
        attributionRequired: false,
        redistributionAllowed: true,
      },
      approvalId: null,
    };
    if (existingIdx >= 0) {
      state.installedResources[existingIdx] = installedRecord;
    } else {
      state.installedResources.push(installedRecord);
    }

    state.installedSkills = state.installedSkills.filter((skill) => skill.adapterId !== adapterResId);
    for (const id of plan.selectedSkillIds) {
      state.installedSkills.push({ id, adapterId: adapterResId, installedAt: completedAt });
    }

    state.auditHistory.push({
      timestamp: completedAt,
      eventType: "install_operation",
      resourceId: adapterResId,
      operationId,
      verdictOrResult: opRecord.result,
      details: `Changed ${changedFiles.length} file(s) for adapter ${options.adapterTarget}.`,
    });

    saveInstallationStateAtomic(realRoot, state);

    return {
      operationId,
      planId: plan.planId,
      status: "succeeded",
      changedFiles,
      backupId: backup.backupId,
      verificationPassed: verification.passed,
      errors: verification.failures,
    };
  } finally {
    releaseProjectLock(realRoot, lock);
  }
}

export function getInstallationStatus(projectRoot: string): {
  exists: boolean;
  state: CreatiqPersistentState;
} {
  return loadInstallationState(projectRoot);
}

export function rollbackInstallation(projectRoot: string, operationId: string): RollbackResult {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const lock = acquireProjectLock(realRoot, `rollback_${crypto.randomUUID().slice(0, 12)}`);
  try {
    const result = executeRollbackSafely(realRoot, operationId);
    const { state } = loadInstallationState(realRoot);
    const journal = state.transactionJournal.find((entry) => entry.operationId === operationId);
    if (journal) {
      journal.state = result.status === "rolled_back" ? "ROLLED_BACK" : "RECOVERY_REQUIRED";
      journal.updatedAt = new Date().toISOString();
      saveInstallationStateAtomic(realRoot, state);
    }
    return result;
  } finally {
    releaseProjectLock(realRoot, lock);
  }
}

export function recoverInstallation(
  projectRoot: string,
  operationId?: string
): RecoveryResult {
  return recoverInterruptedOperation(projectRoot, operationId);
}

export function recordExplicitApproval(options: {
  projectRoot: string;
  planId: string;
  resourceId: string;
  action: "install" | "reuse" | "connect_account" | "browse" | "reference" | "download" | "modify" | "redistribute";
  version?: string;
  environment?: string;
  decision: "granted" | "rejected";
  evidenceSummary: string;
  expiresAt?: string | null;
}) {
  const absProject = fs.realpathSync(path.resolve(options.projectRoot));
  const version = options.version ?? "unversioned";
  const environment = options.environment ?? "local-dev";
  const lock = acquireProjectLock(absProject, `approval_${crypto.randomUUID().slice(0, 12)}`);
  try {
  const { state } = loadInstallationState(absProject);

  if (options.decision === "granted") {
    const existing = checkScopedApproval(state.approvalRecords, {
      resourceId: options.resourceId,
      action: options.action,
      version,
      targetProject: absProject,
      environment,
      expectedEvidenceSummary: options.evidenceSummary,
    });
    if (existing.valid && existing.matchingRecord) {
      return existing.matchingRecord;
    }
  }

  const record = createScopedApproval({
    planId: options.planId,
    resourceId: options.resourceId,
    action: options.action,
    version,
    targetProject: absProject,
    environment,
    status: options.decision,
    source: "explicit-cli-flag",
    evidenceSummary: options.evidenceSummary,
    expiresAt: options.expiresAt ?? null,
  });

  state.approvalRecords.push(record);
  state.auditHistory.push({
    timestamp: record.decidedAt,
    eventType: "approval_decision",
    resourceId: record.resourceId,
    approvalId: record.id,
    verdictOrResult: record.status,
    details: `Scoped approval (${record.action}, ${record.version}, ${record.environment}) = ${record.status}`,
  });
  saveInstallationStateAtomic(absProject, state);
  return record;
  } finally {
    releaseProjectLock(absProject, lock);
  }
}

export function revokeApprovalInProject(projectRoot: string, approvalId: string) {
  const absProject = fs.realpathSync(path.resolve(projectRoot));
  const lock = acquireProjectLock(absProject, `approval_revoke_${crypto.randomUUID().slice(0, 12)}`);
  try {
  const { state } = loadInstallationState(absProject);
  const { updated, revokedRecord } = revokeScopedApproval(state.approvalRecords, approvalId);
  state.approvalRecords = updated;
  state.auditHistory.push({
    timestamp: revokedRecord.revokedAt ?? new Date().toISOString(),
    eventType: "approval_decision",
    resourceId: revokedRecord.resourceId,
    approvalId: revokedRecord.id,
    verdictOrResult: "revoked",
    details: `Revoked approval ${revokedRecord.id}`,
  });
  saveInstallationStateAtomic(absProject, state);
  return revokedRecord;
  } finally {
    releaseProjectLock(absProject, lock);
  }
}
