import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import { parse as parseYaml } from "yaml";
import { extractFrontmatter } from "../validator/index.js";

export type RuntimeState = "available" | "unavailable" | "unknown";
export type DeclaredState =
  | "declared_in_manifest"
  | "declared_in_lockfile"
  | "not_declared"
  | "unknown";
export type InstalledState = "installed" | "not_installed" | "unknown";
export type SourceUsageState =
  | "USAGE_DETECTED"
  | "TEST_USAGE_DETECTED"
  | "NO_USAGE_DETECTED_IN_SCANNED_FILES"
  | "USAGE_UNKNOWN_OR_INCOMPLETE";
export type SkillAvailableState = "catalog_available" | "not_in_catalog";
export type SkillInstalledState = "installed" | "not_installed" | "unknown";
export type SkillActivatedState = "unknown";

export type PackageManagerLayout =
  | "npm"
  | "pnpm"
  | "yarn-node-modules"
  | "yarn-pnp"
  | "bun"
  | "unknown";

export interface SkillStatusEntry {
  skillId: string;
  skillAvailable: SkillAvailableState;
  skillInstalled: SkillInstalledState;
  skillActivated: SkillActivatedState;
}

export interface TechnologyDetectionEntry {
  id: string;
  name: string;
  category: string;
  runtimeAvailable: RuntimeState;
  runtimeVersion: string | null;
  technologyDeclared: DeclaredState;
  declaredVersion: string | null;
  dependencyInstalled: InstalledState;
  installedVersion: string | null;
  sourceUsageDetected: SourceUsageState;
  matchedFiles: string[];
  testMatchedFiles: string[];
  scannedDirectories: string[];
  scanNotes: string[];
  recommendedSkills: SkillStatusEntry[];
}

export interface ProjectContextProfile {
  schemaVersion: string;
  projectRoot: string;
  inspectedAt: string;
  packageManagerLayout: PackageManagerLayout;
  hasPackageJson: boolean;
  hasNodeModules: boolean;
  hasYarnPnp: boolean;
  lockfiles: string[];
  stylingHints: string[];
  technologies: TechnologyDetectionEntry[];
}

export interface InspectOptions {
  frameworkRoot: string;
  maxSourceFiles?: number;
  skipSourceScan?: boolean;
  scanDirs?: string[];
  checkRuntime?: boolean;
}

interface TechCatalogEntry {
  id: string;
  name: string;
  category: string;
  detection: {
    runtime_commands?: string[];
    npm_packages?: string[];
    manifest_files?: string[];
    config_files?: string[];
    dependency_layouts?: string[];
    source_extensions?: string[];
    source_import_patterns?: string[];
    css_directives?: string[];
  };
  recommended_skills: string[];
}

const JS_TS_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]);
const CSS_EXTENSIONS = new Set([".css"]);
const UNSUPPORTED_SFC_EXTENSIONS = new Set([".vue", ".svelte"]);
const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", ".nuxt", "coverage"]);

/**
 * Extracts CSS at-rule directives (@import "tailwindcss", @tailwind base, @theme)
 * while ignoring CSS comments and property-value string literals (e.g. content: "...").
 */
export function extractCssDirectives(cssText: string): string[] {
  const withoutComments = cssText.replace(/\/\*[\s\S]*?\*\//g, " ");
  const found = new Set<string>();
  for (const rawLine of withoutComments.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("@")) continue;
    const importMatch = line.match(/^@import\s+["']([^"']+)["']/);
    if (importMatch) {
      found.add(`@import "${importMatch[1]}"`);
      found.add(`@import '${importMatch[1]}'`);
    }
    const tailwindMatch = line.match(/^@tailwind\s+(base|components|utilities)\b/);
    if (tailwindMatch) {
      found.add(`@tailwind ${tailwindMatch[1]}`);
    }
    if (/^@theme\b/.test(line)) {
      found.add("@theme");
    }
  }
  return Array.from(found);
}

function isJsExtension(ext: string): boolean {
  return ext === ".js" || ext === ".jsx" || ext === ".mjs" || ext === ".cjs";
}

function isTestFilePath(relPath: string): boolean {
  const normalized = relPath.split(path.sep).join("/");
  return (
    /(^|\/)(tests?|__tests__|spec)\//i.test(normalized) ||
    /\.(test|spec)\.[cm]?[jt]sx?$/i.test(normalized)
  );
}

