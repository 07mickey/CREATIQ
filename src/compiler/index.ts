import fs from "node:fs";
import path from "node:path";
import { inspectProject, type InspectOptions, type ProjectContextProfile } from "../inspector/index.js";
import { inspectManagedBlockContent } from "../installer/file-operations.js";
import {
  recommendSkills,
  type SkillIntelligenceReport,
  type TaskType,
} from "../skills/index.js";
import {
  ALL_RESOURCE_ACTIONS,
  evaluateResourcesForProject,
  type ApprovalRecord,
  type ResourceCompatibilityReport,
} from "../resources/index.js";

export type AdapterTarget = "agents-md" | "antigravity" | "claude-code";
export type ConfigurationStatus = "configured" | "not_configured" | "invalid";

/**
 * AdapterCapabilityStatus separates 5 distinct concerns:
 * - adapterSupported: Does CREATIQ implement this adapter target?
 * - projectConventionsDetected: Does the inspected project contain native convention files/dirs?
 * - runtimeDetected: Can the active coding agent runtime be proven? (Never inferred from project files; "unknown" in CLI.)
 * - configurationStatus: Has CREATIQ's adapter configuration been found and validated? ("configured" | "not_configured" | "invalid")
 * - activationStatus: Can live activation in the host runtime be confirmed? ("unknown" without host telemetry.)
 */
export interface AdapterCapabilityStatus {
  target: AdapterTarget;
  adapterSupported: boolean;
  projectConventionsDetected: boolean;
  runtimeDetected: "unknown";
  configurationStatus: ConfigurationStatus;
  activationStatus: "unknown";
  evidence: string[];
  configurationIssues: string[];
  existingFilesRequiringConfirmation: string[];
  notes: string[];
}

export interface ExecutionPlan {
  schemaVersion: string;
  mode: "preview-only";
  generatedAt: string;
  task: TaskType;
  inspection: ProjectContextProfile;
  adapters: AdapterCapabilityStatus[];
  skills: SkillIntelligenceReport;
  resources: {
    evaluatedResources: ResourceCompatibilityReport[];
    compatibleCandidates: ResourceCompatibilityReport[];
    needsReviewOrApproval: ResourceCompatibilityReport[];
    incompatibleOrDenied: ResourceCompatibilityReport[];
  };
  policyEnforcement: {
    alwaysOnRulesLoaded: string[];
    responsibleCreationRestrictions: string[];
    lawfulAlternatives: string[];
  };
  conflictsAndWarnings: string[];
  unresolvedQuestions: string[];
}

export interface PlanOptions extends InspectOptions {
  task?: TaskType;
  requestedSkills?: string[];
  approvals?: ApprovalRecord[];
}

function inspectManagedBlock(filePath: string): "configured" | "not_configured" | "invalid" {
  if (!fs.existsSync(filePath)) return "not_configured";
  try {
    const text = fs.readFileSync(filePath, "utf8");
    const inspection = inspectManagedBlockContent(text, "creatiq-core");
    if (inspection.status === "valid") return "configured";
    if (inspection.status === "duplicate" || inspection.status === "malformed") return "invalid";

    // Also inspect legacy marker format conservatively
    const startCount = text.split("<!-- CREATIQ:START -->").length - 1;
    const endCount = text.split("<!-- CREATIQ:END -->").length - 1;
    if (startCount === 1 && endCount === 1) {
      return text.indexOf("<!-- CREATIQ:START -->") < text.indexOf("<!-- CREATIQ:END -->")
        ? "configured"
        : "invalid";
    }
    if (startCount > 0 || endCount > 0) return "invalid";
    return "not_configured";
  } catch {
    return "invalid";
  }
}

