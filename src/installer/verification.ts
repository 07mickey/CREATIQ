import fs from "node:fs";
import { inspectManagedBlockContent, resolveSafeTargetPath, sha256 } from "./file-operations.js";
import type { InstallationOperationRecord } from "./state.js";

export interface PostInstallVerificationResult {
  passed: boolean;
  checks: string[];
  failures: string[];
}

export function verifyInstalledOperation(
  projectRoot: string,
  changedFiles: InstallationOperationRecord["changedFiles"],
  managedBlocks: Array<{ path: string; blockId: string }>
): PostInstallVerificationResult {
  const checks: string[] = [];
  const failures: string[] = [];

  for (const file of changedFiles) {
    try {
      const resolved = resolveSafeTargetPath(projectRoot, file.path);
      if (!fs.existsSync(resolved)) {
        failures.push(`Expected file missing after install: ${file.path}`);
        continue;
      }
      const actualHash = sha256(fs.readFileSync(resolved, "utf8"));
      if (actualHash !== file.postHash) {
        failures.push(`Hash mismatch after write for: ${file.path}`);
        continue;
      }
      checks.push(`Verified hash & containment for ${file.path}`);
    } catch (err) {
      failures.push(
        `Containment check failed for ${file.path}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  for (const mb of managedBlocks) {
    try {
      const resolved = resolveSafeTargetPath(projectRoot, mb.path);
      const text = fs.readFileSync(resolved, "utf8");
      const inspection = inspectManagedBlockContent(text, mb.blockId);
      if (inspection.status !== "valid") {
        failures.push(
          `Managed block "${mb.blockId}" in ${mb.path} is ${inspection.status} after write.`
        );
      } else {
        checks.push(`Verified managed block "${mb.blockId}" in ${mb.path}`);
      }
    } catch (err) {
      failures.push(
        `Managed block verification failed for ${mb.path}: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  return {
    passed: failures.length === 0,
    checks,
    failures,
  };
}
