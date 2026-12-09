import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const MAX_EMITTED_FILE_BYTES = 1024 * 1024; // 1 MiB safety limit

export function sha256(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

export function managedBlockBegin(blockId: string): string {
  return `<!-- BEGIN CREATIQ MANAGED BLOCK: ${blockId} -->`;
}

export function managedBlockEnd(blockId: string): string {
  return `<!-- END CREATIQ MANAGED BLOCK: ${blockId} -->`;
}

/**
 * Checks every existing path segment from realRoot down to targetPath to reject
 * any symlink in the chain, preventing symlink-based directory or file redirection.
 */
export function assertNoSymlinkInChain(realRoot: string, targetPath: string): void {
  const rel = path.relative(realRoot, targetPath);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path "${targetPath}" is outside project root "${realRoot}".`);
  }
  const segments = rel.split(path.sep).filter(Boolean);
  let current = realRoot;
  for (const seg of segments) {
    current = path.join(current, seg);
    if (!fs.existsSync(current)) {
      break;
    }
    const lstat = fs.lstatSync(current);
    if (lstat.isSymbolicLink()) {
      throw new Error(`Symlink rejected in managed path segment: "${current}".`);
    }
  }
}

/**
 * Resolves a relative target path inside projectRoot and rejects traversal,
 * absolute escapes, null bytes, and symlink escapes outside root.
 */
export function resolveSafeTargetPath(projectRoot: string, relativePath: string): string {
  if (!relativePath || relativePath.includes("\0")) {
    throw new Error(`Unsafe target path "${relativePath}": empty or contains null byte.`);
  }
  if (path.isAbsolute(relativePath)) {
    throw new Error(`Unsafe target path "${relativePath}": absolute paths are prohibited.`);
  }

  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const candidate = path.resolve(realRoot, relativePath);

  if (candidate !== realRoot && !candidate.startsWith(realRoot + path.sep)) {
    throw new Error(`Path traversal detected: "${relativePath}" escapes project root.`);
  }

  // Reject any symlink along the chain (existing segments)
  assertNoSymlinkInChain(realRoot, candidate);

  // Also verify deepest existing ancestor resolves inside realRoot
  let current = candidate;
  while (true) {
    if (fs.existsSync(current)) {
      const realCurrent = fs.realpathSync(current);
      if (realCurrent !== realRoot && !realCurrent.startsWith(realRoot + path.sep)) {
        throw new Error(`Symlink escape detected: "${current}" resolves outside project root.`);
      }
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return candidate;
}

/**
 * Creates parent directories segment-by-segment, rejecting symlinks at every step.
 */
export function ensureSafeParentDirs(realRoot: string, resolvedTargetPath: string): void {
  const parentDir = path.dirname(resolvedTargetPath);
  const rel = path.relative(realRoot, parentDir);
  if (!rel) return;
  const segments = rel.split(path.sep).filter(Boolean);
  let current = realRoot;
  for (const seg of segments) {
    current = path.join(current, seg);
    if (fs.existsSync(current)) {
      const st = fs.lstatSync(current);
      if (st.isSymbolicLink()) {
        throw new Error(`Symlink rejected in parent directory: "${current}".`);
      }
      if (!st.isDirectory()) {
        throw new Error(`Expected directory at "${current}", found non-directory.`);
      }
    } else {
      fs.mkdirSync(current);
    }
  }
}

/**
 * Safely writes a file inside projectRoot with TOCTOU mitigations:
 * - Re-validates path containment and rejects symlinks immediately before write.
 * - For new files (expectedPreHash === null), uses O_CREAT | O_EXCL | O_NOFOLLOW.
 * - For existing files, verifies current hash === expectedPreHash, writes to an
 *   exclusive O_EXCL | O_NOFOLLOW temp file, and atomically renames.
 */
export function safeWriteFile(
  projectRoot: string,
  relativePath: string,
  content: string,
  expectedPreHash: string | null
): void {
  assertSafeContent(content, relativePath);
  const realRoot = fs.realpathSync(path.resolve(projectRoot));
  const resolved = resolveSafeTargetPath(realRoot, relativePath);
  ensureSafeParentDirs(realRoot, resolved);
  assertNoSymlinkInChain(realRoot, resolved);

  const noFollow = fs.constants.O_NOFOLLOW ?? 0;

  if (expectedPreHash === null) {
    if (fs.existsSync(resolved)) {
      throw new Error(
        `TOCTOU conflict: "${relativePath}" appeared unexpectedly before creation.`
      );
    }
    const fd = fs.openSync(
      resolved,
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow,
      0o644
    );
    try {
      fs.writeFileSync(fd, content, "utf8");
    } finally {
      fs.closeSync(fd);
    }
    return;
  }

  // Existing file update: verify it is a regular file, not a symlink, and hash matches
  if (!fs.existsSync(resolved)) {
    throw new Error(`TOCTOU conflict: "${relativePath}" disappeared before update.`);
  }
  const lstat = fs.lstatSync(resolved);
  if (lstat.isSymbolicLink() || !lstat.isFile()) {
    throw new Error(`Refusing to overwrite non-regular file or symlink at "${relativePath}".`);
  }

  // Open existing with O_RDONLY | O_NOFOLLOW to verify hash safely
  const readFd = fs.openSync(resolved, fs.constants.O_RDONLY | noFollow);
  let currentContent: string;
  try {
    currentContent = fs.readFileSync(readFd, "utf8");
  } finally {
    fs.closeSync(readFd);
  }

  const currentHash = sha256(currentContent);
  if (currentHash !== expectedPreHash) {
    throw new Error(
      `TOCTOU conflict: "${relativePath}" was modified after inspection (expected ${expectedPreHash.slice(
        0,
        8
      )}, got ${currentHash.slice(0, 8)}).`
    );
  }

  const tmpPath = `${resolved}.creatiq.tmp.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  const writeFd = fs.openSync(
    tmpPath,
    fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow,
    lstat.mode
  );
  try {
    fs.writeFileSync(writeFd, content, "utf8");
  } catch (err) {
    fs.closeSync(writeFd);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
  fs.closeSync(writeFd);

  // Re-verify target is still not a symlink immediately before rename
  assertNoSymlinkInChain(realRoot, resolved);
  fs.renameSync(tmpPath, resolved);
}

export function assertSafeContent(content: string, relativePath: string): void {
  const byteLen = Buffer.byteLength(content, "utf8");
  if (byteLen > MAX_EMITTED_FILE_BYTES) {
    throw new Error(
      `Content for "${relativePath}" exceeds safety size limit (${byteLen} > ${MAX_EMITTED_FILE_BYTES} bytes).`
    );
  }
  const ext = path.extname(relativePath).toLowerCase();
  if (![".md", ".json", ".yaml", ".yml", ".txt"].includes(ext)) {
    throw new Error(
      `Unexpected file type "${ext}" for "${relativePath}". Installer only writes safe documentation/config files.`
    );
  }
}

export interface ManagedBlockInspection {
  status: "absent" | "valid" | "duplicate" | "malformed";
  blockContent: string | null;
  startIndex: number;
  endIndex: number;
}

export function inspectManagedBlockContent(
  fileContent: string,
  blockId: string
): ManagedBlockInspection {
  const beginMarker = managedBlockBegin(blockId);
  const endMarker = managedBlockEnd(blockId);

  const beginPositions: number[] = [];
  const endPositions: number[] = [];

  let idx = fileContent.indexOf(beginMarker);
  while (idx !== -1) {
    beginPositions.push(idx);
    idx = fileContent.indexOf(beginMarker, idx + beginMarker.length);
  }

  idx = fileContent.indexOf(endMarker);
  while (idx !== -1) {
    endPositions.push(idx);
    idx = fileContent.indexOf(endMarker, idx + endMarker.length);
  }

  if (beginPositions.length === 0 && endPositions.length === 0) {
    return { status: "absent", blockContent: null, startIndex: -1, endIndex: -1 };
  }

  if (beginPositions.length > 1 || endPositions.length > 1) {
    return { status: "duplicate", blockContent: null, startIndex: -1, endIndex: -1 };
  }

  if (
    beginPositions.length !== 1 ||
    endPositions.length !== 1 ||
    endPositions[0] < beginPositions[0]
  ) {
    return { status: "malformed", blockContent: null, startIndex: -1, endIndex: -1 };
  }

  const startIndex = beginPositions[0];
  const endIndex = endPositions[0] + endMarker.length;
  const innerStart = startIndex + beginMarker.length;
  const blockContent = fileContent.slice(innerStart, endPositions[0]).trim();

  return { status: "valid", blockContent, startIndex, endIndex };
}

export function upsertManagedBlock(
  existingContent: string | null,
  blockId: string,
  innerContent: string
): string {
  const renderedBlock = `${managedBlockBegin(blockId)}\n${innerContent.trimEnd()}\n${managedBlockEnd(
    blockId
  )}`;

  if (existingContent === null) {
    return renderedBlock + "\n";
  }

  const inspection = inspectManagedBlockContent(existingContent, blockId);
  if (inspection.status === "duplicate" || inspection.status === "malformed") {
    throw new Error(
      `Cannot safely update managed block "${blockId}": existing markers are ${inspection.status}.`
    );
  }

  if (inspection.status === "absent") {
    const trimmed = existingContent.trimEnd();
    return trimmed.length > 0 ? `${trimmed}\n\n${renderedBlock}\n` : `${renderedBlock}\n`;
  }

  const before = existingContent.slice(0, inspection.startIndex);
  const after = existingContent.slice(inspection.endIndex);
  return `${before}${renderedBlock}${after}`;
}

export function removeManagedBlock(
  existingContent: string,
  blockId: string
): { remainingContent: string; hadUserContentOutside: boolean } {
  const inspection = inspectManagedBlockContent(existingContent, blockId);
  if (inspection.status === "duplicate" || inspection.status === "malformed") {
    throw new Error(
      `Cannot safely remove managed block "${blockId}": existing markers are ${inspection.status}.`
    );
  }
  if (inspection.status === "absent") {
    return {
      remainingContent: existingContent,
      hadUserContentOutside: existingContent.trim().length > 0,
    };
  }

  const before = existingContent.slice(0, inspection.startIndex).trimEnd();
  const after = existingContent.slice(inspection.endIndex).trimStart();
  const combined = [before, after].filter((s) => s.length > 0).join("\n\n");
  const hadUserContentOutside = combined.trim().length > 0;
  return {
    remainingContent: hadUserContentOutside ? `${combined}\n` : "",
    hadUserContentOutside,
  };
}
