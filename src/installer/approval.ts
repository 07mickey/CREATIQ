import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ApprovalRecord, ResourceAction } from "../resources/index.js";
import type { ScopedApprovalRecord } from "./state.js";

export function normalizeProjectPath(p: string): string {
  const resolved = path.resolve(p);
  try {
    return fs.existsSync(resolved) ? fs.realpathSync(resolved) : resolved;
  } catch {
    return resolved;
  }
}

export interface ApprovalScopeQuery {
  resourceId: string;
  action: ResourceAction;
  version: string;
  targetProject: string;
  environment: string;
  expectedEvidenceSummary?: string;
  now?: Date;
}

export interface ApprovalCheckResult {
  valid: boolean;
  status: "granted" | "missing" | "rejected" | "revoked" | "expired" | "invalidated";
  matchingRecord: ScopedApprovalRecord | null;
  reason: string;
}

export function createScopedApproval(input: {
  planId: string;
  resourceId: string;
  action: ResourceAction;
  version: string;
  targetProject: string;
  environment: string;
  status: "granted" | "rejected";
  source: ScopedApprovalRecord["source"];
  evidenceSummary: string;
  conditions?: string[];
  expiresAt?: string | null;
}): ScopedApprovalRecord {
  return {
    id: `apr_${crypto.randomUUID().slice(0, 12)}`,
    planId: input.planId,
    resourceId: input.resourceId,
    action: input.action,
    version: input.version,
    targetProject: normalizeProjectPath(input.targetProject),
    environment: input.environment,
    status: input.status,
    source: input.source,
    decidedAt: new Date().toISOString(),
    expiresAt: input.expiresAt ?? null,
    revokedAt: null,
    evidenceSummary: input.evidenceSummary,
    conditions: input.conditions ?? [],
  };
}

export function revokeScopedApproval(
  records: ScopedApprovalRecord[],
  approvalId: string
): { updated: ScopedApprovalRecord[]; revokedRecord: ScopedApprovalRecord } {
  const target = records.find((r) => r.id === approvalId);
  if (!target) {
    throw new Error(`Approval "${approvalId}" not found.`);
  }
  const now = new Date().toISOString();
  const revokedRecord: ScopedApprovalRecord = {
    ...target,
    status: "revoked",
    revokedAt: now,
  };
  return {
    updated: records.map((r) => (r.id === approvalId ? revokedRecord : r)),
    revokedRecord,
  };
}

export function checkScopedApproval(
  records: ScopedApprovalRecord[],
  query: ApprovalScopeQuery
): ApprovalCheckResult {
  const absProject = normalizeProjectPath(query.targetProject);
  const now = query.now ?? new Date();

  // Find latest matching record for exact 5-tuple scope
  const matches = records.filter(
    (r) =>
      r.resourceId === query.resourceId &&
      r.action === query.action &&
      r.version === query.version &&
      normalizeProjectPath(r.targetProject) === absProject &&
      r.environment === query.environment
  );

  if (matches.length === 0) {
    return {
      valid: false,
      status: "missing",
      matchingRecord: null,
      reason: `No approval found for (${query.resourceId}, ${query.action}, ${query.version}, ${absProject}, ${query.environment}).`,
    };
  }

  const latest = matches[matches.length - 1];

  if (latest.status === "revoked") {
    return {
      valid: false,
      status: "revoked",
      matchingRecord: latest,
      reason: `Approval ${latest.id} was revoked at ${latest.revokedAt ?? "unknown time"}.`,
    };
  }

  if (latest.status === "rejected") {
    return {
      valid: false,
      status: "rejected",
      matchingRecord: latest,
      reason: `User explicitly rejected "${query.action}" for ${query.resourceId} (${latest.id}).`,
    };
  }

  if (latest.status === "invalidated") {
    return {
      valid: false,
      status: "invalidated",
      matchingRecord: latest,
      reason: `Approval ${latest.id} was invalidated.`,
    };
  }

  if (latest.expiresAt && new Date(latest.expiresAt).getTime() <= now.getTime()) {
    return {
      valid: false,
      status: "expired",
      matchingRecord: latest,
      reason: `Approval ${latest.id} expired at ${latest.expiresAt}.`,
    };
  }

  if (
    query.expectedEvidenceSummary &&
    latest.evidenceSummary !== query.expectedEvidenceSummary
  ) {
    return {
      valid: false,
      status: "invalidated",
      matchingRecord: latest,
      reason: `Permission evidence changed since approval ${latest.id} was granted.`,
    };
  }

  return {
    valid: true,
    status: "granted",
    matchingRecord: latest,
    reason: `Valid scoped approval ${latest.id}.`,
  };
}

/**
 * Converts persisted ScopedApprovalRecords into the governance engine's ApprovalRecord format,
 * preserving rejections and filtering out expired/invalidated records.
 */
export function toGovernanceApprovals(
  records: ScopedApprovalRecord[],
  now = new Date()
): ApprovalRecord[] {
  const out: ApprovalRecord[] = [];
  for (const r of records) {
    if (r.status === "expired" || r.status === "invalidated") continue;
    if (r.expiresAt && new Date(r.expiresAt).getTime() <= now.getTime()) continue;
    out.push({
      id: r.id,
      resourceId: r.resourceId,
      action: r.action,
      version: r.version,
      targetProject: normalizeProjectPath(r.targetProject),
      environment: r.environment,
      decision:
        r.status === "granted"
          ? "approved"
          : r.status === "revoked"
            ? "revoked"
            : "rejected",
      decidedAt: r.decidedAt,
      conditions: r.conditions,
    });
  }
  return out;
}
