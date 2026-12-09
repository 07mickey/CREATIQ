import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { resolveSafeTargetPath, safeWriteFile, sha256 } from "./file-operations.js";
import {
  acquireProjectLock,
  releaseProjectLock,
  releaseStaleLockDuringRecovery,
} from "./lock.js";
import {
  loadInstallationState,
  saveInstallationStateAtomic,
  type BackupRecord,
  type InstallationOperationRecord,
  type TransactionJournalEntry,
} from "./state.js";

export interface RollbackResult {
  operationId: string;
  status: "rolled_back" | "partial" | "rollback_failed";
  restoredFiles: string[];
  removedFiles: string[];
  conflicts: string[];
  errors: string[];
}

export interface RecoveryFileReport {
  relativePath: string;
  classification:
    | "unchanged_original"
    | "applied_expected"
    | "modified_unexpectedly"
    | "missing_unexpectedly";
}

export interface RecoveryResult {
  operationId: string;
  status: "ROLLED_BACK" | "RECOVERY_REQUIRED";
  fileReports: RecoveryFileReport[];
  restoredFiles: string[];
  removedFiles: string[];
  conflicts: string[];
  errors: string[];
  lockCleared: boolean;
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

export function executeRollback(
  projectRoot: string,
  operationId: string
): RollbackResult {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const { exists, state } = loadInstallationState(realRoot);
  if (!exists) {
    throw new Error(`No installation state found at ${realRoot}.`);
  }

  const op = state.installationOperations.find((o) => o.operationId === operationId);
  if (!op) {
    throw new Error(`Installation operation "${operationId}" not found.`);
  }

  const backup: BackupRecord | undefined = state.backups.find(
    (b) => b.operationId === operationId || op.backupRefs.includes(b.backupId)
  );

  const restoredFiles: string[] = [];
  const removedFiles: string[] = [];
  const conflicts: string[] = [];
  const errors: string[] = [];

  for (const changed of op.changedFiles) {
    let targetPath: string;
    try {
      targetPath = resolveSafeTargetPath(realRoot, changed.path);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
      continue;
    }

    const targetExists = fs.existsSync(targetPath);
    if (targetExists) {
      const currentHash = sha256(fs.readFileSync(targetPath, "utf8"));
      if (currentHash !== changed.postHash) {
        conflicts.push(
          `Refused to overwrite "${changed.path}": file was modified after operation ${operationId}.`
        );
        continue;
      }
    }

    const bkpEntry = backup?.files.find((f) => f.relativePath === changed.path);

    if (changed.changeType === "created") {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        if (fs.existsSync(targetPath)) {
          errors.push(`Failed to remove "${changed.path}" during rollback.`);
        } else {
          removedFiles.push(changed.path);
          cleanupEmptyParentDirs(realRoot, targetPath);
        }
      }
      continue;
    }

    if (!bkpEntry || !bkpEntry.existedBefore || !bkpEntry.backupFilePath) {
      errors.push(`Missing backup for modified file "${changed.path}".`);
      continue;
    }

    const absBackupFile = resolveSafeTargetPath(realRoot, bkpEntry.backupFilePath);
    if (!fs.existsSync(absBackupFile)) {
      errors.push(`Backup file missing on disk: ${bkpEntry.backupFilePath}.`);
      continue;
    }

    const backupContent = fs.readFileSync(absBackupFile, "utf8");
    const backupHash = sha256(backupContent);
    if (bkpEntry.originalHash && backupHash !== bkpEntry.originalHash) {
      errors.push(`Corrupted backup hash for "${changed.path}".`);
      continue;
    }

    // A missing target is expected when uninstall deleted the managed file.
    safeWriteFile(realRoot, changed.path, backupContent, targetExists ? changed.postHash : null);
    if (bkpEntry.originalMode !== null) {
      try {
        fs.chmodSync(targetPath, bkpEntry.originalMode);
      } catch {
        // Non-fatal
      }
    }

    const restoredHash = sha256(fs.readFileSync(targetPath, "utf8"));
    if (bkpEntry.originalHash && restoredHash !== bkpEntry.originalHash) {
      errors.push(`Post-rollback hash verification failed for "${changed.path}".`);
    } else {
      restoredFiles.push(changed.path);
    }
  }