export function detectAdapters(projectRoot: string): AdapterCapabilityStatus[] {
  const absRoot = path.resolve(projectRoot);

  // 1. AGENTS.md
  const agentsMdPath = path.join(absRoot, "AGENTS.md");
  const agentsMdExists = fs.existsSync(agentsMdPath);
  const agentsConfigStatus = inspectManagedBlock(agentsMdPath);

  // 2. Antigravity (.agents/rules/, .agents/skills/, GEMINI.md)
  const agyRulesDir = path.join(absRoot, ".agents", "rules");
  const agySkillsDir = path.join(absRoot, ".agents", "skills");
  const geminiMdPath = path.join(absRoot, "GEMINI.md");
  const agyEvidence: string[] = [];
  const agyIssues: string[] = [];
  if (fs.existsSync(agyRulesDir)) agyEvidence.push(".agents/rules/");
  if (fs.existsSync(agySkillsDir)) agyEvidence.push(".agents/skills/");
  if (fs.existsSync(geminiMdPath)) agyEvidence.push("GEMINI.md");

  let agyConfigStatus: ConfigurationStatus = "not_configured";
  if (fs.existsSync(agyRulesDir)) {
    const creatiqRules = fs.readdirSync(agyRulesDir).filter((f) => f.startsWith("creatiq-"));
    if (creatiqRules.length > 0) {
      const invalidRule = creatiqRules.find((f) => {
        const content = fs.readFileSync(path.join(agyRulesDir, f), "utf8").trim();
        return content.length === 0 || !content.startsWith("---");
      });
      if (invalidRule) {
        agyConfigStatus = "invalid";
        agyIssues.push(`Invalid CREATIQ rule file: .agents/rules/${invalidRule}`);
      } else {
        agyConfigStatus = "configured";
      }
    }
  }
  if (agyConfigStatus === "not_configured" && fs.existsSync(agySkillsDir)) {
    const creatiqSkills = fs.readdirSync(agySkillsDir).filter((f) => f.startsWith("creatiq-"));
    if (creatiqSkills.length > 0) {
      const invalidSkill = creatiqSkills.find(
        (d) => !fs.existsSync(path.join(agySkillsDir, d, "SKILL.md"))
      );
      if (invalidSkill) {
        agyConfigStatus = "invalid";
        agyIssues.push(`Missing SKILL.md in .agents/skills/${invalidSkill}`);
      } else {
        agyConfigStatus = "configured";
      }
    }
  }

  // 3. Claude Code (.claude/rules/, .claude/skills/, CLAUDE.md)
  const claudeRulesDir = path.join(absRoot, ".claude", "rules");
  const claudeSkillsDir = path.join(absRoot, ".claude", "skills");
  const claudeMdPath = path.join(absRoot, "CLAUDE.md");
  const claudeEvidence: string[] = [];
  const claudeIssues: string[] = [];
  if (fs.existsSync(claudeRulesDir)) claudeEvidence.push(".claude/rules/");
  if (fs.existsSync(claudeSkillsDir)) claudeEvidence.push(".claude/skills/");
  if (fs.existsSync(claudeMdPath)) claudeEvidence.push("CLAUDE.md");

  let claudeConfigStatus = inspectManagedBlock(claudeMdPath);
  if (claudeConfigStatus === "invalid") {
    claudeIssues.push("CLAUDE.md has an unclosed CREATIQ managed block marker.");
  } else if (claudeConfigStatus === "not_configured" && fs.existsSync(claudeRulesDir)) {
    if (fs.readdirSync(claudeRulesDir).some((f) => f.startsWith("creatiq-"))) {
      claudeConfigStatus = "configured";
    }
  } else if (claudeConfigStatus === "not_configured" && fs.existsSync(claudeSkillsDir)) {
    const creatiqSkills = fs.readdirSync(claudeSkillsDir).filter((f) => f.startsWith("creatiq-"));
    if (creatiqSkills.length > 0) {
      const invalidSkill = creatiqSkills.find(
        (d) => !fs.existsSync(path.join(claudeSkillsDir, d, "SKILL.md"))
      );
      if (invalidSkill) {
        claudeConfigStatus = "invalid";
        claudeIssues.push(`Missing SKILL.md in .claude/skills/${invalidSkill}`);
      } else {
        claudeConfigStatus = "configured";
      }
    }
  }

  return [
    {
      target: "agents-md",
      adapterSupported: true,
      projectConventionsDetected: agentsMdExists,
      runtimeDetected: "unknown",
      configurationStatus: agentsConfigStatus,
      activationStatus: "unknown",
      evidence: agentsMdExists ? ["AGENTS.md"] : [],
      configurationIssues:
        agentsConfigStatus === "invalid"
          ? ["AGENTS.md has an unclosed CREATIQ managed block marker."]
          : [],
      existingFilesRequiringConfirmation: agentsMdExists ? ["AGENTS.md"] : [],
      notes: [
        "Universal AGENTS.md format. Existing AGENTS.md requires interactive confirmation before merging.",
      ],
    },
    {
      target: "antigravity",
      adapterSupported: true,
      projectConventionsDetected: agyEvidence.length > 0,
      runtimeDetected: "unknown",
      configurationStatus: agyConfigStatus,
      activationStatus: "unknown",
      evidence: agyEvidence,
      configurationIssues: agyIssues,
      existingFilesRequiringConfirmation: fs.existsSync(geminiMdPath) ? ["GEMINI.md"] : [],
      notes: [
        "Uses .agents/rules/ and .agents/skills/. Runtime identity is never inferred from project files.",
      ],
    },
    {
      target: "claude-code",
      adapterSupported: true,
      projectConventionsDetected: claudeEvidence.length > 0,
      runtimeDetected: "unknown",
      configurationStatus: claudeConfigStatus,
      activationStatus: "unknown",
      evidence: claudeEvidence,
      configurationIssues: claudeIssues,
      existingFilesRequiringConfirmation: fs.existsSync(claudeMdPath) ? ["CLAUDE.md"] : [],
      notes: [
        "Uses .claude/skills/<skill-name>/SKILL.md. Existing CLAUDE.md requires explicit interactive confirmation before merging.",
      ],
    },
  ];
}