/**
 * Extracts actual import/export/require module specifiers using the TypeScript
 * compiler AST so comments and string literals are never falsely matched.
 */
export function extractModuleSpecifiersFromSource(filePath: string, content: string): string[] {
  const specifiers: string[] = [];
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, false);

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteralLike(node.moduleReference.expression)
    ) {
      specifiers.push(node.moduleReference.expression.text);
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const firstArg = node.arguments[0];
      if (ts.isStringLiteralLike(firstArg)) {
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          specifiers.push(firstArg.text);
        } else if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
          specifiers.push(firstArg.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return specifiers;
}

function matchesPackageSpecifier(specifier: string, pkgName: string): boolean {
  return specifier === pkgName || specifier.startsWith(`${pkgName}/`);
}

function loadCatalogTechnologies(frameworkRoot: string): TechCatalogEntry[] {
  const dir = path.join(frameworkRoot, "catalog", "technologies");
  if (!fs.existsSync(dir)) return [];
  const entries: TechCatalogEntry[] = [];
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".yaml")) continue;
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    const parsed = parseYaml(raw) as TechCatalogEntry;
    if (parsed && parsed.id) entries.push(parsed);
  }
  return entries.sort((a, b) => a.id.localeCompare(b.id));
}

function loadCanonicalSkillIds(frameworkRoot: string): Set<string> {
  const ids = new Set<string>();
  const scanMdFiles: string[] = [];

  const skillsDir = path.join(frameworkRoot, "core", "skills");
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillMd = path.join(skillsDir, entry.name, "SKILL.md");
      if (fs.existsSync(skillMd)) scanMdFiles.push(skillMd);
    }
  }

  const rulesDir = path.join(frameworkRoot, "core", "rules");
  if (fs.existsSync(rulesDir)) {
    for (const entry of fs.readdirSync(rulesDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".md")) {
        scanMdFiles.push(path.join(rulesDir, entry.name));
      }
    }
  }

  for (const mdPath of scanMdFiles) {
    const fm = extractFrontmatter(fs.readFileSync(mdPath, "utf8"));
    if (!fm) continue;
    try {
      const parsed = parseYaml(fm.rawYaml) as { id?: string };
      if (parsed?.id) ids.add(parsed.id);
    } catch {
      // Ignore malformed modules here; validator handles reporting
    }
  }
  return ids;
}

function loadInstalledSkillIds(projectRoot: string): Set<string> | null {
  const statePath = path.join(projectRoot, ".creatiq", "installation-state.json");
  if (!fs.existsSync(statePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(statePath, "utf8")) as {
      installedSkills?: Array<{ id?: string }>;
    };
    const set = new Set<string>();
    for (const s of raw.installedSkills ?? []) {
      if (typeof s.id === "string") set.add(s.id);
    }
    return set;
  } catch {
    return null;
  }
}

function detectPackageManagerLayout(projectRoot: string): {
  layout: PackageManagerLayout;
  lockfiles: string[];
  hasNodeModules: boolean;
  hasYarnPnp: boolean;
} {
  const lockfileCandidates = [
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lockb",
    "bun.lock",
  ];
  const lockfiles = lockfileCandidates.filter((f) => fs.existsSync(path.join(projectRoot, f)));
  const hasNodeModules = fs.existsSync(path.join(projectRoot, "node_modules"));
  const hasPnpFile =
    fs.existsSync(path.join(projectRoot, ".pnp.cjs")) ||
    fs.existsSync(path.join(projectRoot, ".pnp.loader.mjs"));

  let yarnPnpConfigured = false;
  const yarnrcPath = path.join(projectRoot, ".yarnrc.yml");
  if (fs.existsSync(yarnrcPath)) {
    const yarnrc = fs.readFileSync(yarnrcPath, "utf8");
    if (/nodeLinker:\s*pnp\b/.test(yarnrc)) {
      yarnPnpConfigured = true;
    }
  }

  const hasYarnPnp = hasPnpFile || yarnPnpConfigured;

  let layout: PackageManagerLayout = "unknown";
  if (hasYarnPnp) {
    layout = "yarn-pnp";
  } else if (
    lockfiles.includes("pnpm-lock.yaml") ||
    fs.existsSync(path.join(projectRoot, "node_modules", ".pnpm"))
  ) {
    layout = "pnpm";
  } else if (lockfiles.includes("yarn.lock")) {
    layout = "yarn-node-modules";
  } else if (lockfiles.includes("bun.lockb") || lockfiles.includes("bun.lock")) {
    layout = "bun";
  } else if (lockfiles.includes("package-lock.json") || hasNodeModules) {
    layout = "npm";
  }

  return { layout, lockfiles, hasNodeModules, hasYarnPnp };
}

