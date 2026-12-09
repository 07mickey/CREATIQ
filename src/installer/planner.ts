import crypto from "node:crypto";
import path from "node:path";
import { getAdapterEmitter } from "../adapters/index.js";
import type { AdapterTarget } from "../compiler/index.js";
import { inspectProject } from "../inspector/index.js";
import {
  evaluateResourceGovernance,
  loadResourceCatalog,
  type CompatibilityStatus,
  type GovernanceEvaluation,
  type ResourceDescriptor,
} from "../resources/index.js";
import { loadCanonicalCatalog, recommendSkills, type TaskType } from "../skills/index.js";
import { checkScopedApproval, normalizeProjectPath, toGovernanceApprovals } from "./approval.js";
import { analyzeFileConflicts, type FileConflict, type PlannedFileAction } from "./conflicts.js";
import { loadInstallationState } from "./state.js";

export type ResourceInstallMechanism =
  | "native-file-installation"
  | "configuration-integration"
  | "package-manager-installation"
  | "manual-acquisition"
  | "external-account-connection"
  | "reference-only"
  | "unsupported";

export interface PlannedResourceEntry {
  resourceId: string;
  name: string;
  version: string;
  requestedAction: "install" | "reuse" | "reference";
  mechanism: ResourceInstallMechanism;
  recommended: boolean;
  compatibility: CompatibilityStatus;
  permitted: boolean;
  requiresReview: boolean;
  requiresApproval: boolean;
  denied: boolean;
  readyForApplication: boolean;
  governance: GovernanceEvaluation;
  explanation: string;
}

export interface StructuredInstallPlan {
  planId: string;
  createdAt: string;
  targetProject: string;
  environment: string;
  adapterTarget: AdapterTarget;
  task: TaskType;
  selectedSkillIds: string[];
  requestedResources: PlannedResourceEntry[];
  plannedFileActions: PlannedFileAction[];
  conflicts: FileConflict[];
  backupRequired: boolean;
  verificationSteps: string[];
  rollbackStrategy: string;
  unresolvedQuestions: string[];
  readyToApplyAdapter: boolean;
  readyToApplyAll: boolean;
}

export function classifyResourceMechanism(resource: ResourceDescriptor): ResourceInstallMechanism {
  if (resource.capability_class === "visual-reference-only") return "reference-only";
  if (
    resource.capability_class === "static-asset-generator" ||
    resource.capability_class === "asset-pack" ||
    resource.capability_class === "token-generator"
  ) {
    return "manual-acquisition";
  }
  if (resource.capability_class === "hosted-sdk") return "external-account-connection";
  if (
    resource.capability_class === "npm-package" ||
    resource.capability_class === "npm-library" ||
    resource.capability_class === "npm-engine"
  ) {
    return "package-manager-installation";
  }
  if (
    resource.capability_class === "cli-registry" ||
    resource.capability_class === "copy-paste-snippet"
  ) {
    return "unsupported"; // No automated arbitrary CLI/snippet execution in Phase 2C without explicit support
  }
  return "unsupported";
}