export function generateExecutionPlan(
  projectRoot: string,
  options: PlanOptions
): ExecutionPlan {
  const task = options.task ?? "general";
  const inspection = inspectProject(projectRoot, options);
  const adapters = detectAdapters(projectRoot);
  const skills = recommendSkills(
    inspection,
    options.frameworkRoot,
    task,
    options.requestedSkills ?? []
  );
  const evaluatedResources = evaluateResourcesForProject(inspection, options.frameworkRoot, {
    approvals: options.approvals,
  });

  const compatibleCandidates: ResourceCompatibilityReport[] = [];
  const needsReviewOrApproval: ResourceCompatibilityReport[] = [];
  const incompatibleOrDenied: ResourceCompatibilityReport[] = [];

  for (const r of evaluatedResources) {
    const verdict = r.defaultActionEvaluation.finalVerdict;
    if (r.compatible === false || verdict === "DENIED") {
      incompatibleOrDenied.push(r);
    } else if (verdict === "REQUIRES_REVIEW" || verdict === "APPROVAL_REQUIRED") {
      needsReviewOrApproval.push(r);
    } else {
      compatibleCandidates.push(r);
    }
  }

  const conflictsAndWarnings: string[] = [...skills.warnings];
  const unresolvedQuestions: string[] = [];

  const incompleteTechs = inspection.technologies.filter(
    (t) => t.sourceUsageDetected === "USAGE_UNKNOWN_OR_INCOMPLETE"
  );
  if (incompleteTechs.length > 0) {
    conflictsAndWarnings.push(
      `Source usage is incomplete/unknown for: ${incompleteTechs.map((t) => t.id).join(", ")}.`
    );
  }

  if (inspection.hasYarnPnp) {
    conflictsAndWarnings.push(
      "Yarn PnP detected: local package installation cannot be verified without running Yarn."
    );
  }

  for (const adapter of adapters) {
    if (adapter.configurationStatus === "invalid") {
      conflictsAndWarnings.push(
        `Adapter ${adapter.target} configuration is invalid: ${adapter.configurationIssues.join("; ")}`
      );
    }
    for (const file of adapter.existingFilesRequiringConfirmation) {
      unresolvedQuestions.push(
        `Existing ${file} detected (${adapter.target}): confirm whether CREATIQ may merge a managed block during Phase 2C installation.`
      );
    }
  }

  const unverifiedCount = needsReviewOrApproval.filter(
    (r) => r.resource.verification_status === "unverified"
  ).length;
  if (unverifiedCount > 0) {
    unresolvedQuestions.push(
      `${unverifiedCount} catalog resource(s) are unverified and marked REQUIRES_REVIEW; do not integrate without license/terms verification.`
    );
  }

  const approvalNeeded = needsReviewOrApproval.filter(
    (r) => r.defaultActionEvaluation.finalVerdict === "APPROVAL_REQUIRED"
  );
  if (approvalNeeded.length > 0) {
    unresolvedQuestions.push(
      `Level 3 user approval required before installing: ${approvalNeeded
        .map((r) => r.resource.id)
        .join(", ")}.`
    );
  }

  const alwaysOnRulesLoaded = skills.recommendations
    .filter((s) => s.kind === "rule" && s.available)
    .map((s) => s.skillId);

  const responsibleCreationRestrictions = [
    "Publicly accessible resources are never assumed free to copy, download, or redistribute.",
    "Unknown or unverified licenses remain REQUIRES_REVIEW; user approval never overrides legal or security gates.",
    "Recommended resources and skills are preview-only and never auto-installed without explicit Level 3 consent.",
  ];

  const lawfulAlternatives: string[] = [];
  if (needsReviewOrApproval.length > 0 || incompatibleOrDenied.length > 0) {
    lawfulAlternatives.push(
      "Prefer original semantic HTML/CSS implementations or verified compatible resources (e.g., Haikei / unDraw for manual SVG assets under their verified terms)."
    );
  }

  return {
    schemaVersion: "0.1.0",
    mode: "preview-only",
    generatedAt: new Date().toISOString(),
    task,
    inspection,
    adapters,
    skills,
    resources: {
      evaluatedResources,
      compatibleCandidates,
      needsReviewOrApproval,
      incompatibleOrDenied,
    },
    policyEnforcement: {
      alwaysOnRulesLoaded,
      responsibleCreationRestrictions,
      lawfulAlternatives,
    },
    conflictsAndWarnings,
    unresolvedQuestions,
  };
}