function checkPackageInLockfile(projectRoot: string, lockfiles: string[], pkgName: string): boolean {
  const escaped = pkgName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pkgPattern = new RegExp(`(^|[\\s"'])${escaped}@`, "m");
  for (const lf of lockfiles) {
    const lfPath = path.join(projectRoot, lf);
    try {
      const text = fs.readFileSync(lfPath, "utf8");
      if (
        text.includes(`"node_modules/${pkgName}"`) ||
        text.includes(`"${pkgName}"`) ||
        pkgPattern.test(text)
      ) {
        return true;
      }
    } catch {
      // Ignore unreadable lockfile
    }
  }
  return false;
}

function checkInstalledPackage(
  projectRoot: string,
  layout: PackageManagerLayout,
  hasNodeModules: boolean,
  pkgName: string
): { state: InstalledState; version: string | null } {
  if (layout === "yarn-pnp") {
    return { state: "unknown", version: null };
  }

  const pkgJsonPath = path.join(projectRoot, "node_modules", ...pkgName.split("/"), "package.json");
  if (fs.existsSync(pkgJsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as { version?: string };
      return { state: "installed", version: parsed.version ?? null };
    } catch {
      return { state: "installed", version: null };
    }
  }

  if (layout === "pnpm") {
    const pnpmStoreDir = path.join(projectRoot, "node_modules", ".pnpm");
    if (fs.existsSync(pnpmStoreDir)) {
      const escaped = pkgName.replace("/", "+");
      const entries = fs.readdirSync(pnpmStoreDir);
      const match = entries.find((e) => e.startsWith(`${escaped}@`));
      if (match) {
        const version = match.slice(escaped.length + 1).split("_")[0] ?? null;
        return { state: "installed", version };
      }
      return { state: "not_installed", version: null };
    }
  }

  if (hasNodeModules) {
    return { state: "not_installed", version: null };
  }

  if (fs.existsSync(path.join(projectRoot, "package.json"))) {
    return { state: "not_installed", version: null };
  }

  return { state: "unknown", version: null };
}

function collectSourceFiles(
  projectRoot: string,
  scanDirs: string[],
  maxFiles: number
): {
  files: string[];
  cssFiles: string[];
  scannedDirs: string[];
  incomplete: boolean;
  notes: string[];
} {
  const files: string[] = [];
  const cssFiles: string[] = [];
  const scannedDirs: string[] = [];
  const notes: string[] = [];
  let incomplete = false;
  let unsupportedSfcCount = 0;

  const targetDirs = scanDirs.filter((d) => fs.existsSync(path.join(projectRoot, d)));
  if (targetDirs.length === 0) {
    return {
      files: [],
      cssFiles: [],
      scannedDirs: [],
      incomplete: true,
      notes: ["No matching source directories found to scan."],
    };
  }

  const stack: string[] = [];
  for (const d of targetDirs) {
    scannedDirs.push(d);
    stack.push(path.join(projectRoot, d));
  }

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      incomplete = true;
      notes.push(`Unable to read directory: ${path.relative(projectRoot, current)}`);
      continue;
    }

    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        stack.push(path.join(current, entry.name));
      } else {
        const ext = path.extname(entry.name);
        if (UNSUPPORTED_SFC_EXTENSIONS.has(ext)) {
          unsupportedSfcCount++;
          continue;
        }
        if (CSS_EXTENSIONS.has(ext)) {
          if (cssFiles.length < maxFiles) {
            cssFiles.push(path.join(current, entry.name));
          }
          continue;
        }
        if (JS_TS_EXTENSIONS.has(ext)) {
          if (files.length >= maxFiles) {
            incomplete = true;
            notes.push(`Source scan stopped at maxSourceFiles=${maxFiles}.`);
            if (unsupportedSfcCount > 0) {
              notes.push(
                `Skipped ${unsupportedSfcCount} unsupported SFC file(s) (.vue/.svelte).`
              );
            }
            return { files, cssFiles, scannedDirs, incomplete, notes };
          }
          files.push(path.join(current, entry.name));
        }
      }
    }
  }

  if (unsupportedSfcCount > 0) {
    incomplete = true;
    notes.push(
      `Found ${unsupportedSfcCount} .vue/.svelte file(s); AST import parsing supports JS/TS only.`
    );
  }

  return { files, cssFiles, scannedDirs, incomplete, notes };
}

