import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertNoSymlinkInChain, ensureSafeParentDirs } from "./file-operations.js";

export interface ProjectLockRecord {
  lockId: string;
  projectRoot: string;
  pid: number;
  hostname: string;
  operationId: string;
  createdAt: string;
}

export function getLockFilePath(projectRoot: string): string {
  return path.join(fs.realpathSync(path.resolve(projectRoot)), ".creatiq", "install.lock");
}

export function isProcessAlive(pid: number): boolean | "unknown" {
  if (!Number.isInteger(pid) || pid <= 0) return "unknown";
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ESRCH") return false;
    if (code === "EPERM") return true; // Process exists, owned by another user
    return "unknown";
  }
}

export function readProjectLock(projectRoot: string): ProjectLockRecord | null {
  const lockPath = getLockFilePath(projectRoot);
  if (!fs.existsSync(lockPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, "utf8")) as Partial<ProjectLockRecord>;
    if (
      typeof parsed?.lockId !== "string" ||
      typeof parsed?.pid !== "number" ||
      typeof parsed?.hostname !== "string" ||
      typeof parsed?.operationId !== "string"
    ) {
      throw new Error("Incomplete lock metadata.");
    }
    return parsed as ProjectLockRecord;
  } catch (err) {
    throw new Error(
      `Corrupted or unreadable project lock at ${lockPath}: ${
        err instanceof Error ? err.message : String(err)
      }. Failing closed.`
    );
  }
}

export function acquireProjectLock(projectRoot: string, operationId: string): ProjectLockRecord {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const lockPath = path.join(realRoot, ".creatiq", "install.lock");
  ensureSafeParentDirs(realRoot, lockPath);
  assertNoSymlinkInChain(realRoot, lockPath);

  const record: ProjectLockRecord = {
    lockId: `lock_${crypto.randomUUID().slice(0, 12)}`,
    projectRoot: realRoot,
    pid: process.pid,
    hostname: os.hostname(),
    operationId,
    createdAt: new Date().toISOString(),
  };

  const noFollow = fs.constants.O_NOFOLLOW ?? 0;

  try {
    const fd = fs.openSync(
      lockPath,
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow,
      0o600
    );
    try {
      fs.writeFileSync(fd, JSON.stringify(record, null, 2) + "\n", "utf8");
    } finally {
      fs.closeSync(fd);
    }
    return record;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "EEXIST") {
      throw err;
    }

    const existing = readProjectLock(realRoot);
    if (!existing) {
      throw new Error(`Project lock conflict at ${lockPath}.`);
    }

    const sameHost = existing.hostname === os.hostname();
    const alive = sameHost ? isProcessAlive(existing.pid) : "unknown";

    if (alive === true) {
      throw new Error(
        `Concurrent installation blocked: lock held by active PID ${existing.pid} (operation ${existing.operationId}, created ${existing.createdAt}).`
      );
    }
    if (alive === false) {
      throw new Error(
        `Stale installation lock detected from terminated PID ${existing.pid} (operation ${existing.operationId}). Run recovery (--recover) before starting a new installation.`
      );
    }
    throw new Error(
      `Installation lock held by unknown owner (PID ${existing.pid} on host ${existing.hostname}, operation ${existing.operationId}). Failing closed.`
    );
  }
}

export function releaseProjectLock(projectRoot: string, lock: ProjectLockRecord): void {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const lockPath = path.join(realRoot, ".creatiq", "install.lock");
  if (!fs.existsSync(lockPath)) return;

  const existing = readProjectLock(realRoot);
  if (!existing) return;

  if (existing.lockId !== lock.lockId || existing.pid !== process.pid) {
    throw new Error(
      `Refusing to release lock owned by PID ${existing.pid} (${existing.lockId}) from PID ${process.pid}.`
    );
  }

  fs.unlinkSync(lockPath);
}

export function releaseStaleLockDuringRecovery(projectRoot: string): boolean {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const lockPath = path.join(realRoot, ".creatiq", "install.lock");
  if (!fs.existsSync(lockPath)) return false;

  const existing = readProjectLock(realRoot);
  if (!existing) return false;

  if (existing.hostname === os.hostname() && isProcessAlive(existing.pid) === true) {
    throw new Error(
      `Cannot clear lock during recovery: owning PID ${existing.pid} is still active.`
    );
  }
  if (existing.hostname !== os.hostname()) {
    throw new Error(
      `Cannot auto-clear lock from remote host "${existing.hostname}"; remove manually after confirming process stopped.`
    );
  }

  fs.unlinkSync(lockPath);
  return true;
}
