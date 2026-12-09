import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createVerifiedBackup } from "./backup.js";
import {
  inspectManagedBlockContent,
  removeManagedBlock,
  resolveSafeTargetPath,
  safeWriteFile,
  sha256,
} from "./file-operations.js";
import { acquireProjectLock, releaseProjectLock, type ProjectLockRecord } from "./lock.js";
import { executeRollbackSafely } from "./rollback.js";
import {
  loadInstallationState,
  saveInstallationStateAtomic,
  type InstallationOperationRecord,
  type TransactionJournalEntry,
  type TransactionPlannedFile,
} from "./state.js";

export interface UninstallPlannedItem {
  relativePath: string;
  resourceId: string;
  actionType:
    | "delete-managed-file"
    | "remove-managed-block"
    | "already-absent"
    | "conflict";
  blockId?: string;
  conflictReason?: string;
}

export interface StructuredUninstallPlan {
  planId: string;
  createdAt: string;
  targetProject: string;
  hasInstallation: boolean;
  items: UninstallPlannedItem[];
  conflicts: string[];
  backupRequired: boolean;
  readyToApply: boolean;
}

export interface UninstallApplyResult {
  operationId: string;
  planId: string;
  status: "succeeded" | "rolled_back" | "recovery_required" | "blocked" | "nothing_to_remove";
  removedFiles: string[];
  updatedFiles: string[];
  backupId: string | null;
  verificationPassed: boolean;
  errors: string[];
}

function cleanupEmptyParentDirs(realRoot: string, targetPath: string): void {
  let parentDir = path.dirname(targetPath);
  while (parentDir !== realRoot && parentDir.startsWith(realRoot + path.sep)) {
    if (fs.existsSync(parentDir) && fs.readdirSync(parentDir).length === 0) {
      fs.rmdirSync(parentDir);
      parentDir = path.dirname(parentDir);
    } else {
      break;
    }
  }
}

export function planUninstall(
  projectRoot: string,
  options: { operationId?: string } = {}
): StructuredUninstallPlan {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const { exists, state } = loadInstallationState(realRoot);
  const planId = `unplan_${crypto.randomUUID().slice(0, 12)}`;

  if (!exists || state.installedResources.length === 0) {
    return {
      planId,
      createdAt: new Date().toISOString(),
      targetProject: realRoot,
      hasInstallation: exists,
      items: [],
      conflicts: [],
      backupRequired: false,
      readyToApply: false,
    };
  }

  let allowedPaths: Set<string> | null = null;
  if (options.operationId) {
    const op = state.installationOperations.find((o) => o.operationId === options.operationId);
    if (!op) {
      throw new Error(`Installation operation "${options.operationId}" not found.`);
    }
    allowedPaths = new Set(op.changedFiles.map((c) => c.path));
  }

  const items: UninstallPlannedItem[] = [];
  const conflicts: string[] = [];

  for (const res of state.installedResources) {
    const markerByPath = new Map(res.managedMarkers.map((m) => [m.path, m.blockId]));
    for (const relPath of res.installedPaths) {
      if (allowedPaths && !allowedPaths.has(relPath)) continue;

      const resolved = resolveSafeTargetPath(realRoot, relPath);
      if (!fs.existsSync(resolved)) {
        items.push({
          relativePath: relPath,
          resourceId: res.id,
          actionType: "already-absent",
        });
        continue;
      }

      const blockId = markerByPath.get(relPath);
      const currentText = fs.readFileSync(resolved, "utf8");
      const recordedHash = res.contentHashes[relPath];

      if (blockId) {
        const inspection = inspectManagedBlockContent(currentText, blockId);
        if (inspection.status === "duplicate" || inspection.status === "malformed") {
          const msg = `Cannot safely uninstall managed block "${blockId}" in "${relPath}": markers are ${inspection.status}.`;
          conflicts.push(msg);
          items.push({
            relativePath: relPath,
            resourceId: res.id,
            actionType: "conflict",
            blockId,
            conflictReason: msg,
          });
          continue;
        }
        if (inspection.status === "absent") {
          items.push({
            relativePath: relPath,
            resourceId: res.id,
            actionType: "already-absent",
            blockId,
          });
          continue;
        }
        const blockHash = sha256(inspection.blockContent ?? "");
        if (recordedHash && blockHash !== recordedHash) {
          const msg = `Managed block "${blockId}" in "${relPath}" was modified by user after installation; refusing destructive removal.`;
          conflicts.push(msg);
          items.push({
            relativePath: relPath,
            resourceId: res.id,
            actionType: "conflict",
            blockId,
            conflictReason: msg,
          });
          continue;
        }
        const { hadUserContentOutside } = removeManagedBlock(currentText, blockId);
        items.push({
          relativePath: relPath,
          resourceId: res.id,
          actionType: hadUserContentOutside ? "remove-managed-block" : "delete-managed-file",
          blockId,
        });
      } else {
        const currentHash = sha256(currentText);
        if (!recordedHash || currentHash !== recordedHash) {
          const msg = `Managed file "${relPath}" was modified after installation or lacks an ownership hash; refusing destructive deletion.`;
          conflicts.push(msg);
          items.push({
            relativePath: relPath,
            resourceId: res.id,
            actionType: "conflict",
            conflictReason: msg,
          });
          continue;
        }
        items.push({
          relativePath: relPath,
          resourceId: res.id,
          actionType: "delete-managed-file",
        });
      }
    }
  }

  const actionable = items.filter((i) => i.actionType !== "already-absent");
  return {
    planId,
    createdAt: new Date().toISOString(),
    targetProject: realRoot,
    hasInstallation: true,
    items,
    conflicts,
    backupRequired: actionable.some((i) => i.actionType !== "conflict"),
    readyToApply: conflicts.length === 0 && actionable.length > 0,
  };
}