export function buildInstallPlan(options: {
  frameworkRoot: string;
  targetProject: string;
  adapterTarget: AdapterTarget;
  environment?: string;
  task?: TaskType;
  resourceIds?: string[];
  resourceVersions?: Record<string, string>;
  allowConfirmedMerge?: boolean;
}): StructuredInstallPlan {
  const absProject = normalizeProjectPath(options.targetProject);
  const environment = options.environment ?? "local-dev";
  const task = options.task ?? "general";
  const planId = `plan_${crypto.randomUUID().slice(0, 12)}`;

  const { state } = loadInstallationState(absProject);
  const inspection = inspectProject(absProject, { frameworkRoot: options.frameworkRoot });
  const skillReport = recommendSkills(inspection, options.frameworkRoot, task);
  const canonicalCatalog = loadCanonicalCatalog(options.frameworkRoot);
  const resourceCatalog = loadResourceCatalog(options.frameworkRoot);

  const selectedSkillIds = skillReport.recommendations
    .filter((s) => s.available)
    .map((s) => s.skillId);

  const emitter = getAdapterEmitter(options.adapterTarget);
  const emissionResult = emitter.emit(
    options.frameworkRoot,
    Array.from(canonicalCatalog.values()),
    selectedSkillIds
  );

  const plannedFileActions = analyzeFileConflicts(absProject, emissionResult.emissions, state);
  const conflicts = plannedFileActions
    .filter((a) => a.conflict !== null)
    .map((a) => a.conflict!);

  const govApprovals = toGovernanceApprovals(state.approvalRecords);
  const detectedTechIds = new Set(
    inspection.technologies
      .filter(
        (t) =>
          t.technologyDeclared !== "not_declared" ||
          t.dependencyInstalled === "installed" ||
          t.sourceUsageDetected === "USAGE_DETECTED"
      )
      .map((t) => t.id)
  );

  const requestedResources: PlannedResourceEntry[] = [];
  const unresolvedQuestions: string[] = [];

  for (const resId of options.resourceIds ?? []) {
    const res = resourceCatalog.find((r) => r.id === resId);
    if (!res) {
      throw new Error(`Requested resource "${resId}" not found in catalog.`);
    }

    const mechanism = classifyResourceMechanism(res);
    const frameworks = res.frameworks ?? [];
    let compatibleBool: boolean | "unknown" = "unknown";
    if (frameworks.includes("agnostic") || frameworks.includes("javascript")) {
      compatibleBool = true;
    } else if (frameworks.length > 0 && !frameworks.includes("unknown")) {
      compatibleBool = frameworks.some((fw) => detectedTechIds.has(fw));
    }

    const version = options.resourceVersions?.[res.id] ?? "unversioned";
    const requestedAction: PlannedResourceEntry["requestedAction"] =
      mechanism === "reference-only"
        ? "reference"
        : res.requirements?.install_approval_required
          ? "install"
          : "reuse";

    const manuallySecurityReviewed = state.approvalRecords.some((approval) =>
      approval.resourceId === res.id &&
      approval.action === requestedAction &&
      approval.version === version &&
      approval.targetProject === absProject &&
      approval.environment === environment &&
      approval.status === "granted" &&
      approval.evidenceSummary.includes("security-reviewed:manual")
    );
    const governance = evaluateResourceGovernance(res, requestedAction, {
      version,
      targetProject: absProject,
      environment,
      approvals: govApprovals,
      compatibleWithProject: compatibleBool,
      securityRisk: manuallySecurityReviewed ? "NONE" : "UNVERIFIED",
      securityReason: manuallySecurityReviewed
        ? "User recorded an explicit manual security review; no automated scanner was run."
        : "No security assessment evidence is recorded. Review dependencies, install scripts, and known vulnerabilities before proceeding.",
    });

    const approvalCheck = checkScopedApproval(state.approvalRecords, {
      resourceId: res.id,
      action: requestedAction,
      version,
      targetProject: absProject,
      environment,
    });

    const isUnsupportedAuto =
      mechanism === "reference-only" ||
      mechanism === "manual-acquisition" ||
      mechanism === "unsupported" ||
      mechanism === "package-manager-installation";

    const requiresReview = governance.finalVerdict === "REQUIRES_REVIEW";
    const requiresApproval = governance.finalVerdict === "APPROVAL_REQUIRED";
    const denied = governance.finalVerdict === "DENIED";
    const permitted = governance.finalVerdict === "ALLOWED";

    if (requiresReview) {
      unresolvedQuestions.push(
        `Resource "${res.id}" requires review (${governance.reasons.join("; ")}).`
      );
    }
    if (requiresApproval) {
      unresolvedQuestions.push(
        `Resource "${res.id}" requires explicit scoped approval for "${requestedAction}" in (${absProject}, ${environment}).`
      );
    }
    if (mechanism === "reference-only") {
      unresolvedQuestions.push(
        `Resource "${res.id}" is reference-only and cannot be installed as an implementation asset.`
      );
    }

    requestedResources.push({
      resourceId: res.id,
      name: res.name,
      version,
      requestedAction,
      mechanism,
      recommended: compatibleBool === true,
      compatibility: governance.compatibility,
      permitted,
      requiresReview,
      requiresApproval,
      denied,
      readyForApplication:
        permitted &&
        !isUnsupportedAuto &&
        (governance.gates.userApproval === "NOT_REQUIRED" || approvalCheck.valid),
      governance,
      explanation:
        mechanism === "package-manager-installation"
          ? `Automatic package-manager installation is not implemented (preview-only); install manually after review and scoped approval. ${governance.reasons.join(" ")}`.trim()
          : governance.reasons.length > 0
            ? governance.reasons.join(" ")
            : `Mechanism=${mechanism}; Verdict=${governance.finalVerdict}.`,
    });
  }

  for (const c of conflicts) {
    if (c.severity === "blocking") {
      unresolvedQuestions.push(`Blocking conflict on ${c.relativePath}: ${c.reason}`);
    } else if (!options.allowConfirmedMerge) {
      unresolvedQuestions.push(`Confirmation required for ${c.relativePath}: ${c.reason}`);
    }
  }

  const hasBlockingConflict = conflicts.some((c) => c.severity === "blocking");
  const hasUnconfirmedMerge =
    !options.allowConfirmedMerge &&
    conflicts.some((c) => c.severity === "requires-confirmation");

  const backupRequired = plannedFileActions.some(
    (a) => a.actionType === "update-managed-block" || a.actionType === "update-managed-file"
  );

  return {
    planId,
    createdAt: new Date().toISOString(),
    targetProject: absProject,
    environment,
    adapterTarget: options.adapterTarget,
    task,
    selectedSkillIds,
    requestedResources,
    plannedFileActions,
    conflicts,
    backupRequired,
    verificationSteps: [
      "Verify canonical path containment for all emitted files",
      "Verify SHA-256 content hashes match planned emissions",
      "Verify managed-block markers remain valid and user content outside blocks is unchanged",
    ],
    rollbackStrategy:
      "Pre-change verified backups stored in .creatiq/backups/<backupId>/; newly created files removed and modified files restored atomically if hash matches.",
    unresolvedQuestions,
    readyToApplyAdapter: !hasBlockingConflict && !hasUnconfirmedMerge,
    readyToApplyAll:
      !hasBlockingConflict &&
      !hasUnconfirmedMerge &&
      requestedResources.every((resource) => resource.readyForApplication),
  };
}
