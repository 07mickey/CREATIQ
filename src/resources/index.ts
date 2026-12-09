import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import type { ProjectContextProfile } from "../inspector/index.js";

export const ALL_RESOURCE_ACTIONS = [
  "browse",
  "reference",
  "reuse",
  "download",
  "modify",
  "redistribute",
  "install",
  "connect_account",
] as const;

export type ResourceAction = (typeof ALL_RESOURCE_ACTIONS)[number];

export type GateVerdict =
  | "ALLOWED"
  | "REQUIRES_REVIEW"
  | "APPROVAL_REQUIRED"
  | "DENIED"
  | "NOT_REQUIRED";
export type FinalVerdict = "ALLOWED" | "REQUIRES_REVIEW" | "APPROVAL_REQUIRED" | "DENIED";
export type CompatibilityStatus = "COMPATIBLE" | "INCOMPATIBLE" | "UNKNOWN";

export type RestrictingGate =
  | "legalPermission"
  | "accessPermission"
  | "userApproval"
  | "technicalSecurity"
  | "compatibility"
  | "multiple"
  | null;

export interface ResourceDescriptor {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  capability_class: string;
  official_url: string;
  docs_url: string;
  repo_url?: string;
  verification_status: "verified" | "partial" | "unverified";
  last_verified: string | null;
  frameworks: string[];
  access_methods: Record<string, unknown>;
  integration_methods: string[];
  licensing: {
    type: string;
    attribution_required: boolean | string;
    redistribution_allowed: boolean | string;
    verification_note: string;
  };
  pricing_and_account: {
    free_tier: boolean | string;
    paid_features: boolean | string;
    account_required: boolean | string;
  };
  requirements: {
    dependencies: string[];
    install_approval_required: boolean;
  };
  quality_notes: {
    accessibility: string;
    security: string;
    known_limitations: string[];
  };
}

export interface ApprovalRecord {
  id: string;
  resourceId: string;
  action: ResourceAction;
  version: string;
  targetProject: string;
  environment: string;
  decision: "approved" | "rejected" | "revoked";
  decidedAt: string;
  conditions: string[];
}

export interface GovernanceEvaluation {
  resourceId: string;
  action: ResourceAction;
  version: string;
  compatibility: CompatibilityStatus;
  gates: {
    legalPermission: "ALLOWED" | "REQUIRES_REVIEW" | "DENIED";
    accessPermission: "ALLOWED" | "REQUIRES_REVIEW" | "DENIED";
    userApproval: "ALLOWED" | "APPROVAL_REQUIRED" | "DENIED" | "NOT_REQUIRED";
    technicalSecurity: "ALLOWED" | "REQUIRES_REVIEW" | "DENIED";
  };
  finalVerdict: FinalVerdict;
  reasons: string[];
  evidenceOrMissingInfo: string[];
  restrictingGate: RestrictingGate;
  requiredNextStep: string | null;
  conditions: string[];
}

export interface ResourceCompatibilityReport {
  resource: ResourceDescriptor;
  compatible: boolean | "unknown";
  compatibilityReasons: string[];
  actionDecisions: Record<ResourceAction, GovernanceEvaluation>;
  defaultActionEvaluation: GovernanceEvaluation;
}

function walkYaml(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkYaml(full));
    else if (entry.name.endsWith(".yaml")) results.push(full);
  }
  return results;
}

export function loadResourceCatalog(frameworkRoot: string): ResourceDescriptor[] {
  const files = walkYaml(path.join(frameworkRoot, "catalog", "resources"));
  const items: ResourceDescriptor[] = [];
  for (const file of files) {
    try {
      const parsed = parseYaml(fs.readFileSync(file, "utf8")) as ResourceDescriptor;
      if (parsed?.id) items.push(parsed);
    } catch {
      // Malformed YAML handled by validator
    }
  }
  return items.sort((a, b) => a.id.localeCompare(b.id));
}