export function applyUninstall(
  projectRoot: string,
  options: {
    operationId?: string;
    confirm?: boolean;
    simulateMidFlightError?: boolean;
    onBeforeFileChange?: (index: number, relativePath: string) => void;
  } = {}
): UninstallApplyResult {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const { state } = loadInstallationState(realRoot);

  if (!options.confirm) {
    return {
      operationId: `op_blocked_${crypto.randomUUID().slice(0, 8)}`,
      planId: "preview-required",
      status: "blocked",
      removedFiles: [],
      updatedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: ["Uninstall requires explicit confirmation (--confirm). Run without --confirm to preview."],
    };
  }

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
      removedFiles: [],
      updatedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: [
        `Incomplete transaction "${incomplete.operationId}" (state=${incomplete.state}) detected. Run recovery (--recover) before uninstalling.`,
      ],
    };
  }

  const plan = planUninstall(realRoot, { operationId: options.operationId });
  if (plan.conflicts.length > 0) {
    return {
      operationId: `op_blocked_${crypto.randomUUID().slice(0, 8)}`,
      planId: plan.planId,
      status: "blocked",
      removedFiles: [],
      updatedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: plan.conflicts,
    };
  }

  const actionable = plan.items.filter(
    (i) => i.actionType === "delete-managed-file" || i.actionType === "remove-managed-block"
  );
  if (actionable.length === 0) {
    return {
      operationId: `op_noop_${crypto.randomUUID().slice(0, 8)}`,
      planId: plan.planId,
      status: "nothing_to_remove",
      removedFiles: [],
      updatedFiles: [],
      backupId: null,
      verificationPassed: true,
      errors: [],
    };
  }

  const operationId = `op_uninst_${crypto.randomUUID().slice(0, 10)}`;
  const startedAt = new Date().toISOString();
  let lock: ProjectLockRecord;
  try {
    lock = acquireProjectLock(realRoot, operationId);
  } catch (err) {
    return {
      operationId: `op_locked_${crypto.randomUUID().slice(0, 8)}`,
      planId: plan.planId,
      status: "blocked",
      removedFiles: [],
      updatedFiles: [],
      backupId: null,
      verificationPassed: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const removedFiles: string[] = [];
  const updatedFiles: string[] = [];
  const changedFiles: InstallationOperationRecord["changedFiles"] = [];

  try {
    const backup = createVerifiedBackup(
      realRoot,
      operationId,
      actionable.map((a) => a.relativePath)
    );

    const prepared: Array<{
      item: UninstallPlannedItem;
      resolved: string;
      preHash: string;
      nextContent: string | null;
      expectedNewHash: string | null;
    }> = actionable.map((item) => {
      const resolved = resolveSafeTargetPath(realRoot, item.relativePath);
      const preText = fs.readFileSync(resolved, "utf8");
      const preHash = sha256(preText);
      if (item.actionType === "remove-managed-block" && item.blockId) {
        const { remainingContent } = removeManagedBlock(preText, item.blockId);
        return {
          item,
          resolved,
          preHash,
          nextContent: remainingContent,
          expectedNewHash: sha256(remainingContent),
        };
      }
      return {
        item,
        resolved,
        preHash,
        nextContent: null,
        expectedNewHash: null,
      };
    });

    const journalEntry: TransactionJournalEntry = {
      operationId,
      planId: plan.planId,
      targetProject: realRoot,
      state: "PREPARED",
      startedAt,
      updatedAt: startedAt,
      backupId: backup.backupId,
      plannedFiles: prepared.map((p): TransactionPlannedFile => ({
        relativePath: p.item.relativePath,
        changeType: p.nextContent !== null ? "updated-managed-block" : "deleted-managed-file",
        originalHash: p.preHash,
        expectedNewHash: p.expectedNewHash,
        backupFilePath:
          backup.files.find((f) => f.relativePath === p.item.relativePath)?.backupFilePath ?? null,
      })),
      filesModified: [],
      lastCompletedFile: null,
      recoveryNotes: [],
    };

    state.backups.push(backup);
    state.transactionJournal.push(journalEntry);
    saveInstallationStateAtomic(realRoot, state);

    journalEntry.state = "APPLYING";
    journalEntry.updatedAt = new Date().toISOString();
    saveInstallationStateAtomic(realRoot, state);

    try {
      for (let i = 0; i < prepared.length; i++) {
        const p = prepared[i];
        if (options.onBeforeFileChange) {
          options.onBeforeFileChange(i, p.item.relativePath);
        }
        if (options.simulateMidFlightError && i === Math.floor(prepared.length / 2)) {
          throw new Error("Simulated mid-flight uninstall failure.");
        }

        if (p.nextContent !== null && p.expectedNewHash !== null) {
          safeWriteFile(realRoot, p.item.relativePath, p.nextContent, p.preHash);
          updatedFiles.push(p.item.relativePath);
          changedFiles.push({
            path: p.item.relativePath,
            changeType: "updated-managed-block",
            preHash: p.preHash,
            postHash: p.expectedNewHash,
          });
        } else {
          // Verify preHash right before unlink
          const currentHash = sha256(fs.readFileSync(p.resolved, "utf8"));
          if (currentHash !== p.preHash) {
            throw new Error(`TOCTOU conflict: "${p.item.relativePath}" changed before removal.`);
          }
          fs.unlinkSync(p.resolved);
          cleanupEmptyParentDirs(realRoot, p.resolved);
          removedFiles.push(p.item.relativePath);
          changedFiles.push({
            path: p.item.relativePath,
            changeType: "updated-managed-file",
            preHash: p.preHash,
            postHash: p.preHash,
          });
        }

        journalEntry.filesModified.push(p.item.relativePath);
        journalEntry.lastCompletedFile = p.item.relativePath;
        journalEntry.updatedAt = new Date().toISOString();
        saveInstallationStateAtomic(realRoot, state);
      }
    } catch (err) {
      journalEntry.state = "ROLLING_BACK";
      journalEntry.updatedAt = new Date().toISOString();
      state.installationOperations.push({
        operationId,
        planId: plan.planId,
        requestedAction: "uninstall",
        startedAt,
        completedAt: new Date().toISOString(),
        result: "failed",
        changedFiles,
        backupRefs: [backup.backupId],
        verificationResults: { passed: false, checks: [] },
        rollbackStatus: "partial",
      });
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
        removedFiles,
        updatedFiles,
        backupId: backup.backupId,
        verificationPassed: false,
        errors: [
          err instanceof Error ? err.message : String(err),
          ...rb.conflicts,
          ...rb.errors,
        ],
      };
    }

    // Verify resulting state
    const verifyErrors: string[] = [];
    for (const r of removedFiles) {
      if (fs.existsSync(resolveSafeTargetPath(realRoot, r))) {
        verifyErrors.push(`File "${r}" still exists after uninstall.`);
      }
    }
    for (const u of updatedFiles) {
      const resolved = resolveSafeTargetPath(realRoot, u);
      if (!fs.existsSync(resolved)) {
        verifyErrors.push(`User file "${u}" missing after managed-block removal.`);
      } else if (inspectManagedBlockContent(fs.readFileSync(resolved, "utf8"), "creatiq-core").status !== "absent") {
        verifyErrors.push(`Managed block still present in "${u}" after uninstall.`);
      }
    }

    const completedAt = new Date().toISOString();
    const passed = verifyErrors.length === 0;
    journalEntry.state = passed ? "COMMITTED" : "ROLLING_BACK";
    journalEntry.updatedAt = completedAt;

    state.installationOperations.push({
      operationId,
      planId: plan.planId,
      requestedAction: "uninstall",
      startedAt,
      completedAt,
      result: passed ? "succeeded" : "failed",
      changedFiles,
      backupRefs: [backup.backupId],
      verificationResults: {
        passed,
        checks: [`Removed ${removedFiles.length} file(s)`, `Updated ${updatedFiles.length} file(s)`],
      },
      rollbackStatus: "not_needed",
    });

    if (!passed) {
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
        removedFiles,
        updatedFiles,
        backupId: backup.backupId,
        verificationPassed: false,
        errors: [...verifyErrors, ...rb.conflicts, ...rb.errors],
      };
    }

    const uninstalledPaths = new Set([...removedFiles, ...updatedFiles]);
    state.installedResources = state.installedResources
      .map((res) => ({
        ...res,
        installedPaths: res.installedPaths.filter((p) => !uninstalledPaths.has(p)),
        managedMarkers: res.managedMarkers.filter((m) => !uninstalledPaths.has(m.path)),
      }))
      .filter((res) => res.installedPaths.length > 0);

    const remainingAdapterIds = new Set(state.installedResources.map((res) => res.id));
    state.installedSkills = state.installedSkills.filter((skill) =>
      remainingAdapterIds.has(skill.adapterId)
    );

    state.auditHistory.push({
      timestamp: completedAt,
      eventType: "install_operation",
      operationId,
      verdictOrResult: passed ? "uninstalled" : "failed",
      details: `Uninstall removed ${removedFiles.length} file(s) and updated ${updatedFiles.length} file(s).`,
    });

    saveInstallationStateAtomic(realRoot, state);

    return {
      operationId,
      planId: plan.planId,
      status: "succeeded",
      removedFiles,
      updatedFiles,
      backupId: backup.backupId,
      verificationPassed: passed,
      errors: verifyErrors,
    };
  } finally {
    releaseProjectLock(realRoot, lock);
  }
}