export function formatExecutionPlan(plan: ExecutionPlan): string {
  const lines: string[] = [];
  lines.push(`CREATIQ Execution Plan (${plan.mode})`);
  lines.push(`Target Project: ${plan.inspection.projectRoot}`);
  lines.push(`Task Mode:      ${plan.task}`);
  lines.push(`Layout:         ${plan.inspection.packageManagerLayout}`);
  lines.push("");

  lines.push("1. Adapter Capability Status:");
  for (const a of plan.adapters) {
    lines.push(
      `  - ${a.target}: supported=${a.adapterSupported}, conventionsDetected=${a.projectConventionsDetected}, config=${a.configurationStatus}, runtime=${a.runtimeDetected}, activated=${a.activationStatus}${
        a.evidence.length > 0 ? ` [${a.evidence.join(", ")}]` : ""
      }`
    );
  }

  lines.push("");
  lines.push(`2. Recommended Skills (${plan.skills.recommendations.length}):`);
  for (const s of plan.skills.recommendations) {
    lines.push(
      `  - ${s.skillId} (${s.kind}) | available=${s.available}, installed=${s.installed}, activated=${s.activated}`
    );
    for (const reason of s.reasons) {
      lines.push(`      reason: ${reason}`);
    }
    if (s.resolvedDependencies.length > 0) {
      lines.push(`      deps:   ${s.resolvedDependencies.join(", ")}`);
    }
  }

  lines.push("");
  lines.push(
    `3. Action-Specific Resource Governance (${plan.resources.evaluatedResources.length} catalog resources):`
  );
  for (const r of plan.resources.evaluatedResources.slice(0, 8)) {
    const summary = ALL_RESOURCE_ACTIONS.map(
      (act) => `${act}=${r.actionDecisions[act].finalVerdict}`
    ).join(", ");
    lines.push(
      `  - ${r.resource.name} (${r.resource.id}) | compatible=${r.compatible} | status=${r.resource.verification_status}`
    );
    lines.push(`      actions: ${summary}`);
  }
  if (plan.resources.evaluatedResources.length > 8) {
    lines.push(
      `  ... and ${plan.resources.evaluatedResources.length - 8} more (use --json for full 8-action matrix).`
    );
  }

  if (plan.conflictsAndWarnings.length > 0) {
    lines.push("");
    lines.push("4. Conflicts & Warnings:");
    for (const w of plan.conflictsAndWarnings) {
      lines.push(`  - ${w}`);
    }
  }

  if (plan.unresolvedQuestions.length > 0) {
    lines.push("");
    lines.push("5. Unresolved Questions (Before Any Installation/Edits):");
    for (const q of plan.unresolvedQuestions) {
      lines.push(`  - ${q}`);
    }
  }

  lines.push("");
  lines.push("6. Policy & Lawful Alternatives:");
  lines.push(`  - Active rules: ${plan.policyEnforcement.alwaysOnRulesLoaded.join(", ")}`);
  for (const r of plan.policyEnforcement.responsibleCreationRestrictions) {
    lines.push(`  - ${r}`);
  }
  for (const alt of plan.policyEnforcement.lawfulAlternatives) {
    lines.push(`  - Alternative: ${alt}`);
  }

  return lines.join("\n");
}
