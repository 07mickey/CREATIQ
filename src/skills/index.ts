import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";
import type { ProjectContextProfile } from "../inspector/index.js";

export type TaskType = "create" | "audit" | "redesign" | "general";

export interface CanonicalModule {
  id: string;
  kind: "rule" | "skill" | "workflow";
  version: string;
  title: string;
  description: string;
  triggers: string[];
  alwaysOn: boolean;
  phases: string[];
  requires: string[];
  references: string[];
  filePath: string;
}

export interface SkillRecommendation {
  skillId: string;
  title: string;
  kind: "rule" | "skill" | "workflow";
  available: boolean;
  recommended: boolean;
  installed: boolean | "unknown";
  activated: "unknown";
  reasons: string[];
  resolvedDependencies: string[];
  missingDependencies: string[];
  resolvedReferences: string[];
  missingReferences: string[];
}

export interface SkillIntelligenceReport {
  catalogCount: number;
  installedStatePresent: boolean;
  recommendations: SkillRecommendation[];
  allCatalogSkills: Array<{
    id: string;
    title: string;
    kind: "rule" | "skill" | "workflow";
    installed: boolean | "unknown";
    activated: "unknown";
  }>;
  warnings: string[];
}

function walkMd(dir: string, filterFn: (p: string) => boolean): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkMd(full, filterFn));
    else if (filterFn(full)) results.push(full);
  }
  return results;
}

export function loadCanonicalCatalog(frameworkRoot: string): Map<string, CanonicalModule> {
  const catalog = new Map<string, CanonicalModule>();
  const files = [
    ...walkMd(path.join(frameworkRoot, "core", "rules"), (f) => f.endsWith(".md")),
    ...walkMd(path.join(frameworkRoot, "core", "skills"), (f) => path.basename(f) === "SKILL.md"),
    ...walkMd(path.join(frameworkRoot, "workflows"), (f) => f.endsWith(".md")),
  ];

  for (const file of files) {
    const fm = extractFrontmatter(fs.readFileSync(file, "utf8"));
    if (!fm) continue;
    try {
      const parsed = parseYaml(fm.rawYaml) as Record<string, unknown>;
      if (typeof parsed?.id !== "string") continue;
      const triggers = Array.isArray(parsed.triggers) ? parsed.triggers.map(String) : [];
      const adapters = parsed.adapters as { antigravity?: { activation?: string } } | undefined;
      const alwaysOn =
        parsed.kind === "rule" &&
        (triggers.includes("always") || adapters?.antigravity?.activation === "always_on");

      catalog.set(parsed.id, {
        id: parsed.id,
        kind: (parsed.kind as "rule" | "skill" | "workflow") ?? "skill",
        version: String(parsed.version ?? "0.1.0"),
        title: String(parsed.title ?? parsed.id),
        description: String(parsed.description ?? ""),
        triggers,
        alwaysOn,
        phases: Array.isArray(parsed.phases) ? parsed.phases.map(String) : [],
        requires: Array.isArray(parsed.requires) ? parsed.requires.map(String) : [],
        references: Array.isArray(parsed.references) ? parsed.references.map(String) : [],
        filePath: path.relative(frameworkRoot, file),
      });
    } catch {
      // Malformed YAML is reported by validator
    }
  }
  return catalog;
}

function readInstalledSkills(projectRoot: string): { present: boolean; ids: Set<string> } {
  const statePath = path.join(projectRoot, ".creatiq", "installation-state.json");
  if (!fs.existsSync(statePath)) {
    return { present: false, ids: new Set() };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(statePath, "utf8")) as {
      installedSkills?: Array<{ id?: string }>;
    };
    const ids = new Set<string>();
    for (const s of raw.installedSkills ?? []) {
      if (typeof s.id === "string") ids.add(s.id);
    }
    return { present: true, ids };
  } catch {
    return { present: false, ids: new Set() };
  }
}

export function resolveSkillDependencies(
  skillId: string,
  catalog: Map<string, CanonicalModule>,
  frameworkRoot: string
): {
  resolvedDependencies: string[];
  missingDependencies: string[];
  resolvedReferences: string[];
  missingReferences: string[];
} {
  const visited = new Set<string>();
  const resolvedDependencies: string[] = [];
  const missingDependencies: string[] = [];
  const resolvedReferences: string[] = [];
  const missingReferences: string[] = [];

  function visit(id: string, isRoot: boolean): void {
    if (visited.has(id)) return;
    visited.add(id);
    const mod = catalog.get(id);
    if (!mod) {
      if (!isRoot) missingDependencies.push(id);
      return;
    }
    if (!isRoot) resolvedDependencies.push(id);

    for (const ref of mod.references) {
      if (fs.existsSync(path.resolve(frameworkRoot, ref))) {
        if (!resolvedReferences.includes(ref)) resolvedReferences.push(ref);
      } else if (!missingReferences.includes(ref)) {
        missingReferences.push(ref);
      }
    }

    for (const reqId of mod.requires) {
      visit(reqId, false);
    }
  }

  visit(skillId, true);
  return { resolvedDependencies, missingDependencies, resolvedReferences, missingReferences };
}