function checkNodeRuntime(): { state: RuntimeState; version: string | null } {
  try {
    const out = execFileSync("node", ["-v"], { encoding: "utf8", timeout: 2000 }).trim();
    return { state: "available", version: out };
  } catch {
    return { state: "unavailable", version: null };
  }
}

export function inspectProject(
  projectRoot: string,
  options: InspectOptions
): ProjectContextProfile {
  const absRoot = path.resolve(projectRoot);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Project path does not exist: ${absRoot}`);
  }
  if (!fs.statSync(absRoot).isDirectory()) {
    throw new Error(`Project path is not a directory: ${absRoot}`);
  }

  const pkgJsonPath = path.join(absRoot, "package.json");
  const hasPackageJson = fs.existsSync(pkgJsonPath);

  let pkgJson: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  } | null = null;

  if (hasPackageJson) {
    try {
      pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
    } catch {
      pkgJson = null;
    }
  }

  const pm = detectPackageManagerLayout(absRoot);
  const catalogTechs = loadCatalogTechnologies(options.frameworkRoot);
  const canonicalSkills = loadCanonicalSkillIds(options.frameworkRoot);
  const installedSkills = loadInstalledSkillIds(absRoot);

  const scanDirs = options.scanDirs ?? ["."];
  const maxSourceFiles = options.maxSourceFiles ?? 500;
  const sourceScan = options.skipSourceScan
    ? {
        files: [],
        cssFiles: [],
        scannedDirs: [],
        incomplete: true,
        notes: ["Source scan skipped by configuration."],
      }
    : collectSourceFiles(absRoot, scanDirs, maxSourceFiles);

  const parsedSpecifiers = new Map<string, string[]>();
  for (const f of sourceScan.files) {
    try {
      const content = fs.readFileSync(f, "utf8");
      parsedSpecifiers.set(f, extractModuleSpecifiersFromSource(f, content));
    } catch {
      sourceScan.incomplete = true;
      sourceScan.notes.push(`Could not read ${path.relative(absRoot, f)}`);
    }
  }

  const parsedCssDirectives = new Map<string, string[]>();
  for (const cssFile of sourceScan.cssFiles) {
    try {
      const content = fs.readFileSync(cssFile, "utf8");
      parsedCssDirectives.set(cssFile, extractCssDirectives(content));
    } catch {
      sourceScan.incomplete = true;
      sourceScan.notes.push(`Could not read ${path.relative(absRoot, cssFile)}`);
    }
  }

  const nodeRuntime =
    options.checkRuntime === false
      ? { state: "unknown" as RuntimeState, version: null }
      : checkNodeRuntime();

  const stylingHints: string[] = [];
  for (const candidate of [
    "tailwind.config.js",
    "tailwind.config.ts",
    "tailwind.config.mjs",
    "tailwind.config.cjs",
    "postcss.config.js",
    "postcss.config.mjs",
  ]) {
    if (fs.existsSync(path.join(absRoot, candidate))) {
      stylingHints.push(candidate);
    }
  }

  const technologies: TechnologyDetectionEntry[] = catalogTechs.map((tech) => {
    let runtimeAvailable: RuntimeState = "unknown";
    let runtimeVersion: string | null = null;
    if (tech.id === "nodejs" || tech.detection.npm_packages?.length) {
      runtimeAvailable = nodeRuntime.state;
      runtimeVersion = nodeRuntime.version;
    }

    let technologyDeclared: DeclaredState = "not_declared";
    let declaredVersion: string | null = null;
    const npmPkgs = tech.detection.npm_packages ?? [];

    if (tech.id === "nodejs") {
      technologyDeclared = hasPackageJson ? "declared_in_manifest" : "not_declared";
    } else if (!hasPackageJson && pm.lockfiles.length === 0) {
      technologyDeclared = "not_declared";
    } else {
      for (const pkg of npmPkgs) {
        const ver = pkgJson?.dependencies?.[pkg] ?? pkgJson?.devDependencies?.[pkg];
        if (ver) {
          technologyDeclared = "declared_in_manifest";
          declaredVersion = ver;
          break;
        }
      }
      if (technologyDeclared === "not_declared" && npmPkgs.length > 0) {
        const inLock = npmPkgs.some((pkg) => checkPackageInLockfile(absRoot, pm.lockfiles, pkg));
        if (inLock) {
          technologyDeclared = "declared_in_lockfile";
        }
      }
    }

    let dependencyInstalled: InstalledState = "unknown";
    let installedVersion: string | null = null;
    if (tech.id === "nodejs") {
      dependencyInstalled =
        runtimeAvailable === "available"
          ? "installed"
          : runtimeAvailable === "unavailable"
            ? "not_installed"
            : "unknown";
      installedVersion = runtimeVersion;
    } else if (npmPkgs.length > 0) {
      let resolvedState: InstalledState = "not_installed";
      let resolvedVer: string | null = null;
      for (const pkg of npmPkgs) {
        const check = checkInstalledPackage(absRoot, pm.layout, pm.hasNodeModules, pkg);
        if (check.state === "installed") {
          resolvedState = "installed";
          resolvedVer = check.version;
          break;
        }
        if (check.state === "unknown") {
          resolvedState = "unknown";
        }
      }
      dependencyInstalled = resolvedState;
      installedVersion = resolvedVer;
    }

    const matchedFiles: string[] = [];
    const testMatchedFiles: string[] = [];
    let sourceUsageDetected: SourceUsageState;
    const scanNotes = [...sourceScan.notes];

    const matchedConfigs = (tech.detection.config_files ?? []).filter((cfg) =>
      fs.existsSync(path.join(absRoot, cfg))
    );
    if (matchedConfigs.length > 0) {
      scanNotes.push(`Config file(s) present: ${matchedConfigs.join(", ")}.`);
    }

    const sourceExts = tech.detection.source_extensions ?? [];
    const cssDirectives = tech.detection.css_directives ?? [];

    if (sourceExts.length > 0) {
      const extSet = new Set(sourceExts);
      let jsFilesCount = 0;
      for (const fPath of sourceScan.files) {
        const ext = path.extname(fPath);
        if (isJsExtension(ext)) jsFilesCount++;
        if (extSet.has(ext)) {
          const relPath = path.relative(absRoot, fPath);
          if (isTestFilePath(relPath)) testMatchedFiles.push(relPath);
          else matchedFiles.push(relPath);
        }
      }
      if (matchedFiles.length > 0 && jsFilesCount > 0) {
        scanNotes.push(
          `Coexists with ${jsFilesCount} JS/JSX file(s); TypeScript does not cover the entire project.`
        );
      }
      if (matchedFiles.length > 0) {
        sourceUsageDetected = "USAGE_DETECTED";
      } else if (testMatchedFiles.length > 0) {
        sourceUsageDetected = "TEST_USAGE_DETECTED";
      } else if (sourceScan.incomplete) {
        sourceUsageDetected = "USAGE_UNKNOWN_OR_INCOMPLETE";
      } else {
        sourceUsageDetected = "NO_USAGE_DETECTED_IN_SCANNED_FILES";
      }
    } else if (cssDirectives.length > 0) {
      const directiveSet = new Set(cssDirectives);
      for (const [cssPath, foundDirectives] of parsedCssDirectives.entries()) {
        if (foundDirectives.some((d) => directiveSet.has(d))) {
          const relPath = path.relative(absRoot, cssPath);
          if (isTestFilePath(relPath)) testMatchedFiles.push(relPath);
          else matchedFiles.push(relPath);
        }
      }
      for (const [fPath, specs] of parsedSpecifiers.entries()) {
        if (specs.some((s) => npmPkgs.some((pkg) => matchesPackageSpecifier(s, pkg)))) {
          const relPath = path.relative(absRoot, fPath);
          if (isTestFilePath(relPath)) testMatchedFiles.push(relPath);
          else matchedFiles.push(relPath);
        }
      }
      if (matchedFiles.length > 0) {
        sourceUsageDetected = "USAGE_DETECTED";
      } else if (testMatchedFiles.length > 0) {
        sourceUsageDetected = "TEST_USAGE_DETECTED";
      } else if (sourceScan.incomplete) {
        sourceUsageDetected = "USAGE_UNKNOWN_OR_INCOMPLETE";
      } else {
        sourceUsageDetected = "NO_USAGE_DETECTED_IN_SCANNED_FILES";
      }
    } else if (npmPkgs.length === 0) {
      sourceUsageDetected = "USAGE_UNKNOWN_OR_INCOMPLETE";
      scanNotes.push("No static package import target defined for this technology.");
    } else {
      for (const [fPath, specs] of parsedSpecifiers.entries()) {
        if (specs.some((s) => npmPkgs.some((pkg) => matchesPackageSpecifier(s, pkg)))) {
          const relPath = path.relative(absRoot, fPath);
          if (isTestFilePath(relPath)) {
            testMatchedFiles.push(relPath);
          } else {
            matchedFiles.push(relPath);
          }
        }
      }

      if (matchedFiles.length > 0) {
        sourceUsageDetected = "USAGE_DETECTED";
      } else if (testMatchedFiles.length > 0) {
        sourceUsageDetected = "TEST_USAGE_DETECTED";
      } else if (sourceScan.incomplete) {
        sourceUsageDetected = "USAGE_UNKNOWN_OR_INCOMPLETE";
      } else {
        sourceUsageDetected = "NO_USAGE_DETECTED_IN_SCANNED_FILES";
      }
    }

    const recommendedSkills: SkillStatusEntry[] = (tech.recommended_skills ?? []).map((skillId) => ({
      skillId,
      skillAvailable: canonicalSkills.has(skillId) ? "catalog_available" : "not_in_catalog",
      skillInstalled:
        installedSkills === null
          ? "not_installed"
          : installedSkills.has(skillId)
            ? "installed"
            : "not_installed",
      skillActivated: "unknown",
    }));

    return {
      id: tech.id,
      name: tech.name,
      category: tech.category,
      runtimeAvailable,
      runtimeVersion,
      technologyDeclared,
      declaredVersion,
      dependencyInstalled,
      installedVersion,
      sourceUsageDetected,
      matchedFiles,
      testMatchedFiles,
      scannedDirectories: sourceScan.scannedDirs,
      scanNotes,
      recommendedSkills,
    };
  });

  return {
    schemaVersion: "0.1.0",
    projectRoot: absRoot,
    inspectedAt: new Date().toISOString(),
    packageManagerLayout: pm.layout,
    hasPackageJson,
    hasNodeModules: pm.hasNodeModules,
    hasYarnPnp: pm.hasYarnPnp,
    lockfiles: pm.lockfiles,
    stylingHints,
    technologies,
  };
}

export function formatInspectionReport(profile: ProjectContextProfile): string {
  const lines: string[] = [];
  lines.push(`CREATIQ Project Inspection Report`);
  lines.push(`Project Root: ${profile.projectRoot}`);
  lines.push(`Package Manager Layout: ${profile.packageManagerLayout}`);
  lines.push(`Lockfiles: ${profile.lockfiles.length > 0 ? profile.lockfiles.join(", ") : "none"}`);
  lines.push(`node_modules Present: ${profile.hasNodeModules}`);
  lines.push(`Yarn PnP Detected: ${profile.hasYarnPnp}`);
  lines.push(
    `Styling Hints: ${profile.stylingHints.length > 0 ? profile.stylingHints.join(", ") : "none"}`
  );
  lines.push("");
  lines.push("Technology Detection (7 Separate States):");

  for (const t of profile.technologies) {
    lines.push(`\n- ${t.name} (${t.id})`);
    lines.push(
      `  Runtime:   ${t.runtimeAvailable}${t.runtimeVersion ? ` (${t.runtimeVersion})` : ""}`
    );
    lines.push(
      `  Declared:  ${t.technologyDeclared}${t.declaredVersion ? ` (${t.declaredVersion})` : ""}`
    );
    lines.push(
      `  Installed: ${t.dependencyInstalled}${t.installedVersion ? ` (${t.installedVersion})` : ""}`
    );
    lines.push(
      `  Usage:     ${t.sourceUsageDetected}${
        t.matchedFiles.length > 0 ? ` [app: ${t.matchedFiles.join(", ")}]` : ""
      }${t.testMatchedFiles.length > 0 ? ` [test: ${t.testMatchedFiles.join(", ")}]` : ""}`
    );
    if (t.scanNotes.length > 0) {
      lines.push(`  Notes:     ${t.scanNotes.join(" | ")}`);
    }
    if (t.recommendedSkills.length > 0) {
      lines.push("  Skills:");
      for (const s of t.recommendedSkills) {
        lines.push(
          `    * ${s.skillId} -> available=${s.skillAvailable}, installed=${s.skillInstalled}, activated=${s.skillActivated}`
        );
      }
    }
  }

  return lines.join("\n");
}
