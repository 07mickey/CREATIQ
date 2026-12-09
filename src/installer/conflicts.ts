import fs from "node:fs";
import type { PlannedFileEmission } from "../adapters/types.js";
import {
  assertSafeContent,
  inspectManagedBlockContent,
  resolveSafeTargetPath,
  sha256,
} from "./file-operations.js";
import type { CreatiqPersistentState } from "./state.js";

export interface FileConflict {
  relativePath: string;
  reason: string;
  severity: "blocking" | "requires-confirmation";
}

export interface PlannedFileAction {
  emission: PlannedFileEmission;
  resolvedPath: string;
  actionType: "create" | "update-managed-block" | "update-managed-file" | "unchanged" | "conflict";
  requiresConfirmation: boolean;
  conflict: FileConflict | null;
}

export function analyzeFileConflicts(
  projectRoot: string,
  emissions: PlannedFileEmission[],
  state: CreatiqPersistentState
): PlannedFileAction[] {
  const knownManagedHashes = new Map<string, string>();
  for (const res of state.installedResources) {
    for (const [relPath, hash] of Object.entries(res.contentHashes)) {
      knownManagedHashes.set(relPath, hash);
    }
  }

  return emissions.map((emission) => {
    assertSafeContent(emission.content, emission.relativePath);
    const resolvedPath = resolveSafeTargetPath(projectRoot, emission.relativePath);
    const exists = fs.existsSync(resolvedPath);

    if (emission.mode === "managed-block") {
      const blockId = emission.blockId ?? "creatiq-core";
      if (!exists) {
        return {
          emission,
          resolvedPath,
          actionType: "create",
          requiresConfirmation: false,
          conflict: null,
        };
      }

      const existingText = fs.readFileSync(resolvedPath, "utf8");
      const inspection = inspectManagedBlockContent(existingText, blockId);

      if (inspection.status === "duplicate" || inspection.status === "malformed") {
        return {
          emission,
          resolvedPath,
          actionType: "conflict",
          requiresConfirmation: true,
          conflict: {
            relativePath: emission.relativePath,
            reason: `Existing file has ${inspection.status} CREATIQ managed-block markers (${blockId}).`,
            severity: "blocking",
          },
        };
      }

      if (inspection.status === "absent") {
        return {
          emission,
          resolvedPath,
          actionType: "update-managed-block",
          requiresConfirmation: true,
          conflict: {
            relativePath: emission.relativePath,
            reason: `Existing user-authored file "${emission.relativePath}" requires explicit confirmation before inserting managed block.`,
            severity: "requires-confirmation",
          },
        };
      }

      // Valid block exists: check if identical or user-modified inside managed block
      const currentBlockHash = sha256(inspection.blockContent ?? "");
      const desiredBlockHash = sha256(emission.content.trim());
      if (currentBlockHash === desiredBlockHash) {
        return {
          emission,
          resolvedPath,
          actionType: "unchanged",
          requiresConfirmation: false,
          conflict: null,
        };
      }

      const recordedHash = knownManagedHashes.get(emission.relativePath);
      if (recordedHash && recordedHash !== currentBlockHash) {
        return {
          emission,
          resolvedPath,
          actionType: "conflict",
          requiresConfirmation: true,
          conflict: {
            relativePath: emission.relativePath,
            reason: `Managed block in "${emission.relativePath}" was modified by user since last CREATIQ install.`,
            severity: "blocking",
          },
        };
      }

      return {
        emission,
        resolvedPath,
        actionType: "update-managed-block",
        requiresConfirmation: false,
        conflict: null,
      };
    }

    // mode === "managed-file"
    if (!exists) {
      return {
        emission,
        resolvedPath,
        actionType: "create",
        requiresConfirmation: false,
        conflict: null,
      };
    }

    const existingText = fs.readFileSync(resolvedPath, "utf8");
    const currentHash = sha256(existingText);
    const desiredHash = sha256(emission.content);

    if (currentHash === desiredHash) {
      return {
        emission,
        resolvedPath,
        actionType: "unchanged",
        requiresConfirmation: false,
        conflict: null,
      };
    }

    const recordedHash = knownManagedHashes.get(emission.relativePath);
    if (!recordedHash || recordedHash !== currentHash) {
      return {
        emission,
        resolvedPath,
        actionType: "conflict",
        requiresConfirmation: true,
        conflict: {
          relativePath: emission.relativePath,
          reason: `Existing file "${emission.relativePath}" was not created by CREATIQ or was modified locally.`,
          severity: "blocking",
        },
      };
    }

    return {
      emission,
      resolvedPath,
      actionType: "update-managed-file",
      requiresConfirmation: false,
      conflict: null,
    };
  });
}