  let status: RollbackResult["status"] = "rolled_back";
  if (conflicts.length > 0 || errors.length > 0) {
    status = restoredFiles.length > 0 || removedFiles.length > 0 ? "partial" : "rollback_failed";
  }

  const updatedOp: InstallationOperationRecord = {
    ...op,
    result: status === "rolled_back" ? "rolled_back" : op.result,
    rollbackStatus: status,
  };

  state.installationOperations = state.installationOperations.map((o) =>
    o.operationId === operationId ? updatedOp : o
  );

  if (status === "rolled_back") {
    const affectedPaths = new Set(op.changedFiles.map((c) => c.path));
    state.installedResources = state.installedResources.filter(
      (r) => !r.installedPaths.every((p) => affectedPaths.has(p))
    );
  }

  state.auditHistory.push({
    timestamp: new Date().toISOString(),
    eventType: "rollback_operation",
    operationId,
    verdictOrResult: status,
    details: `Restored=${restoredFiles.length}, Removed=${removedFiles.length}, Conflicts=${conflicts.length}, Errors=${errors.length}`,
  });

  saveInstallationStateAtomic(realRoot, state);

  return {
    operationId,
    status,
    restoredFiles,
    removedFiles,
    conflicts,
    errors,
  };
}

export function recoverInterruptedOperation(
  projectRoot: string,
  operationId?: string
): RecoveryResult {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const { exists, state } = loadInstallationState(realRoot);
  if (!exists) {
    throw new Error(`No installation state found at ${realRoot}.`);
  }

  const incompleteStates = new Set([
    "PREPARED",
    "APPLYING",
    "ROLLING_BACK",
    "RECOVERY_REQUIRED",
  ]);
  const journal: TransactionJournalEntry | undefined = operationId
    ? state.transactionJournal.find((j) => j.operationId === operationId)
    : state.transactionJournal.find((j) => incompleteStates.has(j.state));

  if (!journal) {
    throw new Error(
      operationId
        ? `Transaction journal entry "${operationId}" not found.`
        : "No incomplete installation transaction found to recover."
    );
  }

  if (journal.state === "COMMITTED" || journal.state === "ROLLED_BACK") {
    throw new Error(`Transaction "${journal.operationId}" is already finalized (${journal.state}).`);
  }

  const lockCleared = releaseStaleLockDuringRecovery(realRoot);
  const recoveryLock = acquireProjectLock(realRoot, `recovery_${crypto.randomUUID().slice(0, 12)}`);
  try {
  const backup = state.backups.find(
    (b) => b.operationId === journal.operationId || b.backupId === journal.backupId
  );

  const fileReports: RecoveryFileReport[] = [];
  const conflicts: string[] = [];
  const errors: string[] = [];

  for (const pf of journal.plannedFiles) {
    const resolved = resolveSafeTargetPath(realRoot, pf.relativePath);
    const fileExists = fs.existsSync(resolved);

    if (!fileExists) {
      if (pf.originalHash === null || pf.changeType === "deleted-managed-file") {
        fileReports.push({
          relativePath: pf.relativePath,
          classification:
            pf.changeType === "deleted-managed-file" ? "applied_expected" : "unchanged_original",
        });
      } else {
        fileReports.push({ relativePath: pf.relativePath, classification: "missing_unexpectedly" });
        conflicts.push(`Expected file "${pf.relativePath}" is unexpectedly missing.`);
      }
      continue;
    }

    const currentHash = sha256(fs.readFileSync(resolved, "utf8"));
    if (pf.expectedNewHash !== null && currentHash === pf.expectedNewHash) {
      fileReports.push({ relativePath: pf.relativePath, classification: "applied_expected" });
    } else if (pf.originalHash !== null && currentHash === pf.originalHash) {
      fileReports.push({ relativePath: pf.relativePath, classification: "unchanged_original" });
    } else {
      fileReports.push({ relativePath: pf.relativePath, classification: "modified_unexpectedly" });
      conflicts.push(
        `File "${pf.relativePath}" was modified unexpectedly; refusing to overwrite user changes.`
      );
    }
  }

  // Verify backup integrity before attempting any restore
  for (const pf of journal.plannedFiles) {
    if (pf.originalHash !== null) {
      const bkpEntry = backup?.files.find((f) => f.relativePath === pf.relativePath);
      if (!bkpEntry || !bkpEntry.backupFilePath) {
        errors.push(`Missing backup entry for "${pf.relativePath}".`);
      } else {
        const absBkp = resolveSafeTargetPath(realRoot, bkpEntry.backupFilePath);
        if (!fs.existsSync(absBkp)) {
          errors.push(`Backup file missing on disk: ${bkpEntry.backupFilePath}.`);
        } else if (sha256(fs.readFileSync(absBkp, "utf8")) !== pf.originalHash) {
          errors.push(`Backup hash mismatch for "${pf.relativePath}".`);
        }
      }
    }
  }

  if (conflicts.length > 0 || errors.length > 0) {
    const updatedJournal: TransactionJournalEntry = {
      ...journal,
      state: "RECOVERY_REQUIRED",
      updatedAt: new Date().toISOString(),
      recoveryNotes: [...conflicts, ...errors],
    };
    state.transactionJournal = state.transactionJournal.map((j) =>
      j.operationId === journal.operationId ? updatedJournal : j
    );
    state.auditHistory.push({
      timestamp: new Date().toISOString(),
      eventType: "recovery_operation",
      operationId: journal.operationId,
      verdictOrResult: "RECOVERY_REQUIRED",
      details: `Manual recovery required: ${[...conflicts, ...errors].join(" | ")}`,
    });
    saveInstallationStateAtomic(realRoot, state);

    return {
      operationId: journal.operationId,
      status: "RECOVERY_REQUIRED",
      fileReports,
      restoredFiles: [],
      removedFiles: [],
      conflicts,
      errors,
      lockCleared,
    };
  }

  // Safe to roll back cleanly
  journal.state = "ROLLING_BACK";
  journal.updatedAt = new Date().toISOString();
  saveInstallationStateAtomic(realRoot, state);

  const restoredFiles: string[] = [];
  const removedFiles: string[] = [];

  for (const pf of journal.plannedFiles) {
    const resolved = resolveSafeTargetPath(realRoot, pf.relativePath);
    if (pf.changeType === "created") {
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
        removedFiles.push(pf.relativePath);
        cleanupEmptyParentDirs(realRoot, resolved);
      }
      continue;
    }

    const bkpEntry = backup!.files.find((f) => f.relativePath === pf.relativePath)!;
    const absBkp = resolveSafeTargetPath(realRoot, bkpEntry.backupFilePath!);
    const backupContent = fs.readFileSync(absBkp, "utf8");
    if (pf.changeType === "deleted-managed-file") {
      if (!fs.existsSync(resolved)) {
        safeWriteFile(realRoot, pf.relativePath, backupContent, null);
        restoredFiles.push(pf.relativePath);
      }
      // If file still exists with originalHash, it was not yet deleted before crash; nothing to restore.
    } else {
      safeWriteFile(realRoot, pf.relativePath, backupContent, pf.expectedNewHash);
      restoredFiles.push(pf.relativePath);
    }
  }

  const finalJournal: TransactionJournalEntry = {
    ...journal,
    state: "ROLLED_BACK",
    updatedAt: new Date().toISOString(),
    recoveryNotes: [`Recovered cleanly: restored=${restoredFiles.length}, removed=${removedFiles.length}.`],
  };
  state.transactionJournal = state.transactionJournal.map((j) =>
    j.operationId === journal.operationId ? finalJournal : j
  );
  state.auditHistory.push({
    timestamp: new Date().toISOString(),
    eventType: "recovery_operation",
    operationId: journal.operationId,
    verdictOrResult: "ROLLED_BACK",
    details: `Recovered interrupted operation: restored=${restoredFiles.length}, removed=${removedFiles.length}.`,
  });
  saveInstallationStateAtomic(realRoot, state);

  return {
    operationId: journal.operationId,
    status: "ROLLED_BACK",
    fileReports,
    restoredFiles,
    removedFiles,
    conflicts: [],
    errors: [],
    lockCleared,
  };
  } finally {
    releaseProjectLock(realRoot, recoveryLock);
  }
}

export function executeRollbackSafely(projectRoot: string, operationId: string): RollbackResult {
  try {
    return executeRollback(projectRoot, operationId);
  } catch (err) {
    return {
      operationId,
      status: "rollback_failed",
      restoredFiles: [],
      removedFiles: [],
      conflicts: [],
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }
}