export function searchResources(
  resources: ResourceDescriptor[],
  query: string,
  category?: string
): ResourceDescriptor[] {
  const q = query.trim().toLowerCase();
  return resources.filter((r) => {
    if (category && r.category !== category) return false;
    if (!q) return true;
    const haystack = [
      r.id,
      r.name,
      r.category,
      r.subcategory,
      r.capability_class,
      ...(r.frameworks ?? []),
      r.licensing?.verification_note ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function evaluateResourceGovernance(
  resource: ResourceDescriptor,
  action: ResourceAction,
  context: {
    version?: string;
    targetProject?: string;
    environment?: string;
    approvals?: ApprovalRecord[];
    compatibleWithProject?: boolean | "unknown";
    securityRisk?: "NONE" | "UNVERIFIED" | "FAILED";
    securityReason?: string;
  } = {}
): GovernanceEvaluation {
  const version = context.version ?? "unversioned";
  const targetProject = context.targetProject ?? "unknown";
  const environment = context.environment ?? "local-dev";
  const reasons: string[] = [];
  const evidenceOrMissingInfo: string[] = [];
  const conditions: string[] = [];

  // 1. Legal / Licence Permission Gate (independent of user approval)
  let legalPermission: "ALLOWED" | "REQUIRES_REVIEW" | "DENIED" = "REQUIRES_REVIEW";
  const licenseType = String(resource.licensing?.type ?? "unknown").toLowerCase();
  const redistAllowed = resource.licensing?.redistribution_allowed;

  if (action === "browse" || action === "reference") {
    legalPermission = "ALLOWED";
    evidenceOrMissingInfo.push(
      `Public study/reference (${action}) does not copy or redistribute protected assets.`
    );
  } else if (
    resource.capability_class === "visual-reference-only" &&
    (action === "reuse" || action === "download" || action === "modify" || action === "install")
  ) {
    legalPermission = "DENIED";
    reasons.push("Resource is visual-reference-only; copying, downloading, or installing assets is not permitted.");
    evidenceOrMissingInfo.push(`capability_class=${resource.capability_class}`);
  } else if (
    action === "install" &&
    (resource.capability_class === "static-asset-generator" ||
      ((resource.integration_methods ?? []).length > 0 &&
        (resource.integration_methods ?? []).every((m) => m.startsWith("manual-"))))
  ) {
    legalPermission = "DENIED";
    reasons.push("Resource is manual-only and does not permit automated CLI/package installation.");
    evidenceOrMissingInfo.push(`capability_class=${resource.capability_class}`);
  } else if (action === "redistribute" && redistAllowed === false) {
    legalPermission = "DENIED";
    reasons.push(`Redistribution is explicitly prohibited (${resource.licensing.type}).`);
    evidenceOrMissingInfo.push("licensing.redistribution_allowed=false");
  } else if (resource.verification_status === "unverified" || licenseType === "unknown") {
    legalPermission = "REQUIRES_REVIEW";
    reasons.push("Resource verification_status or license type is unverified/unknown.");
    evidenceOrMissingInfo.push(
      `Missing verified license evidence (verification_status=${resource.verification_status}, licensing.type=${resource.licensing?.type ?? "unknown"}).`
    );
  } else if (action === "redistribute") {
    if (redistAllowed === true) {
      legalPermission = "ALLOWED";
      evidenceOrMissingInfo.push(`Verified redistribution allowed (${resource.licensing.type}).`);
    } else {
      legalPermission = "REQUIRES_REVIEW";
      reasons.push("Redistribution rights are unknown.");
      evidenceOrMissingInfo.push("licensing.redistribution_allowed=unknown");
    }
  } else {
    legalPermission = "ALLOWED";
    evidenceOrMissingInfo.push(
      `Verified license (${resource.licensing.type}) on ${resource.last_verified ?? "unknown date"}.`
    );
    if (resource.licensing.attribution_required === true) {
      conditions.push("Attribution required per license.");
    }
    if (licenseType.includes("mit")) {
      conditions.push("Preserve MIT copyright/license notice when redistributing source.");
    }
    if (
      action === "download" &&
      (resource.capability_class === "static-asset-generator" || resource.capability_class === "asset-pack")
    ) {
      conditions.push("Manual export/download only; automated website scraping or bulk harvesting is prohibited.");
    }
    if (resource.pricing_and_account?.paid_features === true) {
      conditions.push("Contains paid/Pro tier features; verify free/OSS tier scope or hold a valid commercial license.");
    }
  }

  // 2. Website Access Permission Gate
  let accessPermission: "ALLOWED" | "REQUIRES_REVIEW" | "DENIED" = "ALLOWED";
  if (action === "connect_account") {
    if (resource.pricing_and_account?.account_required === true) {
      accessPermission = "ALLOWED";
      conditions.push("Requires authorized user account.");
    } else if (resource.pricing_and_account?.account_required === "unknown") {
      accessPermission = "REQUIRES_REVIEW";
      reasons.push("Account/access requirements are unknown.");
      evidenceOrMissingInfo.push("pricing_and_account.account_required=unknown");
    }
  } else if (
    resource.access_methods?.public_docs === false &&
    (action === "browse" || action === "reference")
  ) {
    accessPermission = "DENIED";
    reasons.push("Public documentation access is not available.");
    evidenceOrMissingInfo.push("access_methods.public_docs=false");
  } else if (
    resource.access_methods?.public_docs === "unknown" &&
    (action === "browse" || action === "reference")
  ) {
    accessPermission = "REQUIRES_REVIEW";
    reasons.push("Public access terms are unverified.");
    evidenceOrMissingInfo.push("access_methods.public_docs=unknown");
  }

  // Separate Compatibility Dimension
  const compatibility: CompatibilityStatus =
    context.compatibleWithProject === true
      ? "COMPATIBLE"
      : context.compatibleWithProject === false
        ? "INCOMPATIBLE"
        : "UNKNOWN";

  // 3. Technical / Security Approval Gate (strictly security & safety, NOT framework compatibility)
  let technicalSecurity: "ALLOWED" | "REQUIRES_REVIEW" | "DENIED" =
    action === "browse" || action === "reference" ? "ALLOWED" : "REQUIRES_REVIEW";
  if (context.securityRisk === undefined && action !== "browse" && action !== "reference") {
    reasons.push("No technical security assessment evidence was supplied for this action.");
    evidenceOrMissingInfo.push("securityRisk=UNVERIFIED (no assessment supplied)");
  }
  if (context.securityRisk === "NONE") {
    technicalSecurity = "ALLOWED";
  } else if (context.securityRisk === "FAILED") {
    technicalSecurity = "DENIED";
    reasons.push(
      context.securityReason ?? "Technical/security inspection failed (unsafe scripts or vulnerability)."
    );
    evidenceOrMissingInfo.push("securityRisk=FAILED");
  } else if (context.securityRisk === "UNVERIFIED") {
    technicalSecurity = "REQUIRES_REVIEW";
    reasons.push(context.securityReason ?? "Technical/security posture is unverified.");
    evidenceOrMissingInfo.push("securityRisk=UNVERIFIED");
  }

  if (compatibility === "INCOMPATIBLE" && (action === "install" || action === "reuse")) {
    reasons.push("Resource frameworks are incompatible with the inspected project.");
    evidenceOrMissingInfo.push(`frameworks=[${(resource.frameworks ?? []).join(", ")}]`);
  } else if (compatibility === "UNKNOWN" && (action === "install" || action === "reuse")) {
    reasons.push("Framework compatibility could not be confirmed.");
    evidenceOrMissingInfo.push("Project/resource framework compatibility is unknown.");
  }

  // 4. User Approval Gate (Level 3 actions require scoped approval)
  const needsUserApproval =
    action === "install" ||
    action === "connect_account" ||
    (action === "reuse" && resource.requirements?.install_approval_required === true);

  let userApproval: "ALLOWED" | "APPROVAL_REQUIRED" | "DENIED" | "NOT_REQUIRED" = "NOT_REQUIRED";
  if (needsUserApproval) {
    const matching = (context.approvals ?? []).find(
      (a) =>
        a.resourceId === resource.id &&
        a.action === action &&
        a.version === version &&
        a.targetProject === targetProject &&
        a.environment === environment
    );
    if (!matching) {
      userApproval = "APPROVAL_REQUIRED";
      reasons.push(
        `Level 3 action "${action}" requires explicit user approval scoped to (${resource.id}, ${version}, ${environment}).`
      );
      evidenceOrMissingInfo.push(
        `No approval record for (${resource.id}, ${action}, ${version}, ${targetProject}, ${environment}).`
      );
    } else if (matching.decision === "rejected" || matching.decision === "revoked") {
      userApproval = "DENIED";
      reasons.push(`User previously ${matching.decision} "${action}" for ${resource.id}.`);
      evidenceOrMissingInfo.push(`ApprovalRecord ${matching.id}: decision=${matching.decision}`);
    } else {
      userApproval = "ALLOWED";
      conditions.push(...matching.conditions);
      evidenceOrMissingInfo.push(`ApprovalRecord ${matching.id}: decision=approved`);
    }
  }

  // Combine 4 independent gates (user approval never overrides legal/access/security)
  const deniedGates: Array<Exclude<RestrictingGate, "multiple" | null>> = [];
  const reviewGates: Array<Exclude<RestrictingGate, "multiple" | null>> = [];
  const approvalGates: Array<Exclude<RestrictingGate, "multiple" | null>> = [];

  if (legalPermission === "DENIED") deniedGates.push("legalPermission");
  else if (legalPermission === "REQUIRES_REVIEW") reviewGates.push("legalPermission");

  if (accessPermission === "DENIED") deniedGates.push("accessPermission");
  else if (accessPermission === "REQUIRES_REVIEW") reviewGates.push("accessPermission");

  if (technicalSecurity === "DENIED") deniedGates.push("technicalSecurity");
  else if (technicalSecurity === "REQUIRES_REVIEW") reviewGates.push("technicalSecurity");

  if (compatibility === "INCOMPATIBLE" && (action === "install" || action === "reuse")) {
    deniedGates.push("compatibility");
  } else if (compatibility === "UNKNOWN" && (action === "install" || action === "reuse")) {
    reviewGates.push("compatibility");
  }

  if (userApproval === "DENIED") deniedGates.push("userApproval");
  else if (userApproval === "APPROVAL_REQUIRED") approvalGates.push("userApproval");

  let finalVerdict: FinalVerdict = "ALLOWED";
  let restrictingGate: RestrictingGate = null;
  let requiredNextStep: string | null = null;

  if (deniedGates.length > 0) {
    finalVerdict = "DENIED";
    restrictingGate = deniedGates.length === 1 ? deniedGates[0] : "multiple";
    requiredNextStep =
      "Action is prohibited or rejected. Select an alternative resource or action.";
  } else if (reviewGates.length > 0) {
    finalVerdict = "REQUIRES_REVIEW";
    restrictingGate = reviewGates.length === 1 ? reviewGates[0] : "multiple";
    requiredNextStep =
      "Verify license, terms, and compatibility against official documentation before proceeding.";
  } else if (approvalGates.length > 0) {
    finalVerdict = "APPROVAL_REQUIRED";
    restrictingGate = "userApproval";
    requiredNextStep = `Request explicit Level 3 user approval for "${action}" on "${resource.id}".`;
  }

  return {
    resourceId: resource.id,
    action,
    version,
    compatibility,
    gates: {
      legalPermission,
      accessPermission,
      userApproval,
      technicalSecurity,
    },
    finalVerdict,
    reasons,
    evidenceOrMissingInfo,
    restrictingGate,
    requiredNextStep,
    conditions,
  };
}

export function evaluateAllResourceActions(
  resource: ResourceDescriptor,
  context: {
    version?: string;
    targetProject?: string;
    environment?: string;
    approvals?: ApprovalRecord[];
    compatibleWithProject?: boolean | "unknown";
  } = {}
): Record<ResourceAction, GovernanceEvaluation> {
  const map = {} as Record<ResourceAction, GovernanceEvaluation>;
  for (const action of ALL_RESOURCE_ACTIONS) {
    map[action] = evaluateResourceGovernance(resource, action, context);
  }
  return map;
}

export function evaluateResourcesForProject(
  profile: ProjectContextProfile,
  frameworkRoot: string,
  options: { category?: string; approvals?: ApprovalRecord[] } = {}
): ResourceCompatibilityReport[] {
  const resources = loadResourceCatalog(frameworkRoot);
  const detectedTechIds = new Set(
    profile.technologies
      .filter(
        (t) =>
          t.technologyDeclared !== "not_declared" ||
          t.dependencyInstalled === "installed" ||
          t.sourceUsageDetected === "USAGE_DETECTED"
      )
      .map((t) => t.id)
  );

  return resources
    .filter((r) => !options.category || r.category === options.category)
    .map((resource) => {
      const frameworks = resource.frameworks ?? [];
      let compatible: boolean | "unknown" = "unknown";
      const compatibilityReasons: string[] = [];

      if (frameworks.includes("agnostic") || frameworks.includes("javascript")) {
        compatible = true;
        compatibilityReasons.push("Framework-agnostic resource.");
      } else if (frameworks.includes("unknown") || frameworks.length === 0) {
        compatible = "unknown";
        compatibilityReasons.push("Supported frameworks are unknown/unverified.");
      } else {
        const matched = frameworks.filter((fw) => detectedTechIds.has(fw));
        if (matched.length > 0) {
          compatible = true;
          compatibilityReasons.push(`Matches detected project framework(s): ${matched.join(", ")}.`);
        } else {
          compatible = false;
          compatibilityReasons.push(
            `Requires [${frameworks.join(", ")}], which were not detected in this project.`
          );
        }
      }

      const actionDecisions = evaluateAllResourceActions(resource, {
        targetProject: profile.projectRoot,
        approvals: options.approvals,
        compatibleWithProject: compatible,
      });

      const defaultAction: ResourceAction =
        resource.capability_class === "visual-reference-only"
          ? "reference"
          : resource.requirements?.install_approval_required
            ? "install"
            : "reuse";

      return {
        resource,
        compatible,
        compatibilityReasons,
        actionDecisions,
        defaultActionEvaluation: actionDecisions[defaultAction],
      };
    });
}
