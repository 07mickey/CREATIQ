import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  assertNoSymlinkInChain,
  ensureSafeParentDirs,
  resolveSafeTargetPath,
  sha256,
} from "./file-operations.js";
import type { BackupRecord } from "./state.js";

export function createVerifiedBackup(
  projectRoot: string,
  operationId: string,
  relativePaths: string[]
): BackupRecord {
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const backupId = `bkp_${crypto.randomUUID().slice(0, 12)}`;
  const backupRelDir = path.join(".creatiq", "backups", backupId);
  const backupDir = path.join(realRoot, backupRelDir);
  ensureSafeParentDirs(realRoot, path.join(backupDir, "placeholder.txt"));
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir);
  }

  const noFollow = fs.constants.O_NOFOLLOW ?? 0;
  const files: BackupRecord["files"] = [];

  for (const relPath of relativePaths) {
    const resolved = resolveSafeTargetPath(realRoot, relPath);
    if (!fs.existsSync(resolved)) {
      files.push({
        relativePath: relPath,
        existedBefore: false,
        originalHash: null,
        backupFilePath: null,
        originalMode: null,
      });
      continue;
    }

    const lstat = fs.lstatSync(resolved);
    if (lstat.isSymbolicLink() || !lstat.isFile()) {
      throw new Error(`Refusing to back up symlink or non-regular file at "${relPath}".`);
    }

    const readFd = fs.openSync(resolved, fs.constants.O_RDONLY | noFollow);
    let content: string;
    try {
      content = fs.readFileSync(readFd, "utf8");
    } finally {
      fs.closeSync(readFd);
    }

    const originalHash = sha256(content);
    const backupFilePath = path.join(backupDir, relPath);
    ensureSafeParentDirs(realRoot, backupFilePath);
    assertNoSymlinkInChain(realRoot, backupFilePath);

    const bkpFd = fs.openSync(
      backupFilePath,
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow,
      0o600
    );
    try {
      fs.writeFileSync(bkpFd, content, "utf8");
    } finally {
      fs.closeSync(bkpFd);
    }

    const verifiedHash = sha256(fs.readFileSync(backupFilePath, "utf8"));
    if (verifiedHash !== originalHash) {
      throw new Error(`Backup verification failed for "${relPath}": hash mismatch.`);
    }

    files.push({
      relativePath: relPath,
      existedBefore: true,
      originalHash,
      backupFilePath: path.relative(realRoot, backupFilePath),
      originalMode: lstat.mode,
    });
  }

  return {
    backupId,
    operationId,
    createdAt: new Date().toISOString(),
    backupDir: path.relative(realRoot, backupDir),
    files,
  };
}