export function recommendSkills(
  profile: ProjectContextProfile,
  frameworkRoot: string,
  task: TaskType = "general",
  requestedSkillIds: string[] = []
): SkillIntelligenceReport {
  const catalog = loadCanonicalCatalog(frameworkRoot);
  const installedInfo = readInstalledSkills(profile.projectRoot);
  const warnings: string[] = [];

  const reasonMap = new Map<string, string[]>();
  const addReason = (id: string, reason: string) => {
    const list = reasonMap.get(id) ?? [];
    if (!list.includes(reason)) list.push(reason);
    reasonMap.set(id, list);
  };

  // 1. Always load all always_on canonical rules (including rule/responsible-creation)
  for (const mod of catalog.values()) {
    if (mod.alwaysOn) {
      addReason(mod.id, `Always-on canonical rule (${mod.title}).`);
    }
  }

  // 2. Task-based recommendations
  if (task === "create") {
    addReason("design/art-direction", "Requested 'create' workflow requires a Creative Brief first.");
    addReason("design/layout-and-hierarchy", "Requested 'create' workflow needs layout structure.");
    addReason("design/typography-and-color", "Requested 'create' workflow needs type and color roles.");
    addReason("component/component-evaluation", "Audit existing primitives before adding new ones.");
    addReason("quality/accessibility-audit", "Verify WCAG AA compliance for new interfaces.");
  } else if (task === "audit") {
    addReason("quality/design-critique", "Requested 'audit' workflow evaluates visual hierarchy and anti-slop.");
    addReason("quality/accessibility-audit", "Requested 'audit' workflow checks WCAG AA compliance.");
    addReason("engineering/frontend-architecture", "Requested 'audit' workflow reviews component/perf boundaries.");
  } else if (task === "redesign") {
    addReason("engineering/contract-preservation", "Requested 'redesign' workflow must protect routes, auth, and APIs.");
    addReason("design/art-direction", "Redesign requires clear visual direction before refactoring UI.");
    addReason("quality/design-critique", "Audit existing UI before and after redesign.");
    addReason("quality/accessibility-audit", "Ensure redesigned UI meets WCAG AA.");
  }

  // 3. Context-driven recommendations from inspected technologies
  for (const tech of profile.technologies) {
    const isRelevant =
      tech.technologyDeclared === "declared_in_manifest" ||
      tech.technologyDeclared === "declared_in_lockfile" ||
      tech.dependencyInstalled === "installed" ||
      tech.sourceUsageDetected === "USAGE_DETECTED";

    if (!isRelevant) continue;

    for (const rec of tech.recommendedSkills) {
      addReason(
        rec.skillId,
        `Matched inspected technology "${tech.name}" (declared=${tech.technologyDeclared}, installed=${tech.dependencyInstalled}, usage=${tech.sourceUsageDetected}).`
      );
    }
  }

  // 4. Styling hints
  if (profile.stylingHints.length > 0) {
    addReason(
      "engineering/design-tokens-and-css",
      `Detected styling configuration (${profile.stylingHints.join(", ")}).`
    );
  }

  // 5. Explicitly requested skills (may include missing skills for testing/diagnostics)
  for (const reqId of requestedSkillIds) {
    addReason(reqId, "Explicitly requested for evaluation.");
  }

  const recommendations: SkillRecommendation[] = [];
  for (const [skillId, reasons] of reasonMap.entries()) {
    const mod = catalog.get(skillId);
    if (!mod) {
      warnings.push(`Recommended skill "${skillId}" was not found in canonical catalog.`);
      recommendations.push({
        skillId,
        title: skillId,
        kind: "skill",
        available: false,
        recommended: true,
        installed: "unknown",
        activated: "unknown",
        reasons,
        resolvedDependencies: [],
        missingDependencies: [],
        resolvedReferences: [],
        missingReferences: [],
      });
      continue;
    }

    const deps = resolveSkillDependencies(skillId, catalog, frameworkRoot);
    if (deps.missingDependencies.length > 0) {
      warnings.push(
        `Skill "${skillId}" has missing dependencies: ${deps.missingDependencies.join(", ")}.`
      );
    }

    recommendations.push({
      skillId,
      title: mod.title,
      kind: mod.kind,
      available: true,
      recommended: true,
      installed: installedInfo.present ? installedInfo.ids.has(skillId) : false,
      activated: "unknown",
      reasons,
      ...deps,
    });
  }

  const allCatalogSkills = Array.from(catalog.values())
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((m) => ({
      id: m.id,
      title: m.title,
      kind: m.kind,
      installed: installedInfo.present ? installedInfo.ids.has(m.id) : false,
      activated: "unknown" as const,
    }));

  return {
    catalogCount: catalog.size,
    installedStatePresent: installedInfo.present,
    recommendations: recommendations.sort((a, b) => a.skillId.localeCompare(b.skillId)),
    allCatalogSkills,
    warnings,
  };
}
